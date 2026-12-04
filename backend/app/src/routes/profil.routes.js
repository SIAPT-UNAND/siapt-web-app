import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../modules/auth-chatbot/http.mjs';
import * as profil from '../controllers/profil.controller.js';

const router = Router();

// Semua peran yang login boleh mengelola profilnya sendiri.
router.use(requireAuth);

// Membatasi tebakan kata sandi lama lewat endpoint ganti kata sandi (per akun).
const batasGantiSandi = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Terlalu banyak percobaan ganti kata sandi. Coba lagi dalam 15 menit.',
  keyFn: (req) => `profil-sandi|${req.user?.id ?? req.ip}`,
});

router.get('/', profil.ambil);
router.patch('/', profil.ubah);
router.patch('/kata-sandi', batasGantiSandi, profil.gantiKataSandi);

export default router;
