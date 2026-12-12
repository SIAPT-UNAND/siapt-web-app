import { describe, expect, it } from 'vitest';
import { BATAS_BARIS_IMPOR, bacaFileTabel, periksaBarisAkun, petakanBarisAkun } from './imporAkunUtils.js';

describe('petakanBarisAkun', () => {
  it('mengenali judul kolom template dan variasinya; baris kosong diabaikan; nomor baris sesuai Excel', () => {
    const { baris, error } = petakanBarisAkun([
      ['Nama Lengkap', ' NIM '],
      ['Siti Rahma', '2211523001'],
      ['', ''],
      ['Budi', '2211523002'],
    ]);
    expect(error).toBe('');
    expect(baris).toEqual([
      { baris: 2, pengenal: '2211523001', nama: 'Siti Rahma' },
      { baris: 4, pengenal: '2211523002', nama: 'Budi' },
    ]);
    expect(petakanBarisAkun([['NPM', 'Nama Mahasiswa'], ['22115230', 'A B']]).baris).toHaveLength(1);
  });

  it('judul tidak dikenal, file kosong, hanya judul, dan melebihi batas', () => {
    expect(petakanBarisAkun([['Kode', 'Nama']]).error).toMatch(/Judul kolom tidak dikenali/);
    expect(petakanBarisAkun([]).error).toBe('File kosong.');
    expect(petakanBarisAkun([['NIM', 'Nama']]).error).toBe('File tidak berisi data akun.');
    const banyak = [['NIM', 'Nama'], ...Array.from({ length: BATAS_BARIS_IMPOR + 1 }, (_, i) => [`99${i}000000`, 'X Y'])];
    expect(petakanBarisAkun(banyak)).toEqual({ baris: [], error: expect.stringMatching(/Maksimal 500 baris/) });
  });
});

describe('periksaBarisAkun', () => {
  it('menandai masalah per baris dengan aturan yang sama seperti server', () => {
    const hasil = periksaBarisAkun([
      { baris: 2, pengenal: '2211523001', nama: 'Valid' },
      { baris: 3, pengenal: '', nama: 'Tanpa NIM' },
      { baris: 4, pengenal: '2.21152E+09', nama: 'Ilmiah' },
      { baris: 5, pengenal: '2211 523', nama: 'Spasi' },
      { baris: 6, pengenal: '1234567', nama: 'Pendek' },
      { baris: 7, pengenal: '2211523009', nama: 'A' },
      { baris: 8, pengenal: '2211523001', nama: 'Ganda' },
    ]);
    expect(hasil.map((b) => b.masalah)).toEqual([
      '',
      'NIM wajib diisi.',
      'NIM terbaca sebagai angka ilmiah. Ubah format kolom NIM menjadi Teks.',
      'NIM tidak valid (huruf, angka, titik, garis; maks. 50).',
      'NIM minimal 8 karakter (dipakai sebagai kata sandi awal).',
      'Nama wajib diisi (2–255 karakter).',
      'NIM ganda di file (sama dengan baris 2).',
    ]);
  });
});

describe('bacaFileTabel', () => {
  it('membaca CSV (koma atau titik koma) dan menolak .xls', async () => {
    const csv = new File(['NIM;Nama Lengkap\n2211523001;Siti Rahma\n'], 'akun.csv', { type: 'text/csv' });
    expect(await bacaFileTabel(csv)).toEqual([['NIM', 'Nama Lengkap'], ['2211523001', 'Siti Rahma']]);
    await expect(bacaFileTabel(new File(['x'], 'lama.xls'))).rejects.toThrow(/\.xlsx atau \.csv/);
  });
});

describe('template .xlsx (file statis di backend/app/public/template)', () => {
  it('file template bisa dibaca parser dan hanya berisi judul kolom', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const { NAMA_FILE_TEMPLATE } = await import('./imporAkunUtils.js');
    // vitest dijalankan dari folder frontend
    const lokasi = path.resolve(process.cwd(), '../backend/app/public/template', NAMA_FILE_TEMPLATE);
    const file = new File([readFileSync(lokasi)], NAMA_FILE_TEMPLATE);
    const rows = await bacaFileTabel(file);
    expect(rows).toEqual([['NIM', 'Nama Lengkap']]);
    expect(petakanBarisAkun(rows).error).toBe('File tidak berisi data akun.');
  });

  it('unduhTemplateAkun mengarah ke file statis', async () => {
    const { vi } = await import('vitest');
    const { unduhTemplateAkun, URL_TEMPLATE, NAMA_FILE_TEMPLATE } = await import('./imporAkunUtils.js');
    let tautan = null;
    const klik = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function simpan() {
      tautan = this;
    });
    try {
      unduhTemplateAkun();
      expect(URL_TEMPLATE).toBe('/public/template/template_impor_akun_anggota.xlsx');
      expect(tautan.getAttribute('href')).toBe(URL_TEMPLATE);
      expect(tautan.getAttribute('download')).toBe(NAMA_FILE_TEMPLATE);
    } finally {
      klik.mockRestore();
    }
  });
});

describe('perbaikan review', () => {
  it('NIM berhuruf yang berakhiran E+angka tidak dianggap angka ilmiah', () => {
    const hasil = periksaBarisAkun([
      { baris: 2, pengenal: 'ABCDE123', nama: 'Pengenal Huruf' },
      { baris: 3, pengenal: 'TI2211E99', nama: 'Campuran' },
      { baris: 4, pengenal: '2.21152E+09', nama: 'Ilmiah' },
      { baris: 5, pengenal: '2E10', nama: 'Ilmiah Pendek' },
    ]);
    expect(hasil.map((b) => b.masalah)).toEqual([
      '',
      '',
      'NIM terbaca sebagai angka ilmiah. Ubah format kolom NIM menjadi Teks.',
      'NIM terbaca sebagai angka ilmiah. Ubah format kolom NIM menjadi Teks.',
    ]);
  });

  it('nomor baris sesuai Excel walau ada baris kosong (sebelum judul maupun di tengah data)', async () => {
    const csv = new File(['\nNIM,Nama Lengkap\n\n2211523001,Siti Rahma\n\n\n2211523002,Budi\n'], 'akun.csv');
    const { baris, error } = petakanBarisAkun(await bacaFileTabel(csv));
    expect(error).toBe('');
    expect(baris).toEqual([
      { baris: 4, pengenal: '2211523001', nama: 'Siti Rahma' },
      { baris: 7, pengenal: '2211523002', nama: 'Budi' },
    ]);
  });
});
