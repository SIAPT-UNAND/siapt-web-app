import { describe, expect, it, vi } from 'vitest';
import {
  AWALAN_KATALOG,
  ambilTopik,
  buatPencariBuku,
  jawabRekomendasi,
  mintaRekomendasi,
  sumberDariRiwayat,
} from './rekomendasi.service.mjs';
import { answerQuestion, isiKetentuan, findFaqMatch, jawabSapaan } from './chatbot.service.mjs';
import { FAQ_AWAL } from './faq.data.mjs';

const buku = (judul, kategori, deskripsi = '', status = 'TERSEDIA') => ({
  judul,
  deskripsi,
  tahun_terbit: 2020,
  kategori: { nama_kategori: kategori },
  koleksi_pengarang: [{ pengarang: { nama_pengarang: 'Penulis Uji' } }],
  eksemplar: [{ status, lokasi_rak: 'RAK-01' }],
});

const katalog = [
  buku('Clean Code', 'Ilmu Komputer', 'Panduan penulisan kode dan perangkat lunak'),
  buku('Internet of Things dan Jaringan Komputer', 'Teknologi'),
  buku('Bumi Manusia', 'Sastra', 'Roman sejarah'),
];

const faqs = FAQ_AWAL.map((f, i) => ({ ...f, id_faq: i + 1 }));
const user = { nama: 'Demo', pengenal: 'anggota01' };

describe('mintaRekomendasi', () => {
  it('mengenali permintaan buku', () => {
    for (const t of [
      'Rekomendasikan buku untukku',
      'rekomendasi novel dong',
      'ada buku tentang jaringan?',
      'carikan referensi pemrograman',
      'buku apa yang bagus',
    ]) {
      expect(mintaRekomendasi(t), t).toBe(true);
    }
  });

  it('tidak menganggap pertanyaan layanan sebagai pencarian buku', () => {
    for (const t of [
      'Bagaimana cara mencari buku?',
      'ada batas buku yang dipinjam?',
      'buku saya hilang',
      'Kapan denda dikenakan?',
    ]) {
      expect(mintaRekomendasi(t), t).toBe(false);
    }
  });
});

describe('jawabRekomendasi', () => {
  it('mengambil topik', () => {
    expect(ambilTopik('Rekomendasi buku tentang jaringan dong')).toEqual(['jaringan']);
  });

  it('memilih buku sesuai topik dan padanannya', async () => {
    const hasil = await jawabRekomendasi('buku tentang pemrograman', async () => katalog);
    expect(hasil.ditemukan).toBe(true);
    expect(hasil.jawaban.startsWith(AWALAN_KATALOG)).toBe(true);
    expect(hasil.jawaban).toContain('Clean Code');
    expect(hasil.jawaban).not.toContain('Bumi Manusia');
  });

  it('memberi daftar umum tanpa topik', async () => {
    const hasil = await jawabRekomendasi('Rekomendasikan buku untukku', async () => katalog);
    expect(hasil.jawaban).toContain('3. ');
  });

  it('jujur jika tidak ada buku yang cocok', async () => {
    const hasil = await jawabRekomendasi('buku tentang astronomi', async () => katalog);
    expect(hasil.ditemukan).toBe(false);
    const kosong = await jawabRekomendasi('rekomendasi buku', async () => []);
    expect(kosong.ditemukan).toBe(false);
  });

  it('hanya mencari koleksi aktif', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const cari = buatPencariBuku({ koleksi: { findMany } });
    await cari(['jaringan']);
    await cari([]);
    expect(findMany.mock.calls[0][0].where.status_aktif).toBe(true);
    expect(findMany.mock.calls[0][0].where.OR.length).toBeGreaterThan(0);
    expect(findMany.mock.calls[1][0].where.OR).toBeUndefined();
  });

  it('menentukan label sumber riwayat', () => {
    expect(sumberDariRiwayat({ is_fallback: true })).toBe('whatsapp');
    expect(sumberDariRiwayat({ id_faq: 1 })).toBe('faq');
    expect(sumberDariRiwayat({ jawaban: `${AWALAN_KATALOG} x` })).toBe('katalog');
    expect(sumberDariRiwayat({ jawaban: 'x' })).toBe('gemini');
  });
});

describe('chatbot dengan FAQ bawaan', () => {
  const tanya = (pesan, extra = {}) =>
    answerQuestion({ pesan, faqs, user, nomorWa: '62', gemini: {}, ...extra });

  it('setiap pertanyaan FAQ menemukan dirinya sendiri', () => {
    for (const f of faqs) expect(findFaqMatch(f.pertanyaan, faqs)?.id_faq, f.pertanyaan).toBe(f.id_faq);
  });

  it.each([
    ['gimana cara minjem buku?', 'Bagaimana cara meminjam koleksi?'],
    ['gmn bayar denda', 'Bagaimana cara membayar denda?'],
    ['cara balikin buku', 'Bagaimana cara mengembalikan koleksi?'],
    ['berapa tarif denda', 'Berapa tarif denda keterlambatan?'],
    ['kenapa saya ga bisa pinjam', 'Kenapa saya tidak bisa meminjam buku?'],
    ['lupa password', 'Saya lupa kata sandi, bagaimana?'],
    ['maksimal pinjam berapa buku', 'Berapa maksimal buku yang boleh dipinjam?'],
  ])('memahami "%s"', (pesan, harapan) => {
    expect(findFaqMatch(pesan, faqs)?.pertanyaan).toBe(harapan);
  });

  it('tidak menjawab perpanjangan atau buku hilang dengan FAQ yang tidak membahasnya', () => {
    expect(findFaqMatch('bisa perpanjang pinjaman?', faqs)).toBeNull();
    expect(findFaqMatch('buku pinjaman saya hilang', faqs)).toBeNull();
  });

  it('mengisi angka dari konfigurasi', async () => {
    const hasil = await tanya('Berapa tarif denda keterlambatan?', { ketentuan: { tarif_denda: 1000 } });
    expect(hasil.jawaban).toContain('Rp1.000 per hari');
    expect(isiKetentuan('{maks_pinjam}')).toBe('sesuai pengaturan perpustakaan');
  });

  it('menjawab rekomendasi dari katalog', async () => {
    const hasil = await tanya('ada buku tentang jaringan?', { cariBuku: async () => katalog });
    expect(hasil.sumber).toBe('katalog');
    const kosong = await tanya('ada buku tentang astronomi?', { cariBuku: async () => katalog });
    expect(kosong.fallback).toBe(true);
  });

  it('tetap berjalan jika katalog gagal dibaca', async () => {
    const hasil = await tanya('ada buku tentang jaringan?', {
      cariBuku: async () => {
        throw new Error('db mati');
      },
    });
    expect(hasil.sumber).toBe('whatsapp');
  });

  it('membalas sapaan tanpa AI', async () => {
    expect((await tanya('Halo kak')).sumber).toBe('sistem');
    expect(jawabSapaan('makasih ya')).toBeTruthy();
  });

  it('memberi saran pertanyaan mirip saat AI tidak tersedia', async () => {
    const hasil = await tanya('saya bingung soal denda dan pembayaran kemarin itu loh tolong dibantu ya');
    expect(hasil.fallback).toBe(true);
    expect(hasil.jawaban).toContain('Mungkin salah satu pertanyaan ini');
  });
});
