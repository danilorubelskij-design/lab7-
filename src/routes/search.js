import express, { Router } from 'express';
import pool from '../db.js';
import { methodNotAllowed } from '../errors.js';
import { itemNotFound, parseId, toItem } from '../helpers.js';

const router = Router();

router
  .route('/')
  // POST /search — пошук речі за id; форма надсилає application/x-www-form-urlencoded
  .post(express.urlencoded({ extended: false }), async (req, res) => {
    // Якщо Content-Type інший, Express 5 залишає req.body порожнім (undefined)
    const rawId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    const id = parseId(rawId);

    // Вимкнений прапорець браузер не надсилає зовсім, увімкнений надсилає "on"
    const includePhoto = req.body.includePhoto === 'on';

    const { rows } = await pool.query('SELECT * FROM items WHERE id = $1', [id]);
    if (rows.length === 0) {
      throw itemNotFound(id);
    }

    const item = toItem(rows[0]);
    if (!includePhoto) {
      delete item.photoUrl; // посилання на фото лише на прохання
    }
    res.json(item);
  })
  .all(methodNotAllowed(['POST']));

export default router;
