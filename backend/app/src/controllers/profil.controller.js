/**
 * Controller Profil saya. Identitas selalu dari sesi (req.user.id), tidak pernah dari body/URL,
 * sehingga pengguna hanya bisa mengubah akunnya sendiri.
 */
import * as profilService from '../services/profil.service.js';
import { AppError } from '../utils/AppError.js';
import { bacaBody, validasiKataSandi, validasiNama } from './akun.controller.js';

const KOLOM_DIIZINKAN_PROFIL = ['nama'];

function kirimOk(res, data) {
  return res.status(200).json({ success: true, data });
}

export async function ambil(req, res, next) {
  try {
    return kirimOk(res, await profilService.ambilProfil(req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function ubah(req, res, next) {
  try {
    const body = bacaBody(req);
    if (Object.keys(body).some((kolom) => !KOLOM_DIIZINKAN_PROFIL.includes(kolom))) {
      throw new AppError(400, 'Hanya nama yang dapat diubah di profil. NIM/pengenal, peran, dan status diatur Admin.');
    }
    const nama = validasiNama(body.nama);
    return kirimOk(res, await profilService.ubahNamaProfil(req.user.id, nama));
  } catch (err) {
    return next(err);
  }
}

export async function gantiKataSandi(req, res, next) {
  try {
    const body = bacaBody(req);
    if (typeof body.kata_sandi_lama !== 'string' || body.kata_sandi_lama === '') {
      throw new AppError(400, 'Kata sandi lama wajib diisi.');
    }
    const kataSandiBaru = validasiKataSandi(body.kata_sandi_baru);
    return kirimOk(res, await profilService.gantiKataSandiSendiri(req.user.id, body.kata_sandi_lama, kataSandiBaru));
  } catch (err) {
    return next(err);
  }
}
