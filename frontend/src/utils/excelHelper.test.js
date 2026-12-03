import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EXCEL_TEMPLATE_COLUMNS,
  OPTIONAL_EXCEL_COLUMNS,
  downloadExcelTemplate,
  parseExcelFile,
} from './excelHelper';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const makeMockFile = (content, name) => {
  const buf =
    typeof content === 'string'
      ? new TextEncoder().encode(content).buffer
      : content instanceof ArrayBuffer
        ? content
        : content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength);

  return {
    name,
    size: buf.byteLength,
    arrayBuffer: async () => buf,
  };
};

describe('excelHelper', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('exports template and optional column definitions', () => {
    expect(EXCEL_TEMPLATE_COLUMNS).toContain('Judul Buku');
    expect(EXCEL_TEMPLATE_COLUMNS).toContain('ISBN');
    expect(OPTIONAL_EXCEL_COLUMNS).toEqual(
      expect.arrayContaining(['Edisi / Cetakan', 'Kode Eksemplar', 'Lokasi Rak'])
    );
  });

  it('triggers template download with expected filename and href', () => {
    const clickMock = vi.fn();
    const anchorMock = { href: '', download: '', click: clickMock };
    const createSpy = vi.spyOn(document, 'createElement').mockReturnValue(anchorMock);
    const appendSpy = vi.spyOn(document.body, 'appendChild').mockImplementation(() => {});
    const removeSpy = vi.spyOn(document.body, 'removeChild').mockImplementation(() => {});

    downloadExcelTemplate();

    expect(createSpy).toHaveBeenCalledWith('a');
    expect(anchorMock.href).toBe('/public/template/template_import_buku.xlsx');
    expect(anchorMock.download).toBe('template_import_buku.xlsx');
    expect(appendSpy).toHaveBeenCalledWith(anchorMock);
    expect(clickMock).toHaveBeenCalledTimes(1);
    expect(removeSpy).toHaveBeenCalledWith(anchorMock);
  });

  it('parses the bundled template_import_buku.xlsx file cleanly', async () => {
    const xlsxPath = path.resolve(
      __dirname,
      '../../../backend/app/public/template/template_import_buku.xlsx'
    );
    const xlsxBytes = fs.readFileSync(xlsxPath);

    const parsed = await parseExcelFile(makeMockFile(xlsxBytes, 'template_import_buku.xlsx'), []);
    expect(parsed.conflicts).toEqual([]);
    expect(parsed.items.length).toBeGreaterThanOrEqual(2);
    expect(parsed.items[0].judul).toBeTruthy();
  });

  it('parses CSV with semicolon delimiter, UTF-8 BOM, author grouping, and quoted fields', async () => {
    const csvContent =
      '\uFEFFJudul;Penulis / Pengarang;Kategori;Penerbit;Tahun Terbit;Edisi;ISBN;Nomor Panggil;Bahasa;Deskripsi;Kode Eksemplar;Lokasi Rak\n' +
      '"Clean Code ""Annotated""";Robert C. Martin, Kent Beck;Ilmu Komputer;Prentice Hall;2008;1;9780132350884;005.1 MAR c;Inggris;"Panduan, praktik; terbaik";EKS-CC-01;Rak IT-1\n' +
      '"Clean Code ""Annotated""";Kent Beck, Robert C. Martin;Ilmu Komputer;Prentice Hall;2008;1;9780132350884;005.1 MAR c;Inggris;"Panduan, praktik; terbaik";EKS-CC-02;Rak IT-2\n';

    const result = await parseExcelFile(makeMockFile(csvContent, 'import.csv'), []);
    expect(result.conflicts).toEqual([]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].judul).toBe('Clean Code "Annotated"');
    expect(result.items[0].eksemplar).toHaveLength(2);
    expect(result.items[0].lokasi_rak).toBe('Rak IT-1');
    expect(result.items[0].eksemplar.map((e) => e.lokasi_rak)).toEqual(['Rak IT-1', 'Rak IT-2']);
  });

  it('detects DB and in-file ISBN and Kode Eksemplar conflicts in CSV imports', async () => {
    const csvContent = [
      'Judul,Penulis / Pengarang,Kategori,Penerbit,Tahun Terbit,Edisi,ISBN,Nomor Panggil,Bahasa,Deskripsi,Kode Eksemplar,Lokasi Rak',
      'Buku A,Penulis A,Teknologi,Penerbit X,2024,1,111-222,001 A,Indonesia,Desc A,DUP-EKS-DB,Rak 1',
      'Buku B,Penulis B,Teknologi,Penerbit Y,2024,1,999-DB-CONFLICT,002 B,Indonesia,Desc B,DUP-IN-FILE,Rak 2',
      'Buku C,Penulis C,Teknologi,Penerbit Z,2024,1,888-IN-FILE,003 C,Indonesia,Desc C,DUP-IN-FILE,Rak 3',
      'Buku D,Penulis D,Teknologi,Penerbit W,2024,1,888-IN-FILE,004 D,Indonesia,Desc D,EKS-OK,Rak 4',
    ].join('\n');

    const existing = [
      {
        id_koleksi: 10,
        judul: 'Buku Lama',
        pengarang: 'Penulis Lama',
        penerbit: 'Penerbit Lama',
        tahun_terbit: 2020,
        isbn: '999-DB-CONFLICT',
        eksemplar: [{ kode_eksemplar: 'DUP-EKS-DB' }],
      },
    ];

    const result = await parseExcelFile(makeMockFile(csvContent, 'conflicts.csv'), existing);
    expect(result.conflicts.length).toBeGreaterThanOrEqual(4);
    expect(result.conflicts.some((c) => c.includes('DUP-EKS-DB') && c.includes('database'))).toBe(
      true
    );
    expect(
      result.conflicts.some((c) => c.includes('999-DB-CONFLICT') && c.includes('database'))
    ).toBe(true);
    expect(result.conflicts.some((c) => c.includes('DUP-IN-FILE') && c.includes('duplikat'))).toBe(
      true
    );
    expect(result.conflicts.some((c) => c.includes('888-IN-FILE'))).toBe(true);
  });

  it('rejects missing file, empty csv, missing required fields, and invalid xlsx ZIPs', async () => {
    await expect(parseExcelFile(null)).rejects.toThrow('Pilih file Excel terlebih dahulu.');
    await expect(parseExcelFile(makeMockFile('a,b', 'books.csv'))).rejects.toThrow(
      'minimal 1 baris data buku'
    );
    await expect(parseExcelFile(makeMockFile('plain', 'books.txt'))).rejects.toThrow(
      'minimal 1 baris data buku'
    );
    await expect(
      parseExcelFile(makeMockFile(new Uint8Array([1, 2, 3, 4]), 'broken.xlsx'))
    ).rejects.toThrow('minimal 1 baris data buku');

    const incompleteCsv =
      'Judul,Penulis / Pengarang,Kategori,Penerbit,Tahun Terbit,ISBN,Nomor Panggil,Bahasa,Deskripsi\n' +
      'Hanya Judul,,,,,,,,\n';
    await expect(parseExcelFile(makeMockFile(incompleteCsv, 'bad.csv'))).rejects.toThrow(
      'belum lengkap'
    );

    const emptyDataCsv =
      'Judul,Penulis / Pengarang,Kategori,Penerbit,Tahun Terbit,ISBN,Nomor Panggil,Bahasa,Deskripsi\n';
    await expect(parseExcelFile(makeMockFile(emptyDataCsv, 'empty.csv'))).rejects.toThrow(
      'minimal 1 baris data buku'
    );
  });
});

