/**
 * Impor akun Anggota dari Excel: membaca file (.xlsx / .csv), memetakan kolom, dan
 * pemeriksaan bantu di browser. Server tetap sumber kebenaran (akun.controller.js).
 */
import { parseCsvText, parseXlsxBuffer } from '../../utils/excelHelper.js';

export const BATAS_BARIS_IMPOR = 500; // sama dengan server
export const PANJANG_MIN_NIM = 8; // NIM dipakai sebagai kata sandi awal
export const KOLOM_TEMPLATE = ['NIM', 'Nama Lengkap'];
export const NAMA_FILE_TEMPLATE = 'template_impor_akun_anggota.xlsx';

const POLA_PENGENAL = /^[A-Za-z0-9._-]+$/;
const JUDUL_NIM = ['nim', 'npm', 'nomor induk mahasiswa', 'nomor induk', 'pengenal', 'nim / pengenal'];
const JUDUL_NAMA = ['nama', 'nama lengkap', 'nama mahasiswa', 'nama anggota'];

const rapikanJudul = (teks) => String(teks ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

// File statis di backend/app/public/template (sama seperti template impor koleksi).
// Isinya hanya judul kolom (tanpa contoh, agar tidak ikut terimpor); kolom NIM berformat Teks.
export const URL_TEMPLATE = `/public/template/${NAMA_FILE_TEMPLATE}`;

/** Unduh template impor akun. */
export function unduhTemplateAkun() {
  const a = document.createElement('a');
  a.href = URL_TEMPLATE;
  a.download = NAMA_FILE_TEMPLATE;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Membaca file menjadi array 2D. Hanya .xlsx dan .csv (format .xls lama tidak didukung). */
export async function bacaFileTabel(file) {
  const nama = String(file?.name ?? '').toLowerCase();
  // Baris kosong dipertahankan agar nomor baris di laporan sama dengan nomor baris di Excel
  if (nama.endsWith('.csv')) return parseCsvText(await file.text(), { simpanBarisKosong: true });
  if (nama.endsWith('.xlsx')) return parseXlsxBuffer(await file.arrayBuffer(), { simpanBarisKosong: true });
  throw new Error('Format file harus .xlsx atau .csv. Simpan ulang file .xls sebagai .xlsx.');
}

// NIM yang diubah Excel menjadi angka ilmiah, mis. "2.21152E+09" (seluruh nilai, bukan sekadar akhiran)
const POLA_ANGKA_ILMIAH = /^\d+(\.\d+)?e[+-]?\d+$/i;

const barisKosong = (r) => !Array.isArray(r) || r.every((v) => String(v ?? '').trim() === '');

/**
 * Memetakan array 2D menjadi baris akun. Baris berisi pertama = judul kolom.
 * Indeks array + 1 dianggap nomor baris di Excel (bacaFileTabel mempertahankan baris kosong).
 * @returns {{ baris: Array<{baris, pengenal, nama}>, error: string }}
 */
export function petakanBarisAkun(rows2D) {
  const iJudul = Array.isArray(rows2D) ? rows2D.findIndex((r) => !barisKosong(r)) : -1;
  if (iJudul === -1) {
    return { baris: [], error: 'File kosong.' };
  }
  const judul = rows2D[iJudul].map(rapikanJudul);
  const iNim = judul.findIndex((j) => JUDUL_NIM.includes(j));
  const iNama = judul.findIndex((j) => JUDUL_NAMA.includes(j));
  if (iNim === -1 || iNama === -1) {
    return { baris: [], error: `Judul kolom tidak dikenali. Baris pertama harus berisi kolom "${KOLOM_TEMPLATE[0]}" dan "${KOLOM_TEMPLATE[1]}". Gunakan template.` };
  }

  const baris = [];
  rows2D.forEach((r, i) => {
    if (i <= iJudul || barisKosong(r)) return; // judul dan baris kosong diabaikan
    const pengenal = String(r[iNim] ?? '').trim();
    const nama = String(r[iNama] ?? '').trim();
    if (!pengenal && !nama) return;
    baris.push({ baris: i + 1, pengenal, nama });
  });

  if (baris.length === 0) return { baris, error: 'File tidak berisi data akun.' };
  if (baris.length > BATAS_BARIS_IMPOR) {
    return { baris: [], error: `File berisi ${baris.length} baris. Maksimal ${BATAS_BARIS_IMPOR} baris per impor; bagi file menjadi beberapa bagian.` };
  }
  return { baris, error: '' };
}

/**
 * Pemeriksaan bantu per baris (sama dengan aturan server, kecuali "sudah terdaftar" yang
 * hanya diketahui server). Mengembalikan baris dengan `masalah` ('' jika siap diimpor).
 */
export function periksaBarisAkun(daftar) {
  const pertama = new Map();
  return daftar.map((b) => {
    let masalah = '';
    if (!b.pengenal) masalah = 'NIM wajib diisi.';
    else if (POLA_ANGKA_ILMIAH.test(b.pengenal)) masalah = 'NIM terbaca sebagai angka ilmiah. Ubah format kolom NIM menjadi Teks.';
    else if (b.pengenal.length > 50 || !POLA_PENGENAL.test(b.pengenal)) masalah = 'NIM tidak valid (huruf, angka, titik, garis; maks. 50).';
    else if (b.pengenal.length < PANJANG_MIN_NIM) masalah = `NIM minimal ${PANJANG_MIN_NIM} karakter (dipakai sebagai kata sandi awal).`;
    else if (b.nama.length < 2 || b.nama.length > 255) masalah = 'Nama wajib diisi (2–255 karakter).';
    else {
      const kunci = b.pengenal.toLowerCase();
      if (pertama.has(kunci)) masalah = `NIM ganda di file (sama dengan baris ${pertama.get(kunci)}).`;
      else pertama.set(kunci, b.baris);
    }
    return { ...b, masalah };
  });
}
