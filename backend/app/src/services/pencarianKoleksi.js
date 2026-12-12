/**
 * Bantuan pencarian katalog (GET /api/koleksi).
 *
 * Perilaku pencarian teks memakai indeks FULLTEXT MySQL (MATCH ... AGAINST IN BOOLEAN MODE):
 * yang dicari adalah KATA YANG DIAWALI kata kunci ("algor" menemukan "Algoritma"), bukan lagi
 * potongan teks di mana saja ("goritma" tidak lagi menemukan "Algoritma"). Ini menggantikan
 * LIKE '%kata%' yang memindai seluruh tabel (±460 ms per kueri pada 150 rb judul).
 */

/** Batas bawah panjang kata di indeks FULLTEXT InnoDB (innodb_ft_min_token_size, bawaan 3). */
export const PANJANG_KATA_MIN = 3;
const MAKS_KATA = 10;

// Operator boolean mode yang dibuang agar masukan pengguna tidak mengubah arti kueri.
const OPERATOR_FULLTEXT = /[+\-<>()~*"@]/g;

// Stopword bawaan InnoDB (≥ 3 huruf). Kata ini tidak diindeks, jadi "+the*" tidak menemukan apa pun.
const STOPWORD_INNODB = new Set([
  'about', 'are', 'com', 'for', 'from', 'how', 'the', 'this', 'was',
  'what', 'when', 'where', 'who', 'will', 'with', 'und', 'www',
]);

/**
 * Prisma meneruskan nilai startsWith/contains ke LIKE apa adanya, sehingga "%" dan "_" menjadi
 * wildcard ("%" menemukan semua judul). Di-escape agar dicari sebagai karakter biasa.
 */
export const escapeLike = (teks) => String(teks).replace(/[\\%_]/g, '\\$&');

/**
 * Menyiapkan kata kunci untuk pencarian.
 * @returns {{ awalan: string, awalanLike: string, fulltext: string | null }}
 *   awalan     = teks asli yang dirapikan (untuk pencocokan di memori, mis. nama kategori);
 *   awalanLike = awalan yang sudah di-escape, untuk startsWith (LIKE 'x%');
 *   fulltext   = string boolean mode ("+kata1* +kata2*"), atau null bila tidak ada kata yang
 *                memenuhi syarat (semua < 3 huruf, stopword, atau hanya operator) sehingga
 *                pemanggil harus jatuh ke pencarian awalan.
 */
export function siapkanKataKunci(q) {
  const awalan = String(q ?? '').trim().slice(0, 255);
  const awalanLike = escapeLike(awalan);
  const kata = awalan
    .replace(OPERATOR_FULLTEXT, ' ')
    .split(/\s+/)
    .map((k) => k.toLowerCase())
    .filter((k) => k.length >= PANJANG_KATA_MIN && !STOPWORD_INNODB.has(k));
  const unik = [...new Set(kata)].slice(0, MAKS_KATA);
  return {
    awalan,
    awalanLike,
    fulltext: unik.length > 0 ? unik.map((k) => `+${k}*`).join(' ') : null,
  };
}

// ---------------------------------------------------------------------------
// Cache daftar kategori (nama -> id). Tabelnya kecil dan jarang berubah; menyaring lewat
// id_kategori (berindeks) jauh lebih murah daripada JOIN ke kategori.nama_kategori.
// ---------------------------------------------------------------------------
const KATEGORI_TTL_MS = 5 * 60_000;
let cacheKategori = null;

export const hapusCacheKategori = () => {
  cacheKategori = null;
};

export function ambilDaftarKategori(db) {
  if (cacheKategori && cacheKategori.kedaluwarsa > Date.now()) return cacheKategori.janji;
  const entri = {
    kedaluwarsa: Date.now() + KATEGORI_TTL_MS,
    janji: db.kategori.findMany({ select: { id_kategori: true, nama_kategori: true } }),
  };
  cacheKategori = entri;
  entri.janji.catch(() => {
    if (cacheKategori === entri) cacheKategori = null;
  });
  return entri.janji;
}

const rapikan = (teks) => String(teks ?? '').trim().toLowerCase();

/** id kategori dengan nama persis (tidak peka huruf besar/kecil), atau null bila tidak ada. */
export async function cariIdKategori(db, nama) {
  const target = rapikan(nama);
  const daftar = await ambilDaftarKategori(db);
  return daftar.find((k) => rapikan(k.nama_kategori) === target)?.id_kategori ?? null;
}

/** Semua id kategori yang namanya mengandung teks (dicocokkan di memori). */
export async function cariIdKategoriMengandung(db, teks) {
  const target = rapikan(teks);
  if (!target) return [];
  const daftar = await ambilDaftarKategori(db);
  return daftar.filter((k) => rapikan(k.nama_kategori).includes(target)).map((k) => k.id_kategori);
}
