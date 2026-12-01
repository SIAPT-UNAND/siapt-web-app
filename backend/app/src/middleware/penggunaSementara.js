import prisma from '../lib/prisma.js';
import { requireAuth } from '../modules/auth-chatbot/auth.middleware.mjs';

const PESAN_BELUM_LOGIN = 'Silakan login terlebih dahulu.';

const cariPengguna = (where) => prisma.pengguna.findUnique({ where, include: { role: true } });

/**
 * Autentikasi untuk route Koleksi, Peminjaman, dan Pengembalian.
 * Identitas dibaca dari cookie sesi hasil login, lalu disimpan di req.pengguna (termasuk role).
 * Header `x-pengenal` hanya diterima saat test otomatis (NODE_ENV=test).
 */
export const penggunaSementara = async (req, res, next) => {
  try {
    const pengenal = process.env.NODE_ENV === 'test' ? req.get('x-pengenal')?.trim() : '';
    if (pengenal) {
      const pengguna = await cariPengguna({ pengenal });
      if (!pengguna) {
        return res.status(401).json({ success: false, message: PESAN_BELUM_LOGIN });
      }
      req.pengguna = pengguna;
      return next();
    }

    return await requireAuth(req, res, async (err) => {
      if (err) return next(err);
      try {
        req.pengguna = await cariPengguna({ id_pengguna: req.user.id });
        return next();
      } catch (error) {
        return next(error);
      }
    });
  } catch (err) {
    return next(err);
  }
};

/** Hanya izinkan peran tertentu. */
export const hanyaPeran = (...peran) => (req, res, next) => {
  if (!req.pengguna || !peran.includes(req.pengguna.role?.nama_role)) {
    return res.status(403).json({ success: false, message: 'Anda tidak memiliki akses ke fitur ini.' });
  }
  next();
};
