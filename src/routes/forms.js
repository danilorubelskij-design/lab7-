import { Router } from 'express';
import path from 'node:path';

// Папка forms/ у корені проєкту (src/routes -> ../../forms)
const formsDir = path.join(import.meta.dirname, '..', '..', 'forms');

const router = Router();

router.get('/register', (req, res) => {
  res.sendFile(path.join(formsDir, 'register.html'));
});

router.get('/search', (req, res) => {
  res.sendFile(path.join(formsDir, 'search.html'));
});

export default router;