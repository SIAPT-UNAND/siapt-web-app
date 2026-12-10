import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ambilDaftarKategori,
  cariIdKategori,
  cariIdKategoriMengandung,
  escapeLike,
  hapusCacheKategori,
  siapkanKataKunci,
} from './pencarianKoleksi.js';

describe('siapkanKataKunci (FULLTEXT boolean mode)', () => {
  it('tiap kata wajib (+) dan dicari sebagai awalan (*); huruf kecil, tanpa duplikat', () => {
    expect(siapkanKataKunci('  Sistem Informasi sistem ')).toEqual({
      awalan: 'Sistem Informasi sistem',
      awalanLike: 'Sistem Informasi sistem',
      fulltext: '+sistem* +informasi*',
    });
    expect(siapkanKataKunci('algor').fulltext).toBe('+algor*');
  });

  it('operator khusus (+ - < > ( ) ~ * " @) dibuang sehingga tidak mengubah arti kueri', () => {
    expect(siapkanKataKunci('+basis -data <(kueri)> ~"sql"* @dua').fulltext).toBe(
      '+basis* +data* +kueri* +sql* +dua*'
    );
  });

  it('kata < 3 huruf dan stopword InnoDB dilewati; bila tak tersisa -> fulltext null (pakai awalan)', () => {
    expect(siapkanKataKunci('UI design').fulltext).toBe('+design*');
    expect(siapkanKataKunci('ab')).toEqual({ awalan: 'ab', awalanLike: 'ab', fulltext: null });
    expect(siapkanKataKunci('The')).toEqual({ awalan: 'The', awalanLike: 'The', fulltext: null });
    expect(siapkanKataKunci('+++ --')).toEqual({ awalan: '+++ --', awalanLike: '+++ --', fulltext: null });
  });

  it('string kosong / null', () => {
    expect(siapkanKataKunci('')).toEqual({ awalan: '', awalanLike: '', fulltext: null });
    expect(siapkanKataKunci(null)).toEqual({ awalan: '', awalanLike: '', fulltext: null });
    expect(siapkanKataKunci('   ')).toEqual({ awalan: '', awalanLike: '', fulltext: null });
  });

  it('wildcard LIKE (% _ \\) di-escape untuk startsWith; teks asli tetap untuk pencocokan di memori', () => {
    expect(siapkanKataKunci('%')).toEqual({ awalan: '%', awalanLike: '\\%', fulltext: null });
    expect(siapkanKataKunci('a_b\\c%').awalanLike).toBe('a\\_b\\\\c\\%');
    expect(escapeLike('LT-000')).toBe('LT-000');
  });

  it('dibatasi 10 kata dan 255 karakter', () => {
    const banyak = Array.from({ length: 15 }, (_, i) => `kata${i}`).join(' ');
    expect(siapkanKataKunci(banyak).fulltext.split(' ')).toHaveLength(10);
    expect(siapkanKataKunci('x'.repeat(300)).awalan).toHaveLength(255);
  });
});

describe('cache kategori', () => {
  const db = { kategori: { findMany: vi.fn() } };

  beforeEach(() => {
    hapusCacheKategori();
    db.kategori.findMany.mockReset();
    db.kategori.findMany.mockResolvedValue([
      { id_kategori: 1, nama_kategori: 'Ilmu Komputer' },
      { id_kategori: 2, nama_kategori: 'Sistem Informasi' },
      { id_kategori: 3, nama_kategori: 'Komputasi Awan' },
    ]);
  });

  it('nama persis (tidak peka huruf besar/kecil) -> id; tidak ada -> null', async () => {
    expect(await cariIdKategori(db, ' ilmu komputer ')).toBe(1);
    expect(await cariIdKategori(db, 'Tidak Ada')).toBeNull();
  });

  it('mengandung teks -> semua id yang cocok; teks kosong -> []', async () => {
    expect(await cariIdKategoriMengandung(db, 'komput')).toEqual([1, 3]);
    expect(await cariIdKategoriMengandung(db, '  ')).toEqual([]);
  });

  it('dibaca sekali selama 5 menit; dikosongkan oleh hapusCacheKategori', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      await cariIdKategori(db, 'Ilmu Komputer');
      await cariIdKategoriMengandung(db, 'sistem');
      expect(db.kategori.findMany).toHaveBeenCalledTimes(1);

      vi.setSystemTime(Date.now() + 5 * 60_000 + 1);
      await ambilDaftarKategori(db);
      expect(db.kategori.findMany).toHaveBeenCalledTimes(2);

      hapusCacheKategori();
      await ambilDaftarKategori(db);
      expect(db.kategori.findMany).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gagal membaca tidak disimpan di cache', async () => {
    db.kategori.findMany.mockRejectedValueOnce(new Error('db mati'));
    await expect(ambilDaftarKategori(db)).rejects.toThrow('db mati');
    expect(await cariIdKategori(db, 'Sistem Informasi')).toBe(2);
  });
});
