import express from 'express';
import { errorHandler } from './errors.js';
import formsRouter from './routes/forms.js';
import itemsRouter from './routes/items.js';

export function createApp({ photosDir }) {
  const app = express();
  app.locals.photosDir = photosDir; // доступна в обробниках як req.app.locals.photosDir

  app.use('/forms', formsRouter);
  app.use('/items', itemsRouter);

  app.use(errorHandler); // обробник помилок підключається ПІСЛЯ маршрутів
  return app;
}