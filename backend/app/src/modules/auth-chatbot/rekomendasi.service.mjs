// Rekomendasi dan pencarian buku dari katalog (tabel koleksi).
// Jawaban selalu disusun dari data database, sehingga judul buku tidak pernah dikarang.

export const AWALAN_KATALOG = 'Dari katalog perpustakaan:';
export const MAKS_REKOMENDASI = 5;
const BATAS_KANDIDAT = 500;

// Permintaan yang jelas meminta rekomendasi bacaan
const POLA_REKOMENDASI = /\b(rekomendasi(kan|in)?|rekomen|recommend(ation)?s?|saran(kan|in)?)\b/;
const POLA_OBJEK = /\b(buku|bacaan|novel|referensi|literatur|koleksi|books?)\b/;
const POLA_CARI = [
  /\b(ada|punya|carikan|cariin|cari|mencari|nyari|butuh|perlu)( [a-z0-9]+){0,2}? (buku|bku|novel|referensi|literatur)\b/,
  /\b(buku|bku|novel|referensi|literatur) (tentang|ttg|mengenai|soal|karya|karangan|untuk belajar|buat belajar|bertema)\b/,
  /\b(buku|bacaan|novel) (apa )?(yang )?(bagus|menarik|cocok)\b/,
];
// Kata yang menandakan pertanyaan soal layanan, bukan pencarian buku
const POLA_LAYANAN =
  /\b(bagaimana|gimana|gmn|cara|kenapa|kapan|berapa|batas|maksimal|denda|hilang|rusak|telat|terlambat|kembali\w*|balikin|perpanjang\w*|usul\w*|dipinjam saya|saya pinjam)\b/;

const KATA_BUANG = new Set(
  (
    'rekomendasi rekomendasikan rekomendasiin rekomen recommend recommendation recommendations saran sarankan saranin ' +
    'buku bku bacaan novel referensi literatur koleksi book books judul tentang ttg mengenai soal karya karangan bertema topik tema ' +
    'ada punya carikan cariin cari mencari nyari butuh perlu minta tolong mohon dong ya kak min bisa boleh mau ingin ' +
    'saya aku kamu anda untukku buatku aku apa apakah yang di ke dari dan atau untuk buat dengan pada ini itu perpustakaan perpus ' +
    'bagus menarik cocok terbaik baru terbaru belajar mempelajari baca dibaca membaca beberapa dong sih nya kah halo hai ' +
    'about the a an for of me please some any'
  ).split(' '),
);

// Satu topik bisa tertulis dengan istilah berbeda di katalog
const PADANAN_TOPIK = {
  pemrograman: ['programming', 'program', 'code', 'coding', 'software', 'perangkat lunak'],
  programming: ['pemrograman', 'program', 'code', 'perangkat lunak'],
  coding: ['pemrograman', 'programming', 'code', 'perangkat lunak'],
  komputer: ['computer', 'informatika'],
  informatika: ['komputer', 'computer'],
  jaringan: ['network'],
  database: ['basis data'],
  matematika: ['kalkulus', 'calculus', 'mathematics'],
  kalkulus: ['calculus', 'matematika'],
  psikologi: ['psychology', 'mental'],
  filsafat: ['philosophy', 'stoikisme'],
  islam: ['agama', 'quran'],
  agama: ['islam', 'quran'],
  sejarah: ['history'],
  novel: ['sastra', 'roman'],
  sastra: ['roman', 'novel'],
  bahasa: ['linguistik'],
  seni: ['art', 'desain'],
};

