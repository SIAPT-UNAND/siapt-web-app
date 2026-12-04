import { describe, expect, it } from 'vitest';
import {
  adaPerubahanTertunda,
  berlakuMulaiBesok,
  formatBerlakuMulai,
  formatNilai,
  formatRentang,
  formatWaktu,
  langkahInput,
  jenisTipe,
  nilaiBerlaku,
  validasiKlien,
} from './konfigurasiUtils.js';

const DURASI = { tipe_data: 'number', satuan: 'hari', nilai_min: '1', nilai_maks: '30' };
const TARIF = { tipe_data: 'decimal', satuan: 'rupiah', nilai_min: '500', nilai_maks: '10000' };
const CHATBOT = { tipe_data: 'boolean' };
const TEKS = { tipe_data: null };

// Intl memakai spasi tak terputus; samakan agar mudah dibandingkan.
const rapikan = (teks) => teks.replace(/\s/g, ' ');

describe('konfigurasiUtils', () => {
  it('jenisTipe', () => {
    expect(jenisTipe('number')).toBe('bulat');
    expect(jenisTipe('INTEGER')).toBe('bulat');
    expect(jenisTipe('decimal')).toBe('desimal');
    expect(jenisTipe('boolean')).toBe('boolean');
    expect(jenisTipe(undefined)).toBe('teks');
  });

  it('formatNilai', () => {
    expect(formatNilai(DURASI, '7')).toBe('7 hari');
    expect(rapikan(formatNilai(TARIF, '1000'))).toBe('Rp 1.000');
    expect(rapikan(formatNilai(TARIF, '1500.5'))).toBe('Rp 1.500,50');
    expect(formatNilai({ tipe_data: 'number' }, '3')).toBe('3');
    expect(formatNilai(CHATBOT, 'true')).toBe('Aktif');
    expect(formatNilai(CHATBOT, 'false')).toBe('Nonaktif');
    expect(formatNilai(TEKS, 'BNI 123')).toBe('BNI 123');
    expect(formatNilai(DURASI, 'abc')).toBe('abc');
    expect(formatNilai(DURASI, null)).toBe('-');
    expect(formatNilai(undefined, '')).toBe('-');
  });

  it('formatRentang', () => {
    expect(formatRentang(DURASI)).toBe('1–30 hari');
    expect(rapikan(formatRentang(TARIF))).toBe('Rp 500–Rp 10.000');
    expect(formatRentang({ tipe_data: 'number', nilai_min: '1' })).toBe('min. 1');
    expect(formatRentang({ tipe_data: 'number', nilai_maks: '5', satuan: 'kali' })).toBe('maks. 5 kali');
    expect(rapikan(formatRentang({ tipe_data: 'decimal', satuan: 'rupiah', nilai_min: '0' }))).toBe('min. Rp 0');
    expect(rapikan(formatRentang({ tipe_data: 'decimal', satuan: 'rupiah', nilai_maks: '9' }))).toBe('maks. Rp 9');
    expect(formatRentang({ tipe_data: 'number', nilai_min: '', nilai_maks: null })).toBe('Tanpa batas');
    expect(formatRentang(CHATBOT)).toBe('Aktif / Nonaktif');
    expect(formatRentang(TEKS)).toBe('Teks, maks. 255 karakter');
  });

  it.each([
    [DURASI, '14', ''],
    [DURASI, '', 'Nilai wajib diisi.'],
    [DURASI, '7.5', 'Masukkan bilangan bulat tanpa koma.'],
    [DURASI, '31', 'Nilai harus dalam rentang 1–30 hari.'],
    [DURASI, '0', 'Nilai harus dalam rentang 1–30 hari.'],
    [TARIF, '1500.50', ''],
    [TARIF, '1500.555', 'Masukkan angka dengan maksimal 2 angka desimal.'],
    [CHATBOT, 'false', ''],
    [CHATBOT, 'ya', 'Pilih Aktif atau Nonaktif.'],
    [TEKS, 'x'.repeat(256), 'Maksimal 255 karakter.'],
    [TEKS, 'BNI', ''],
    [DURASI, '007', ''],
    [{ tipe_data: 'number' }, '99999999999999999999', 'Nilai terlalu besar.'],
    [{ tipe_data: 'number' }, String(Number.MAX_SAFE_INTEGER), ''],
    [{ tipe_data: 'number' }, `1${'0'.repeat(400)}`, 'Nilai terlalu besar.'],
    [{ tipe_data: 'decimal' }, `1${'0'.repeat(400)}.5`, 'Nilai terlalu besar.'],
  ])('validasiKlien(%o, %j) → %j', (parameter, nilai, pesan) => {
    expect(validasiKlien(parameter, nilai)).toBe(pesan);
  });

  it('formatWaktu', () => {
    expect(formatWaktu(null)).toBe('-');
    expect(formatWaktu('bukan waktu')).toBe('-');
    expect(formatWaktu('2026-11-23T03:00:00.000Z')).toMatch(/2026/);
  });
});

