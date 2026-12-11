import { Command, InvalidArgumentError } from 'commander';
import express from 'express';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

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

const app = express();

app.listen(options.port, options.host, (error) => {
  if (error) throw error;
  console.log(`Сервер запущено: http://${options.host}:${options.port}`);
  console.log(`Директорія для фото: ${photosDir}`);
});