import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pool from '../db.js';
import { HttpError } from '../errors.js';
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

// POST /items — зареєструвати річ (multipart/form-data)
router.post('/', upload.single('photo'), async (req, res) => {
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
  let photoFile = null;

  if (req.file) {
    const type = detectImageType(req.file.buffer);
    if (!type) {
      throw new HttpError(400, 'INVALID_IMAGE', 'Файл має бути зображенням (JPEG, PNG, GIF або WebP)');
    }
    photoFile = `${randomUUID()}.${type.ext}`; // ім'я генеруємо самі, клієнтському не довіряємо
    await writeFile(path.join(photosDir, photoFile), req.file.buffer);
  }

  try {
    const { rows } = await pool.query(
      'INSERT INTO items (name, description, photo_file) VALUES ($1, $2, $3) RETURNING *',
      [name, description, photoFile],
    );
    const item = toItem(rows[0]);
    res.status(201).location(`/items/${item.id}`).json(item);
  } catch (error) {
    if (photoFile) {
      await unlink(path.join(photosDir, photoFile)).catch(() => {}); // не лишаємо файл-сироту
    }
    throw error;
  }
});

// GET /items — список усіх речей
router.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM items ORDER BY id');
  res.json(rows.map(toItem));
});

// GET /items/:id — одна річ
router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const { rows } = await pool.query('SELECT * FROM items WHERE id = $1', [id]);
  if (rows.length === 0) {
    throw itemNotFound(id);
  }
  res.json(toItem(rows[0]));
});

export default router;