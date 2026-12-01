// Pembaca file dump database SLiMS (.sql atau .sql.gz).
// Dibaca sedikit demi sedikit karena ukurannya besar. Hanya tabel katalog yang diambil;
// tabel anggota, peminjaman, dan pengguna SLiMS diabaikan.
import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { StringDecoder } from 'node:string_decoder';
import { susunBuku } from './slims.mjs';

export const TABEL_KATALOG = [
  'biblio', 'biblio_author', 'biblio_topic', 'item',
  'mst_author', 'mst_publisher', 'mst_language', 'mst_topic',
];

const AWAL_PERNYATAAN =
  /^(?:INSERT(?:\s+IGNORE)?\s+INTO|REPLACE\s+INTO|CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?)\s+(?:`?\w+`?\.)?`?(\w+)`?/i;

// Memecah teks SQL menjadi pernyataan. Titik koma di dalam teks atau komentar diabaikan.
export function buatPemecah(terima) {
  let sisa = '';
  let isi = '';
  let kutip = null; // tanda kutip yang sedang terbuka
  let komentar = null; // penutup komentar yang sedang dicari
  let abaikan = false; // pernyataan milik tabel yang tidak diperlukan
  let diperiksa = false;

  function simpan(teks) {
    if (abaikan) return;
    isi += teks;
    if (!diperiksa && isi.length > 200) periksa();
  }

  function periksa() {
    diperiksa = true;
    const cocok = isi.trimStart().match(AWAL_PERNYATAAN);
    if (!cocok || !TABEL_KATALOG.includes(cocok[1].toLowerCase())) {
      abaikan = true;
      isi = '';
    }
  }

  function selesai() {
    if (!diperiksa) periksa();
    if (!abaikan) terima(isi.trim());
    isi = '';
    abaikan = false;
    diperiksa = false;
  }

  function proses(potongan, terakhir) {
    const teks = sisa + potongan;
    sisa = '';
    // sisakan beberapa karakter agar penanda dua huruf tidak terbelah antar potongan
    const batas = terakhir ? teks.length : teks.length - 3;
    let i = 0;

    while (i < batas) {
      if (komentar) {
        const j = teks.indexOf(komentar, i);
        if (j < 0 || j >= batas) {
          i = Math.max(i, batas);
          break;
        }
        i = j + komentar.length;
        komentar = null;
        continue;
      }

      let pola;
      if (kutip === "'") pola = /['\\]/g;
      else if (kutip === '"') pola = /["\\]/g;
      else if (kutip === '`') pola = /`/g;
      else pola = /['"`;#]|--|\/\*/g;
      pola.lastIndex = i;
      const m = pola.exec(teks);

      if (!m || m.index >= batas) {
        simpan(teks.slice(i, batas));
        i = batas;
        break;
      }
      simpan(teks.slice(i, m.index));
      const tanda = m[0];
      i = m.index + tanda.length;

      if (kutip) {
        if (tanda === '\\') {
          simpan(teks.slice(m.index, m.index + 2));
          i = m.index + 2;
        } else {
          simpan(tanda);
          kutip = null;
        }
      } else if (tanda === ';') {
        selesai();
      } else if (tanda === '#' || (tanda === '--' && /\s/.test(teks[i] ?? ' '))) {
        komentar = '\n';
      } else if (tanda === '/*') {
        komentar = '*/';
      } else if (tanda === '--') {
        simpan(tanda);
      } else {
        simpan(tanda);
        kutip = tanda;
      }
    }
    sisa = teks.slice(i);
  }

  return {
    tulis: (potongan) => proses(potongan, false),
    tutup() {
      proses('', true);
      if (isi.trim()) selesai();
    },
  };
}

const KARAKTER_LOLOS = { n: '\n', r: '\r', t: '\t', 0: '', b: '', Z: '' };

// "(1,'a',NULL),(2,'b','c')" -> [["1","a",null],["2","b","c"]]
export function bacaNilai(teks) {
  const hasil = [];
  let baris = null;
  let i = 0;
  const n = teks.length;

  while (i < n) {
    const c = teks[i];
    if (!baris) {
      if (c === '(') baris = [];
      i += 1;
    } else if (c === "'" || c === '"') {
      let nilai = '';
      i += 1;
      while (i < n) {
        const d = teks[i];
        if (d === '\\') {
          const e = teks[i + 1];
          nilai += Object.hasOwn(KARAKTER_LOLOS, e) ? KARAKTER_LOLOS[e] : e;
          i += 2;
        } else if (d === c && teks[i + 1] === c) {
          nilai += c;
          i += 2;
        } else if (d === c) {
          i += 1;
          break;
        } else {
          nilai += d;
          i += 1;
        }
      }
      baris.push(nilai);
    } else if (c === ')') {
      hasil.push(baris);
      baris = null;
      i += 1;
    } else if (c === ',' || /\s/.test(c)) {
      i += 1;
    } else {
      let j = i;
      while (j < n && teks[j] !== ',' && teks[j] !== ')') j += 1;
      const mentah = teks.slice(i, j).trim();
      baris.push(mentah.toUpperCase() === 'NULL' ? null : mentah);
      i = j;
    }
  }
  return hasil;
}

const namaKolom = (teks) => [...teks.matchAll(/`?(\w+)`?/g)].map((m) => m[1].toLowerCase());

export function buatPengumpul() {
  const kolom = {};
  const data = Object.fromEntries(TABEL_KATALOG.map((t) => [t, []]));

  function terima(pernyataan) {
    const cocok = pernyataan.match(AWAL_PERNYATAAN);
    if (!cocok) return;
    const tabel = cocok[1].toLowerCase();
    if (!data[tabel]) return;
    const ekor = pernyataan.slice(cocok[0].length);

    if (/^CREATE/i.test(cocok[0])) {
      kolom[tabel] = [...ekor.matchAll(/^\s*`(\w+)`\s+\w+/gm)].map((m) => m[1].toLowerCase());
      return;
    }

    const kepala = ekor.match(/^\s*(?:\(([^)]*)\))?\s*VALUES\s*/i);
    if (!kepala) return;
    const urutan = kepala[1] ? namaKolom(kepala[1]) : kolom[tabel];
    if (!urutan?.length) {
      throw new Error(`Susunan kolom tabel ${tabel} tidak ditemukan di file SQL.`);
    }
    for (const nilai of bacaNilai(ekor.slice(kepala[0].length))) {
      data[tabel].push(Object.fromEntries(urutan.map((k, i) => [k, nilai[i] ?? null])));
    }
  }

  return { terima, data };
}

// Gabungkan tabel-tabel SLiMS menjadi daftar buku
export function gabungkanKatalog(data) {
  const peta = (baris, kunci, nilai) => new Map(baris.map((b) => [b[kunci], b[nilai]]));
  const kelompok = (baris, ambil) => {
    const hasil = new Map();
    for (const b of baris) {
      const v = ambil(b);
      if (!v) continue;
      if (!hasil.has(b.biblio_id)) hasil.set(b.biblio_id, new Set());
      hasil.get(b.biblio_id).add(String(v).trim());
    }
    return hasil;
  };

  const penerbit = peta(data.mst_publisher, 'publisher_id', 'publisher_name');
  const bahasa = peta(data.mst_language, 'language_id', 'language_name');
  const pengarang = peta(data.mst_author, 'author_id', 'author_name');
  const topik = peta(data.mst_topic, 'topic_id', 'topic');

  const pengarangBuku = kelompok(
    [...data.biblio_author].sort((a, b) => Number(a.level) - Number(b.level)),
    (b) => pengarang.get(b.author_id),
  );
  const topikBuku = kelompok(data.biblio_topic, (b) => topik.get(b.topic_id));
  const eksemplar = kelompok(data.item, (b) => b.item_code);

  return data.biblio.map((b, i) => {
    const lengkap = {
      ...b,
      publisher_name: penerbit.get(b.publisher_id),
      language_name: bahasa.get(b.language_id),
    };
    return susunBuku((nama) => lengkap[nama], {
      baris: i + 1,
      pengarang: [...(pengarangBuku.get(b.biblio_id) ?? [])],
      topik: [...(topikBuku.get(b.biblio_id) ?? [])],
      kodeEksemplar: [...(eksemplar.get(b.biblio_id) ?? [])],
    });
  });
}

export async function bacaDumpSlims(lokasi) {
  const pengumpul = buatPengumpul();
  const pemecah = buatPemecah(pengumpul.terima);
  const dekoder = new StringDecoder('utf8');

  const sumber = createReadStream(lokasi);
  let aliran = sumber;
  if (/\.gz$/i.test(lokasi)) {
    aliran = createGunzip();
    sumber.on('error', (err) => aliran.destroy(err));
    sumber.pipe(aliran);
  }

  for await (const potongan of aliran) pemecah.tulis(dekoder.write(potongan));
  pemecah.tulis(dekoder.end());
  pemecah.tutup();

  if (!pengumpul.data.biblio.length) {
    throw new Error('Tabel biblio tidak ditemukan. File ini sepertinya bukan dump database SLiMS.');
  }
  return gabungkanKatalog(pengumpul.data);
}
