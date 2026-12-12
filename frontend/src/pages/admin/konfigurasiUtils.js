/**
 * Fungsi murni untuk halaman Konfigurasi Sistem: jenis input, format tampilan, dan
 * validasi bantu di browser. Server tetap sumber kebenaran (tipe dan rentang dari database).
 */

const TIPE_BULAT = ['number', 'integer'];

export function jenisTipe(tipeData) {
  const tipe = String(tipeData ?? '').toLowerCase();
  if (TIPE_BULAT.includes(tipe)) return 'bulat';
  if (tipe === 'decimal') return 'desimal';
  if (tipe === 'boolean') return 'boolean';
  return 'teks';
}

function angkaAtauNull(nilai) {
  if (nilai === null || nilai === undefined || String(nilai).trim() === '') return null;
  const angka = Number(nilai);
  return Number.isFinite(angka) ? angka : null;
}

function formatAngka(angka, satuan) {
  if (satuan === 'rupiah') {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: Number.isInteger(angka) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(angka);
  }
  const teks = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(angka);
  return satuan ? `${teks} ${satuan}` : teks;
}

/** Nilai untuk ditampilkan, misalnya "Rp1.000", "7 hari", "Aktif". */
export function formatNilai(parameter, nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return '-';
  const jenis = jenisTipe(parameter?.tipe_data);
  if (jenis === 'boolean') return nilai === 'true' ? 'Aktif' : 'Nonaktif';
  if (jenis === 'teks') return String(nilai);
  const angka = angkaAtauNull(nilai);
  return angka === null ? String(nilai) : formatAngka(angka, parameter?.satuan);
}

/**
 * Rentang valid untuk ditampilkan, misalnya "1–30 hari" atau "Rp500–Rp10.000, kelipatan Rp500".
 */
export function formatRentang(parameter) {
  const dasar = formatRentangDasar(parameter);
  const kelipatan = angkaAtauNull(parameter?.kelipatan);
  return kelipatan ? `${dasar}, kelipatan ${formatAngka(kelipatan, parameter.satuan)}` : dasar;
}

/** Langkah input angka: kelipatan jika ada, 1 untuk bilangan bulat, 0.01 untuk desimal. */
export function langkahInput(parameter) {
  const kelipatan = angkaAtauNull(parameter?.kelipatan);
  if (kelipatan) return kelipatan;
  return jenisTipe(parameter?.tipe_data) === 'bulat' ? 1 : 0.01;
}

function formatRentangDasar(parameter) {
  const jenis = jenisTipe(parameter?.tipe_data);
  if (jenis === 'boolean') return 'Aktif / Nonaktif';
  if (jenis === 'teks') return 'Teks, maks. 255 karakter';
  const min = angkaAtauNull(parameter.nilai_min);
  const maks = angkaAtauNull(parameter.nilai_maks);
  const satuan = parameter.satuan;
  if (min === null && maks === null) return 'Tanpa batas';
  if (satuan === 'rupiah') {
    if (min !== null && maks !== null) return `${formatAngka(min, satuan)}–${formatAngka(maks, satuan)}`;
    return min !== null ? `min. ${formatAngka(min, satuan)}` : `maks. ${formatAngka(maks, satuan)}`;
  }
  const akhiran = satuan ? ` ${satuan}` : '';
  if (min !== null && maks !== null) return `${min}–${maks}${akhiran}`;
  return min !== null ? `min. ${min}${akhiran}` : `maks. ${maks}${akhiran}`;
}

/**
 * Validasi bantu sebelum dikirim. Mengembalikan pesan kesalahan, atau '' jika lolos.
 * Pesan server tetap ditampilkan apa adanya jika server menolak.
 */
