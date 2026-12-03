/**
 * Profil saya: setiap pengguna yang login (semua peran) melihat dan mengubah data akunnya sendiri.
 * Hanya kolom yang ada di tabel `pengguna`: nama dan kata sandi. Pengenal (NIM/NIP), peran, dan
 * status tetap diatur Admin (UC-13/UC-14). Tidak ada tabel tambahan.
 */
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { AppError } from '../utils/AppError.js';
import { BCRYPT_COST, keAkunPublik } from './akun.service.js';

async function cariAkunSendiri(id) {
  const akun = await prisma.pengguna.findUnique({ where: { id_pengguna: id }, include: { role: true } });
  if (!akun) throw new AppError(404, 'Akun tidak ditemukan.');
  return akun;
}

export async function ambilProfil(id) {
  return keAkunPublik(await cariAkunSendiri(id));
}

export async function ubahNamaProfil(id, nama) {
  await cariAkunSendiri(id);
  const akun = await prisma.pengguna.update({
    where: { id_pengguna: id },
    data: { nama },
    include: { role: true },
  });
  return keAkunPublik(akun);
}

export async function gantiKataSandiSendiri(id, kataSandiLama, kataSandiBaru) {
  const akun = await cariAkunSendiri(id);
  const cocok = akun.kata_sandi_hash ? await bcrypt.compare(kataSandiLama, akun.kata_sandi_hash) : false;
  if (!cocok) {
    throw new AppError(400, 'Kata sandi lama salah.');
  }
  if (kataSandiLama === kataSandiBaru) {
    throw new AppError(400, 'Kata sandi baru harus berbeda dari kata sandi lama.');
  }
  if (kataSandiBaru === akun.pengenal) {
    throw new AppError(400, 'Kata sandi baru tidak boleh sama dengan NIM/pengenal.');
  }
  const hash = await bcrypt.hash(kataSandiBaru, BCRYPT_COST);
  await prisma.pengguna.update({
    where: { id_pengguna: id },
    data: { kata_sandi_hash: hash },
    select: { id_pengguna: true },
  });
  return null;
}