describe('aturan berlaku H+1 (durasi & tarif denda)', () => {
  const wib = (teks) => new Date(`${teks}+07:00`);

  it('berlakuMulaiBesok: diubah 22.57 WIB -> besok 00.00 WIB; diubah 01.00 WIB -> besok juga', () => {
    expect(berlakuMulaiBesok(wib('2026-12-03T22:57:00')).toISOString()).toBe('2026-12-03T17:00:00.000Z');
    expect(berlakuMulaiBesok(wib('2026-12-04T01:00:00')).toISOString()).toBe('2026-12-04T17:00:00.000Z');
    expect(berlakuMulaiBesok(wib('2026-12-31T23:59:00')).toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });

  it('formatBerlakuMulai menampilkan tanggal dan jam WIB', () => {
    const mulai = new Date('2026-12-03T17:00:00.000Z');
    expect(formatBerlakuMulai(mulai)).toBe('Jumat, 4 Desember 2026 pukul 00.00 WIB');
    expect(formatBerlakuMulai(mulai, { pendek: true })).toBe('4 Des 2026, 00.00 WIB');
    expect(formatBerlakuMulai(null)).toBe('-');
    expect(formatBerlakuMulai('bukan tanggal')).toBe('-');
  });

  it('adaPerubahanTertunda dan nilaiBerlaku', () => {
    expect(adaPerubahanTertunda({ berlaku_besok: true, berlaku_mulai: '2026-12-03T17:00:00.000Z' })).toBe(true);
    expect(adaPerubahanTertunda({ berlaku_besok: true, berlaku_mulai: null })).toBe(false);
    expect(adaPerubahanTertunda({ berlaku_besok: false, berlaku_mulai: 'x' })).toBe(false);
    expect(nilaiBerlaku({ nilai: '14', nilai_berlaku: '7' })).toBe('7');
    expect(nilaiBerlaku({ nilai: '14' })).toBe('14');
  });
});

describe('tarif denda kelipatan Rp500', () => {
  const TARIF_500 = { ...TARIF, kelipatan: 500 };

  it.each(['500', '1000', '1500', '10000'])('"%s" diterima', (nilai) => {
    expect(validasiKlien(TARIF_500, nilai)).toBe('');
  });

  it.each(['1001', '1250', '1500.50', '0', '10500'])('"%s" ditolak dengan pesan kelipatan dan rentang', (nilai) => {
    expect(rapikan(validasiKlien(TARIF_500, nilai))).toBe('Nilai harus kelipatan Rp 500 dalam rentang Rp 500–Rp 10.000.');
  });

  it('rentang dan langkah input menyebut kelipatan', () => {
    expect(rapikan(formatRentang(TARIF_500))).toBe('Rp 500–Rp 10.000, kelipatan Rp 500');
    expect(langkahInput(TARIF_500)).toBe(500);
    expect(langkahInput(DURASI)).toBe(1);
    expect(langkahInput(TARIF)).toBe(0.01);
  });
});
