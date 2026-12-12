/**
 * Aturan "berlaku H+1" untuk parameter durasi pinjam dan tarif denda.
 *
 * Perubahan yang disimpan Admin pada tanggal D (WIB) baru dipakai mulai D+1 pukul 00.00 WIB.
 * Sepanjang tanggal D, transaksi tetap memakai nilai yang berlaku sebelum perubahan pertama
 * hari itu, yaitu `nilai_lama` pada log pertama tanggal D. Tidak ada tabel tambahan: sumbernya
 * `konfigurasi_sistem` (nilai terbaru) dan `log_konfigurasi` (riwayat).
 *
 * Kolom `log_konfigurasi.waktu` disimpan Prisma dalam UTC, jadi tanggal log SELALU dihitung
 * dalam zona WIB. Tanpa itu, perubahan pukul 00.00–06.59 WIB terbaca sebagai tanggal kemarin
 * dan langsung berlaku hari itu juga.
 */
import prisma from '../lib/prisma.js';
import { KONFIGURASI } from '../constants/status.js';

export const ZONA_WAKTU = 'Asia/Jakarta';
const OFFSET_WIB_MS = 7 * 60 * 60 * 1000; // WIB = UTC+7, tanpa daylight saving
const SATU_HARI_MS = 24 * 60 * 60 * 1000;

/** Parameter yang perubahannya baru berlaku keesokan hari. */
export const KUNCI_BERLAKU_BESOK = [KONFIGURASI.DURASI_PINJAM, KONFIGURASI.TARIF_DENDA];

export function berlakuBesok(kunci) {
  return KUNCI_BERLAKU_BESOK.includes(kunci);
}

/** Tanggal kalender WIB dari sebuah waktu, sebagai Date tengah malam UTC (cocok dengan kolom @db.Date). */
export function tanggalWib(waktu) {
  const d = waktu instanceof Date ? waktu : new Date(waktu);
  if (Number.isNaN(d.getTime())) return null;
  const geser = new Date(d.getTime() + OFFSET_WIB_MS);
  return new Date(Date.UTC(geser.getUTCFullYear(), geser.getUTCMonth(), geser.getUTCDate()));
}

/** Timestamp (ms) tanggal WIB dari sebuah waktu, dalam bentuk tengah malam UTC. */
export function tanggalWibMs(waktu) {
  return tanggalWib(waktu)?.getTime() ?? null;
}

/** Instan (UTC) saat tanggal WIB dari `sekarang` dimulai, yaitu pukul 00.00 WIB. */
export function awalHariWib(sekarang = new Date()) {
  return new Date(tanggalWibMs(sekarang) - OFFSET_WIB_MS);
}

/** Instan (UTC) pukul 00.00 WIB keesokan hari dari `waktu`: saat perubahan mulai berlaku. */
export function mulaiBerlaku(waktu = new Date()) {
  return new Date(awalHariWib(waktu).getTime() + SATU_HARI_MS);
}

/**
 * Nilai yang berlaku hari ini untuk satu parameter.
 * @param {string|null} nilaiTerbaru nilai di konfigurasi_sistem
 * @param {Array<{waktu: Date, nilai_lama: string|null, id_log?: number}>} logHariIni log tanggal WIB hari ini
 */
export function nilaiBerlakuDariLog(nilaiTerbaru, logHariIni = []) {
  const urut = [...logHariIni]
    .filter((l) => l?.waktu)
    .sort((a, b) => new Date(a.waktu) - new Date(b.waktu) || (a.id_log ?? 0) - (b.id_log ?? 0));
  if (urut.length === 0) return nilaiTerbaru ?? null;
  const kosong = (v) => v === null || v === undefined || String(v).trim() === '';
  const lama = urut[0].nilai_lama;
  if (!kosong(lama)) return lama;
  // Parameter yang baru pertama kali diisi hari ini: isian pertama langsung dipakai,
  // perubahan berikutnya di hari yang sama tetap menunggu besok.
  return kosong(urut[0].nilai_baru) ? (nilaiTerbaru ?? null) : urut[0].nilai_baru;
}

/**
 * Membaca parameter dari database dan mengembalikan nilai yang berlaku hari ini (WIB).
 * Parameter di luar KUNCI_BERLAKU_BESOK langsung memakai nilai terbaru.
 * @returns {Promise<Array<object>>} baris konfigurasi_sistem dengan `nilai` = nilai berlaku,
 *   ditambah `nilai_terbaru` dan `berlaku_mulai` (null jika tidak ada perubahan tertunda).
 */
export async function ambilKonfigurasiBerlaku(db = prisma, kunciDaftar = [], sekarang = new Date()) {
  const hasil = await db.konfigurasiSistem.findMany({
    where: kunciDaftar.length ? { kunci_parameter: { in: kunciDaftar } } : undefined,
  });
  const daftar = Array.isArray(hasil) ? hasil : [];
  const idTertunda = daftar.filter((p) => berlakuBesok(p.kunci_parameter)).map((p) => p.id_konfigurasi);

  let log = [];
  if (idTertunda.length > 0 && db.logKonfigurasi?.findMany) {
    log = await db.logKonfigurasi.findMany({
      where: { id_konfigurasi: { in: idTertunda }, waktu: { gte: awalHariWib(sekarang) } },
      orderBy: [{ waktu: 'asc' }, { id_log: 'asc' }],
    });
    if (!Array.isArray(log)) log = [];
  }

  return daftar.map((p) => {
    if (!berlakuBesok(p.kunci_parameter)) {
      return { ...p, nilai_terbaru: p.nilai, berlaku_mulai: null };
    }
    const logHariIni = log.filter((l) => l.id_konfigurasi === p.id_konfigurasi);
    const nilai = nilaiBerlakuDariLog(p.nilai, logHariIni);
    const tertunda = logHariIni.length > 0 && String(nilai) !== String(p.nilai);
    return { ...p, nilai, nilai_terbaru: p.nilai, berlaku_mulai: tertunda ? mulaiBerlaku(sekarang) : null };
  });
}
