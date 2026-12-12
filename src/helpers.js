import { HttpError } from './errors.js';

const MAX_INT = 2147483647; // межа типу INTEGER у PostgreSQL

// Перетворює id із шляху на число або кидає 400
export function parseId(value) {
  if (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > MAX_INT) {
    throw new HttpError(400, 'INVALID_ID', 'id має бути додатним цілим числом');
  }
  return Number(value);
}

export function itemNotFound(id) {
  return new HttpError(404, 'NOT_FOUND', `Річ з id ${id} не знайдено`);
}

// Рядок з бази -> JSON для клієнта (camelCase, посилання на фото)
export function toItem(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    photoUrl: row.photo_file ? `/items/${row.id}/photo` : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}