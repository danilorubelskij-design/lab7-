import express, { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pool from '../db.js';
import { HttpError, methodNotAllowed } from '../errors.js';
import { itemNotFound, parseId, toItem } from '../helpers.js';
import { detectImageType } from '../image.js';

const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 МБ

// multer розбирає multipart/form-data; файл тримаємо в пам'яті,
// щоб спершу перевірити його вміст і лише потім записати на диск
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_SIZE, files: 1 },
});

const router = Router();

// Перевіряє байти файлу і зберігає його на диск під згенерованим іменем
async function saveImage(file, photosDir) {
  const type = detectImageType(file.buffer);
  if (!type) {
    throw new HttpError(400, 'INVALID_IMAGE', 'Файл має бути зображенням (JPEG, PNG, GIF або WebP)');
  }
  const filename = `${randomUUID()}.${type.ext}`; // ім'я генеруємо самі, клієнтському не довіряємо
  await writeFile(path.join(photosDir, filename), file.buffer);
  return filename;
}

// Видалення файлу не має ламати запит: помилку ігноруємо
function removeFile(photosDir, filename) {
  return unlink(path.join(photosDir, filename)).catch(() => {});
}

// ---------- /items ----------
router
  .route('/')
  // GET /items — список усіх речей
  .get(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM items ORDER BY id');
    res.json(rows.map(toItem));
  })
  // POST /items — зареєструвати річ (multipart/form-data)
  .post(upload.single('photo'), async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (!name) {
      throw new HttpError(400, 'NAME_REQUIRED', "Поле name є обов'язковим");
    }
    if (name.length > 255) {
      throw new HttpError(400, 'NAME_TOO_LONG', 'Поле name має містити не більше 255 символів');
    }
    if (description.length > 5000) {
      throw new HttpError(400, 'DESCRIPTION_TOO_LONG', 'Поле description має містити не більше 5000 символів');
    }

    const photosDir = req.app.locals.photosDir;
    const photoFile = req.file ? await saveImage(req.file, photosDir) : null;

    try {
      const { rows } = await pool.query(
        'INSERT INTO items (name, description, photo_file) VALUES ($1, $2, $3) RETURNING *',
        [name, description, photoFile],
      );
      const item = toItem(rows[0]);
      res.status(201).location(`/items/${item.id}`).json(item);
    } catch (error) {
      if (photoFile) await removeFile(photosDir, photoFile); // не лишаємо файл-сироту
      throw error;
    }
  })
  .all(methodNotAllowed(['GET', 'POST']));

// ---------- /items/:id ----------
router
  .route('/:id')
  // GET /items/:id — одна річ
  .get(async (req, res) => {
    const id = parseId(req.params.id);
    const { rows } = await pool.query('SELECT * FROM items WHERE id = $1', [id]);
    if (rows.length === 0) {
      throw itemNotFound(id);
    }
    res.json(toItem(rows[0]));
  })
  // PATCH /items/:id — змінити назву та/або опис (application/json)
  .patch(express.json(), async (req, res) => {
    const id = parseId(req.params.id);
    const body = req.body;

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new HttpError(400, 'INVALID_BODY', "Очікується JSON-об'єкт (Content-Type: application/json)");
    }

    let name = null; // null означає «не змінювати»
    let description = null;

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim() === '') {
        throw new HttpError(400, 'NAME_INVALID', 'Поле name має бути непорожнім рядком');
      }
      name = body.name.trim();
      if (name.length > 255) {
        throw new HttpError(400, 'NAME_TOO_LONG', 'Поле name має містити не більше 255 символів');
      }
    }
    if (body.description !== undefined) {
      if (typeof body.description !== 'string') {
        throw new HttpError(400, 'DESCRIPTION_INVALID', 'Поле description має бути рядком');
      }
      description = body.description.trim();
      if (description.length > 5000) {
        throw new HttpError(400, 'DESCRIPTION_TOO_LONG', 'Поле description має містити не більше 5000 символів');
      }
    }
    if (name === null && description === null) {
      throw new HttpError(400, 'NO_FIELDS', 'Передайте хоча б одне з полів: name, description');
    }

    // COALESCE залишає старе значення, якщо нове не передано (null)
    const { rows } = await pool.query(
      `UPDATE items
          SET name = COALESCE($1, name),
              description = COALESCE($2, description),
              updated_at = now()
        WHERE id = $3
    RETURNING *`,
      [name, description, id],
    );
    if (rows.length === 0) {
      throw itemNotFound(id);
    }
    res.json(toItem(rows[0]));
  })
  // DELETE /items/:id — видалити річ разом з файлом фото
  .delete(async (req, res) => {
    const id = parseId(req.params.id);
    const { rows } = await pool.query('DELETE FROM items WHERE id = $1 RETURNING photo_file', [id]);
    if (rows.length === 0) {
      throw itemNotFound(id);
    }
    if (rows[0].photo_file) {
      await removeFile(req.app.locals.photosDir, rows[0].photo_file);
    }
    res.status(204).end();
  })
  .all(methodNotAllowed(['GET', 'PATCH', 'DELETE']));

// ---------- /items/:id/photo ----------
router
  .route('/:id/photo')
  // GET /items/:id/photo — віддати файл як зображення
  .get(async (req, res, next) => {
    const id = parseId(req.params.id);
    const { rows } = await pool.query('SELECT * FROM items WHERE id = $1', [id]);
    if (rows.length === 0) {
      throw itemNotFound(id);
    }
    if (!rows[0].photo_file) {
      throw new HttpError(404, 'PHOTO_NOT_FOUND', `У речі з id ${id} ще немає фото`);
    }
    const filePath = path.join(req.app.locals.photosDir, rows[0].photo_file);
    // Content-Type виставляється за розширенням (image/png тощо), тому браузер показує зображення;
    // nosniff забороняє браузеру «вгадувати» інший тип
    res.sendFile(filePath, { headers: { 'X-Content-Type-Options': 'nosniff' } }, (error) => {
      if (error && !res.headersSent) {
        next(new HttpError(404, 'PHOTO_NOT_FOUND', 'Файл фото не знайдено'));
      }
    });
  })
  // PUT /items/:id/photo — замінити фото (multipart/form-data)
  .put(upload.single('photo'), async (req, res) => {
    const id = parseId(req.params.id);
    if (!req.file) {
      throw new HttpError(400, 'PHOTO_REQUIRED', "Поле photo з файлом є обов'язковим");
    }
    const photosDir = req.app.locals.photosDir;

    const current = await pool.query('SELECT * FROM items WHERE id = $1', [id]);
    if (current.rows.length === 0) {
      throw itemNotFound(id);
    }

    const newFile = await saveImage(req.file, photosDir);
    try {
      await pool.query('UPDATE items SET photo_file = $1, updated_at = now() WHERE id = $2', [newFile, id]);
    } catch (error) {
      await removeFile(photosDir, newFile);
      throw error;
    }

    // старе фото більше ніхто не використовує: видаляємо, щоб не копичити файли
    const oldFile = current.rows[0].photo_file;
    if (oldFile) {
      await removeFile(photosDir, oldFile);
    }
    res.status(204).end();
  })
  .all(methodNotAllowed(['GET', 'PUT']));

export default router;