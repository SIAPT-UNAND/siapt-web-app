// Pembaca file CSV hasil ekspor bibliografi SLiMS (menu Bibliography > Data Export).
import { createHash } from 'node:crypto';

// Urutan kolom ekspor SLiMS 9. Versi lama tidak punya "sor";
// tiga kolom terakhir selalu authors, topics, item_code.
const URUTAN_KOLOM = [
  'title', 'gmd_name', 'edition', 'isbn_issn', 'publisher_name', 'publish_year', 'collation',
  'series_title', 'call_number', 'language_name', 'place_name', 'classification', 'notes', 'image',
];

// Kelas DDC (angka pertama klasifikasi) mengikuti kategori pada prisma/seed.js
export const KATEGORI_DDC = [
  'Ilmu Komputer, Informasi & Karya Umum',
  'Filsafat & Psikologi',
  'Agama',
  'Ilmu Sosial',
  'Bahasa',
  'Sains & Matematika',
  'Teknologi',
  'Seni & Rekreasi',
  'Sastra',
  'Sejarah & Geografi',
];
export const KATEGORI_LAIN = 'Lainnya';

export function pisahkanPemisah(teks) {
  const barisPertama = teks.slice(0, teks.indexOf('\n') + 1 || teks.length);
  const hitung = (c) => barisPertama.split(c).length - 1;
  return [',', ';', '\t'].sort((a, b) => hitung(b) - hitung(a))[0];
}

export function parseCsv(isi) {
  const teks = String(isi).replace(/^\uFEFF/, '');
  const pemisah = pisahkanPemisah(teks);
  const baris = [];
  let kolom = [];
  let nilai = '';
  let dikutip = false;

  for (let i = 0; i < teks.length; i += 1) {
    const c = teks[i];
    if (dikutip) {
      if (c === '"' && teks[i + 1] === '"') {
        nilai += '"';
        i += 1;
      } else if (c === '\\' && teks[i + 1] === '"') {
        nilai += '"';
        i += 1;
      } else if (c === '"') {
        dikutip = false;
      } else {
        nilai += c;
      }
    } else if (c === '"' && nilai === '') {
      dikutip = true;
    } else if (c === pemisah) {
      kolom.push(nilai);
      nilai = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && teks[i + 1] === '\n') i += 1;
      kolom.push(nilai);
      baris.push(kolom);
      kolom = [];
      nilai = '';
    } else {
      nilai += c;
    }
  }
  if (nilai !== '' || kolom.length) {
    kolom.push(nilai);
    baris.push(kolom);
  }
  return baris.filter((b) => b.some((v) => v.trim()));
}

// "<Nama Satu><Nama Dua>" -> ["Nama Satu", "Nama Dua"]
export function daftarKurung(teks) {
  const t = String(teks ?? '').trim();
  if (!t) return [];
  const cocok = t.match(/<[^<>]*>/g);
  const bagian = cocok ? cocok.map((s) => s.slice(1, -1)) : t.split(';');
  return [...new Set(bagian.map((s) => s.trim()).filter(Boolean))];
}

export function kategoriDariKlasifikasi(klasifikasi, nomorPanggil) {
  const angka = `${klasifikasi ?? ''} ${nomorPanggil ?? ''}`.match(/(?<!\d)\d{3}(?!\d)/);
  return angka ? KATEGORI_DDC[Number(angka[0][0])] : KATEGORI_LAIN;
}

const potong = (teks, maks = 255) => {
  const t = String(teks ?? '').replaceAll('\\n', ' ').trim();
  return t && t.toUpperCase() !== 'NULL' ? t.slice(0, maks) : null;
};

// Ubah satu data bibliografi SLiMS menjadi bentuk yang dipakai importer
export function susunBuku(ambil, { baris, pengarang: daftarPengarang, topik, kodeEksemplar }) {
  const judul = potong(ambil('title'));
  const pengarang = daftarPengarang.map((n) => n.slice(0, 255));
  const penerbit = potong(ambil('publisher_name'));
  const tahun = Number(String(ambil('publish_year') ?? '').match(/(19|20)\d{2}/)?.[0]) || null;
  const edisi = potong(ambil('edition'));
  const catatan = potong(ambil('notes'), 4000);

  const sidik = createHash('sha1')
    .update([judul, pengarang.join(';'), penerbit, tahun, edisi].join('|').toLowerCase())
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();

  return {
    baris,
    kode_koleksi: `SLIMS-${sidik}`,
    judul,
    pengarang,
    kategori: kategoriDariKlasifikasi(ambil('classification'), ambil('call_number')),
    isbn: potong(ambil('isbn_issn')),
    penerbit,
    tahun_terbit: tahun,
    edisi,
    nomor_panggil: potong(ambil('call_number')),
    bahasa: potong(ambil('language_name')),
    deskripsi:
      [catatan, topik.length ? `Topik: ${topik.join(', ')}` : null].filter(Boolean).join('\n') || null,
    kode_eksemplar: kodeEksemplar.map((k) => k.slice(0, 255)),
  };
}

export function bacaEksporSlims(isi) {
  const semua = parseCsv(isi);
  if (!semua.length) return [];

  const kepala = semua[0].map((k) => k.trim().toLowerCase());
  const adaKepala = kepala.includes('title');
  const data = adaKepala ? semua.slice(1) : semua;

  return data.map((b, indeks) => {
    const nomorBaris = indeks + (adaKepala ? 2 : 1);
    if (!adaKepala && b.length < 17) {
      throw new Error(
        `Baris ${nomorBaris} hanya punya ${b.length} kolom. File ini sepertinya bukan ekspor bibliografi SLiMS.`,
      );
    }
    const ambil = (nama) => {
      if (adaKepala) return b[kepala.indexOf(nama)];
      const akhir = { authors: 3, topics: 2, item_code: 1 }[nama];
      return akhir ? b[b.length - akhir] : b[URUTAN_KOLOM.indexOf(nama)];
    };

    return susunBuku(ambil, {
      baris: nomorBaris,
      pengarang: daftarKurung(ambil('authors')),
      topik: daftarKurung(ambil('topics')),
      kodeEksemplar: daftarKurung(ambil('item_code')),
    });
  });
}