function normal(teks) {
  return ` ${String(teks ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

export function mintaRekomendasi(pesan) {
  const t = normal(pesan).trim();
  if (POLA_REKOMENDASI.test(t) && (POLA_OBJEK.test(t) || /\brekomen/.test(t))) return true;
  if (POLA_LAYANAN.test(t)) return false;
  return POLA_CARI.some((pola) => pola.test(t));
}

// Ambil kata topik dari pertanyaan, misalnya "rekomendasi buku tentang jaringan" -> ["jaringan"]
export function ambilTopik(pesan) {
  let t = normal(pesan);
  // "novel" dan "sastra" adalah jenis bacaan sekaligus topik
  const jenis = / novel /.test(t) ? ['novel'] : [];
  t = t.replace(/ basis data /g, ' database ');
  const kata = t
    .trim()
    .split(' ')
    .filter((k) => k.length >= 2 && !KATA_BUANG.has(k));
  return [...new Set([...kata, ...jenis])].slice(0, 6);
}

function variasi(topik) {
  return [topik, ...(PADANAN_TOPIK[topik] ?? [])];
}

// Cocokkan di awal kata; kata sangat pendek (misal "ai") harus sama persis
function memuat(teks, kata) {
  return teks.includes(kata.length <= 3 ? ` ${kata} ` : ` ${kata}`);
}

function namaPengarang(buku) {
  return (buku.koleksi_pengarang ?? [])
    .map((kp) => kp.pengarang?.nama_pengarang)
    .filter(Boolean)
    .join(', ');
}

export function nilaiBuku(buku, topik) {
  const bagian = [
    [normal(buku.judul), 5],
    [normal(buku.kategori?.nama_kategori), 3],
    [normal(namaPengarang(buku)), 4],
    [normal(buku.deskripsi), 2],
    [normal(buku.penerbit), 1],
  ];
  let total = 0;
  for (const t of topik) {
    let terbaik = 0;
    variasi(t).forEach((v, i) => {
      for (const [teks, bobot] of bagian) {
        // padanan istilah bernilai sedikit lebih rendah daripada kata aslinya
        if (memuat(teks, v)) terbaik = Math.max(terbaik, i === 0 ? bobot : bobot * 0.6);
      }
    });
    total += terbaik;
  }
  return total;
}

function jumlahTersedia(buku) {
  return (buku.eksemplar ?? []).filter((e) => !e.status || e.status === 'TERSEDIA').length;
}

export function buatPencariBuku(db) {
  const include = {
    kategori: true,
    koleksi_pengarang: { include: { pengarang: true }, orderBy: { urutan: 'asc' } },
    eksemplar: { select: { status: true, lokasi_rak: true } },
  };

  return async function cariBuku(topik = []) {
    const where = { status_aktif: true };
    const istilah = [...new Set(topik.flatMap(variasi))];
    if (istilah.length) {
      where.OR = istilah.flatMap((k) => [
        { judul: { contains: k } },
        { deskripsi: { contains: k } },
        { penerbit: { contains: k } },
        { kategori: { nama_kategori: { contains: k } } },
        { koleksi_pengarang: { some: { pengarang: { nama_pengarang: { contains: k } } } } },
      ]);
    }
    return db.koleksi.findMany({
      where,
      include,
      orderBy: [{ tahun_terbit: 'desc' }, { id_koleksi: 'desc' }],
      take: BATAS_KANDIDAT,
    });
  };
}

export function pilihBuku(daftar, topik, maks = MAKS_REKOMENDASI) {
  return daftar
    .map((buku) => ({
      buku,
      nilai: topik.length ? nilaiBuku(buku, topik) : 0,
      tersedia: jumlahTersedia(buku),
    }))
    .filter((h) => !topik.length || h.nilai > 0)
    .sort(
      (a, b) =>
        b.nilai - a.nilai ||
        Number(b.tersedia > 0) - Number(a.tersedia > 0) ||
        (b.buku.tahun_terbit ?? 0) - (a.buku.tahun_terbit ?? 0),
    )
    .slice(0, maks);
}

function formatBuku({ buku, tersedia }, nomor) {
  const pengarang = namaPengarang(buku) || 'Anonim';
  const tahun = buku.tahun_terbit ? ` (${buku.tahun_terbit})` : '';
  const total = buku.eksemplar?.length ?? 0;
  const rak = [...new Set((buku.eksemplar ?? []).map((e) => e.lokasi_rak).filter(Boolean))].join(', ');

  const info = [
    total ? `Tersedia ${tersedia} dari ${total}` : 'Belum ada data eksemplar',
    rak ? `Rak: ${rak}` : null,
    buku.nomor_panggil ? `No. panggil: ${buku.nomor_panggil}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  return `${nomor}. ${buku.judul} - ${pengarang}${tahun}\n   ${info}`;
}

export async function jawabRekomendasi(pesan, cariBuku) {
  const topik = ambilTopik(pesan);
  const terpilih = pilihBuku(await cariBuku(topik), topik);
  const label = topik.join(' ');

  if (terpilih.length) {
    const pembuka = topik.length
      ? `${AWALAN_KATALOG} ini buku yang cocok dengan "${label}".`
      : `${AWALAN_KATALOG} ini beberapa buku yang bisa kamu coba.`;
    const penutup = topik.length
      ? 'Cari judulnya di Beranda untuk melihat detail atau meminjam.'
      : 'Supaya lebih pas, sebutkan topiknya, misalnya "rekomendasi buku tentang jaringan".';
    return {
      ditemukan: true,
      jawaban: `${pembuka}\n\n${terpilih.map((h, i) => formatBuku(h, i + 1)).join('\n')}\n\n${penutup}`,
    };
  }

  return {
    ditemukan: false,
    jawaban: topik.length
      ? `Aku belum menemukan buku tentang "${label}" di katalog. Coba kata kunci lain, atau ajukan pertanyaan ini ke Pustakawan.`
      : 'Katalog belum memiliki data buku. Silakan tanyakan ke Pustakawan.',
  };
}

// Menentukan label sumber saat riwayat percakapan dimuat ulang
export function sumberDariRiwayat(baris) {
  if (baris.is_fallback) return 'whatsapp';
  if (baris.id_faq) return 'faq';
  return String(baris.jawaban ?? '').startsWith(AWALAN_KATALOG) ? 'katalog' : 'gemini';
}
