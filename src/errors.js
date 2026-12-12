import multer from 'multer';

// Помилка з відомим HTTP-статусом і кодом для клієнта
export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Єдиний обробник помилок: усі відповіді з помилкою мають однаковий формат
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Внутрішня помилка сервера';

  if (error instanceof HttpError) {
    status = error.status;
    code = error.code;
    message = error.message;
  } else if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      status = 413;
      code = 'FILE_TOO_LARGE';
      message = 'Файл завеликий (максимум 5 МБ)';
    } else {
      status = 400;
      code = 'INVALID_UPLOAD';
      message = 'Некоректне завантаження файлу';
    }
  } else {
    console.error(error); // непередбачена помилка: деталі лише в лог, не клієнту
  }

  res.status(status).json({ error: { code, message } });
}