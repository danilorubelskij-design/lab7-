import multer from 'multer';

// Помилка з відомим HTTP-статусом і кодом для клієнта
export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Middleware для шляху, який існує, але не підтримує цей метод: 405 + Allow
export function methodNotAllowed(allowedMethods) {
  const allow = allowedMethods.join(', ');
  return (req, res, next) => {
    res.set('Allow', allow);
    next(new HttpError(405, 'METHOD_NOT_ALLOWED', `Метод ${req.method} не підтримується. Дозволено: ${allow}`));
  };
}

// Шлях, якого немає взагалі: 404 у тому самому форматі помилки
export function routeNotFound(req, res, next) {
  next(new HttpError(404, 'ROUTE_NOT_FOUND', `Шлях ${req.path} не існує`));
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
  } else if (error.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Тіло запиту не є коректним JSON';
  } else if (error.status >= 400 && error.status < 500) {
    status = error.status; // інші помилки клієнта від express.json (наприклад, завелике тіло)
    code = 'BAD_REQUEST';
    message = 'Некоректний запит';
  } else {
    console.error(error); // непередбачена помилка: деталі лише в лог, не клієнту
  }

  res.status(status).json({ error: { code, message } });
}