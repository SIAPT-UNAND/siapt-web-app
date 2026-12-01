import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { bacaDumpSlims, bacaNilai, buatPemecah } from './slims-sql.mjs';

const tabel = (nama, kolom) =>
  `CREATE TABLE \`${nama}\` (\n${kolom.map((k) => `  \`${k}\` text,`).join('\n')}\n  KEY \`x\` (\`${kolom[0]}\`)\n) ENGINE=MyISAM;\n`;

const dump = [
  '-- MySQL dump; contoh\n/*!40101 SET NAMES utf8 */;\n',
  tabel('member', ['member_id', 'member_name']),
  "INSERT INTO `member` VALUES ('1','Rahasia; (jangan diambil) -- ya');\n",
  tabel('biblio', ['biblio_id', 'title', 'publisher_id', 'publish_year', 'classification', 'notes', 'language_id']),
  "INSERT INTO `biblio` VALUES (1,'Jaringan; \\'Dasar\\' -- Jilid 1',5,'2020','004.6',NULL,'id'),(2,'Novel O''Hara (Baru)',NULL,'c1999','813','é','id');\n",
  tabel('mst_publisher', ['publisher_id', 'publisher_name']),
  "INSERT INTO `mst_publisher` VALUES (5,'Andi');\n",
  'INSERT INTO `mst_language` (`language_id`, `language_name`) VALUES (\'id\',\'Indonesia\');\n',
  tabel('mst_author', ['author_id', 'author_name']),
  "INSERT INTO `mst_author` VALUES (7,'Kedua'),(8,'Pertama');\n",
  tabel('biblio_author', ['biblio_id', 'author_id', 'level']),
  'INSERT INTO `biblio_author` VALUES (1,7,2),(1,8,1);\n',
  tabel('item', ['item_id', 'biblio_id', 'item_code']),
  "INSERT INTO `item` VALUES (1,1,'B001'),(2,1,'B002');\n",
].join('');

describe('bacaDumpSlims', () => {
  it('membaca dump terkompresi dan menggabungkan tabelnya', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'slims-'));
    const berkas = join(folder, 'katalog.sql.gz');
    await writeFile(berkas, gzipSync(dump));
    const [a, b] = await bacaDumpSlims(berkas);
    expect(a).toMatchObject({
      judul: "Jaringan; 'Dasar' -- Jilid 1",
      pengarang: ['Pertama', 'Kedua'],
      penerbit: 'Andi',
      bahasa: 'Indonesia',
      tahun_terbit: 2020,
      kode_eksemplar: ['B001', 'B002'],
    });
    expect(b).toMatchObject({ judul: "Novel O'Hara (Baru)", kategori: 'Sastra', deskripsi: 'é' });

    const kosong = join(folder, 'lain.sql');
    await writeFile(kosong, 'SELECT 1;');
    await expect(bacaDumpSlims(kosong)).rejects.toThrow('Tabel biblio');
    await rm(folder, { recursive: true, force: true });
  });

  it('hasilnya sama walau teks datang terpotong kecil', () => {
    const kumpulkan = (ukuran) => {
      const hasil = [];
      const p = buatPemecah((s) => hasil.push(s));
      for (let i = 0; i < dump.length; i += ukuran) p.tulis(dump.slice(i, i + ukuran));
      p.tutup();
      return hasil;
    };
    const utuh = kumpulkan(dump.length);
    for (const n of [1, 2, 3, 7, 64]) expect(kumpulkan(n), String(n)).toEqual(utuh);
    expect(utuh.join()).not.toContain('Rahasia');
  });

  it('membaca nilai NULL, angka, dan karakter khusus', () => {
    expect(bacaNilai("(1,NULL,'a\\nb'),(2,'','x')")).toEqual([
      ['1', null, 'a\nb'],
      ['2', '', 'x'],
    ]);
  });
});
