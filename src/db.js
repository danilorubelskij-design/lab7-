import dotenv from 'dotenv';
import pg from 'pg';

// Читає .env, якщо він є (потрібно при запуску без Docker).
// Змінні, які вже задані в середовищі, не перезаписує.
dotenv.config({ quiet: true });

const required = ['DB_HOST', 'DB_PORT', 'POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_DB'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Відсутні змінні середовища: ${missing.join(', ')}`);
  process.exit(1);
}

const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT), // змінні середовища завжди рядки
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
});

// Помилка на «сплячому» з'єднанні не повинна валити весь сервер
pool.on('error', (error) => {
  console.error("Помилка з'єднання з базою:", error.message);
});

export default pool;
