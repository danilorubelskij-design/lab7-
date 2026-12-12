import { Command, InvalidArgumentError } from 'commander';
import { createApp } from './app.js';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import pool from './db.js';

// Перевірка порту: commander викличе цю функцію для значення --port
function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new InvalidArgumentError('порт має бути цілим числом від 1 до 65535');
  }
  return port;
}

const program = new Command();

program
  .name('inventory-service')
  .description('Сервіс інвентаризації')
  .requiredOption('-H, --host <address>', 'адреса, на якій слухає сервер')
  .requiredOption('-p, --port <number>', 'порт сервера', parsePort)
  .requiredOption('-d, --photos-dir <path>', 'директорія для файлів фото');

program.parse(); // читає process.argv
const options = program.opts(); // { host, port, photosDir }

// Створюємо директорію для фото, якщо її ще немає
const photosDir = path.resolve(options.photosDir);
mkdirSync(photosDir, { recursive: true });

// Перевіряємо підключення до бази ДО старту сервера
try {
  const result = await pool.query('SELECT count(*)::int AS count FROM items');
  console.log(`Підключено до бази даних. Речей у таблиці: ${result.rows[0].count}`);
} catch (error) {
  console.error('Не вдалося підключитися до бази даних:', error.message);
  process.exit(1);
}

const app = createApp({ photosDir });

app.listen(options.port, options.host, (error) => {
  if (error) throw error;
  console.log(`Сервер запущено: http://${options.host}:${options.port}`);
  console.log(`Директорія для фото: ${photosDir}`);
});