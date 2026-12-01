import { describe, expect, it } from 'vitest';
import { bacaEksporSlims, kategoriDariKlasifikasi } from './slims.mjs';

const baris = [
  'Basis Data, Konsep', 'Text', '1', '978-1', 'Informatika', 'c2019', '200 hlm', '', '005.74 FAT b',
  'Indonesia', 'Bandung', '005.74', 'Catatan "penting"', '', '', '<Fathansyah><Budi>', '<Database>', '<B001><B002>',
];
const csv = (kolom) => kolom.map((v) => `"${v.replaceAll('"', '""')}"`).join(',');

describe('bacaEksporSlims', () => {
  it('membaca ekspor tanpa baris judul', () => {
    const [b] = bacaEksporSlims(`${csv(baris)}\r\n`);
    expect(b).toMatchObject({
      judul: 'Basis Data, Konsep',
      pengarang: ['Fathansyah', 'Budi'],
      tahun_terbit: 2019,
      kategori: 'Ilmu Komputer, Informasi & Karya Umum',
      kode_eksemplar: ['B001', 'B002'],
    });
    expect(b.deskripsi).toBe('Catatan "penting"\nTopik: Database');
  });

  it('membaca ekspor dengan baris judul dan pemisah titik koma', () => {
    const isi = 'title;authors;item_code;classification\n"Judul";"<A>";"";"813"\n';
    expect(bacaEksporSlims(isi)[0]).toMatchObject({ judul: 'Judul', kategori: 'Sastra', kode_eksemplar: [] });
  });

  it('menolak file yang bukan ekspor SLiMS', () => {
    expect(() => bacaEksporSlims('a,b,c\n')).toThrow('bukan ekspor');
    expect(bacaEksporSlims('')).toEqual([]);
  });

  it('memberi kategori Lainnya tanpa klasifikasi', () => {
    expect(kategoriDariKlasifikasi('', '')).toBe('Lainnya');
  });
});