describe('parseCsvText: tanda kutip dan nomor baris', () => {
  it('baris baru dan pemisah di dalam tanda kutip tetap satu kolom', async () => {
    const { parseCsvText } = await import('./excelHelper.js');
    const csv = 'NIM,Nama\r\n2211523001,"Siti\nRahma, S.Kom"\r\n2211523002,"Budi ""B"""\r\n';
    expect(parseCsvText(csv)).toEqual([
      ['NIM', 'Nama'],
      ['2211523001', 'Siti\nRahma, S.Kom'],
      ['2211523002', 'Budi "B"'],
    ]);
  });

  it('default membuang baris kosong; simpanBarisKosong mempertahankannya (kecuali di akhir file)', async () => {
    const { parseCsvText } = await import('./excelHelper.js');
    const csv = 'NIM;Nama\n\n2211523001;Siti\n   \n2211523002;Budi\n\n';
    expect(parseCsvText(csv)).toEqual([['NIM', 'Nama'], ['2211523001', 'Siti'], ['2211523002', 'Budi']]);
    expect(parseCsvText(csv, { simpanBarisKosong: true })).toEqual([
      ['NIM', 'Nama'],
      [],
      ['2211523001', 'Siti'],
      [],
      ['2211523002', 'Budi'],
    ]);
    expect(parseCsvText('  \n')).toEqual([]);
  });

  it('pemisah titik koma tetap terdeteksi walau file diawali baris kosong', async () => {
    const { parseCsvText } = await import('./excelHelper.js');
    expect(parseCsvText('\n\nNIM;Nama\n2211523001;Siti, S.Kom\n', { simpanBarisKosong: true })).toEqual([
      [],
      [],
      ['NIM', 'Nama'],
      ['2211523001', 'Siti, S.Kom'],
    ]);
    expect(parseCsvText('\nNIM,Nama\n2211523001,Siti\n')).toEqual([['NIM', 'Nama'], ['2211523001', 'Siti']]);
  });
});
