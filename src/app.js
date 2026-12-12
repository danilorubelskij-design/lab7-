import express from 'express';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { errorHandler, routeNotFound } from './errors.js';
import formsRouter from './routes/forms.js';
import itemsRouter from './routes/items.js';
import searchRouter from './routes/search.js';

// Специфікація OpenAPI лежить окремим файлом docs/openapi.yaml (src -> ../docs)
const openapiPath = path.join(import.meta.dirname, '..', 'docs', 'openapi.yaml');
const openapiSpec = YAML.parse(readFileSync(openapiPath, 'utf8'));

export function createApp({ photosDir }) {
  const app = express();
  app.locals.photosDir = photosDir; // доступна в обробниках як req.app.locals.photosDir

  app.use('/forms', formsRouter);
  app.use('/items', itemsRouter);
  app.use('/search', searchRouter);
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

  app.use(routeNotFound); // жоден маршрут не підійшов: 404 у форматі помилки
  app.use(errorHandler); // обробник помилок підключається ПІСЛЯ маршрутів
  return app;
}