export function validasiKlien(parameter, masukan) {
  const teks = String(masukan ?? '').trim();
  if (teks === '') return 'Nilai wajib diisi.';

  const jenis = jenisTipe(parameter.tipe_data);
  if (jenis === 'boolean') return teks === 'true' || teks === 'false' ? '' : 'Pilih Aktif atau Nonaktif.';
  if (jenis === 'teks') return teks.length > 255 ? 'Maksimal 255 karakter.' : '';

  const pola = jenis === 'bulat' ? /^-?\d+$/ : /^-?\d+(\.\d{1,2})?$/;
  if (!pola.test(teks)) {
    return jenis === 'bulat' ? 'Masukkan bilangan bulat tanpa koma.' : 'Masukkan angka dengan maksimal 2 angka desimal.';
  }

  const angka = Number(teks);
  // Sama dengan server: angka terlalu panjang menjadi Infinity atau kehilangan presisi
  if (!Number.isFinite(angka) || (jenis === 'bulat' && !Number.isSafeInteger(angka))) {
    return 'Nilai terlalu besar.';
  }
  const min = angkaAtauNull(parameter.nilai_min);
  const maks = angkaAtauNull(parameter.nilai_maks);
  const kelipatan = angkaAtauNull(parameter.kelipatan);
  const diLuarRentang = (min !== null && angka < min) || (maks !== null && angka > maks);
  if (kelipatan && (diLuarRentang || !Number.isInteger(angka) || angka % kelipatan !== 0)) {
    return `Nilai harus kelipatan ${formatAngka(kelipatan, parameter.satuan)} dalam rentang ${formatRentangDasar(parameter)}.`;
  }
  if (diLuarRentang) {
    return `Nilai harus dalam rentang ${formatRentang(parameter)}.`;
  }
  return '';
}

export function formatWaktu(nilai) {
  if (!nilai) return '-';
  const waktu = new Date(nilai);
  if (Number.isNaN(waktu.getTime())) return '-';
  return waktu.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ---------------------------------------------------------------------------
// Aturan "berlaku H+1": durasi pinjam dan tarif denda yang diubah hari ini baru
// berlaku besok pukul 00.00 WIB. Server tetap penentunya (konfigurasiBerlaku.js);
// fungsi di sini hanya untuk teks keterangan di layar.
// ---------------------------------------------------------------------------
const ZONA_WIB = 'Asia/Jakarta';
const OFFSET_WIB_MS = 7 * 60 * 60 * 1000;

/** Instan pukul 00.00 WIB keesokan hari dari `sekarang`. */
export function berlakuMulaiBesok(sekarang = new Date()) {
  const geser = new Date(sekarang.getTime() + OFFSET_WIB_MS);
  return new Date(Date.UTC(geser.getUTCFullYear(), geser.getUTCMonth(), geser.getUTCDate() + 1) - OFFSET_WIB_MS);
}

/** "Jumat, 4 Desember 2026 pukul 00.00 WIB" (atau versi pendek "4 Des 2026, 00.00 WIB"). */
export function formatBerlakuMulai(nilai, { pendek = false } = {}) {
  if (!nilai) return '-';
  const waktu = new Date(nilai);
  if (Number.isNaN(waktu.getTime())) return '-';
  const tanggal = waktu.toLocaleDateString(
    'id-ID',
    pendek
      ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA_WIB }
      : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONA_WIB },
  );
  const jam = waktu
    .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONA_WIB })
    .replace(':', '.');
  return pendek ? `${tanggal}, ${jam} WIB` : `${tanggal} pukul ${jam} WIB`;
}

/** Ada nilai baru yang belum berlaku (diubah hari ini)? */
export function adaPerubahanTertunda(parameter) {
  return Boolean(parameter?.berlaku_besok && parameter?.berlaku_mulai);
}

/** Nilai yang sedang dipakai sistem hari ini (fallback ke nilai terbaru untuk respons lama). */
export function nilaiBerlaku(parameter) {
  return parameter?.nilai_berlaku !== undefined ? parameter.nilai_berlaku : parameter?.nilai;
}
