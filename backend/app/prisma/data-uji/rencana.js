/**
 * Rencana data uji (#183) dalam bentuk data dan fungsi murni, tanpa database.
 * Dipakai oleh prisma/seed-uji.js dan diuji oleh rencana.test.js.
 *
 * Semua tanggal relatif terhadap H = tanggal hari ini zona Asia/Jakarta (WIB, UTC+7).
 * Nilai status mengikuti yang benar-benar ditulis aplikasi di staging (lihat dokumen 09 §5–§6),
 * termasuk yang memicu bug antar modul (dokumen 09 §10). Data uji tidak menyiasati bug.
 */

// ---------------------------------------------------------------------------
// Penanda data uji (hanya data dengan penanda ini yang dibersihkan)
// ---------------------------------------------------------------------------
export const PENANDA = {
  pengenalStaf: 'UJI-',
  pengenalAnggota: '99000000',
  kodeKoleksi: 'KOL-UJI-',
  nomorTransaksi: 'TRX-UJI-',
  faq: '[UJI]',
};

export const PANJANG_MIN_KATA_SANDI = 8;

// ---------------------------------------------------------------------------
// Pengaman target database (dipakai seed-uji.js dan scripts/db-reset.js)
// ---------------------------------------------------------------------------
export const HOST_LOKAL = ['localhost', '127.0.0.1', '::1'];

/** Host dari DATABASE_URL (huruf kecil, tanpa kurung IPv6), atau null bila tidak terbaca. */
export function hostDatabase(databaseUrl) {
  try {
    const host = new URL(String(databaseUrl)).hostname.replace(/^\[|\]$/g, '').toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

/**
 * Menolak target yang bukan database lokal: NODE_ENV=production atau host selain localhost/127.0.0.1/::1.
 * Mengembalikan pesan masalah, atau null bila aman. `izinkanServer` (flag --izinkan-server) melewati cek.
 */
export function periksaTarget({ nodeEnv, databaseUrl, izinkanServer = false }) {
  if (izinkanServer) return null;
  if (nodeEnv === 'production') return 'NODE_ENV=production.';
  const host = hostDatabase(databaseUrl);
  if (!host) return 'DATABASE_URL tidak dapat dibaca.';
  if (!HOST_LOKAL.includes(host)) return `Host database "${host}" bukan database lokal.`;
  return null;
}
export const TARIF_DENDA = 1000;
export const DURASI_PINJAM = 7;

const JAM_MS = 60 * 60 * 1000;
const HARI_MS = 24 * JAM_MS;
const SELISIH_WIB_MS = 7 * JAM_MS;

// ---------------------------------------------------------------------------
// Tanggal
// ---------------------------------------------------------------------------

/** H: tanggal hari ini menurut WIB, sebagai Date pukul 00:00 UTC (cocok untuk kolom @db.Date). */
export function tanggalH(sekarang = new Date()) {
  const wib = new Date(sekarang.getTime() + SELISIH_WIB_MS);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
}

/** Tanggal H + n hari (n boleh negatif), untuk kolom @db.Date. */
export function geserHari(h, n) {
  return new Date(h.getTime() + n * HARI_MS);
}

/** Waktu pada tanggal H + n hari pukul `jam`:`menit` WIB, untuk kolom DateTime. */
export function waktuWib(h, n, jam = 10, menit = 0) {
  return new Date(h.getTime() + n * HARI_MS + (jam * 60 + menit) * 60 * 1000 - SELISIH_WIB_MS);
}

/** Selisih hari kalender antara dua tanggal @db.Date (b − a). */
export function selisihHari(a, b) {
  return Math.round((b.getTime() - a.getTime()) / HARI_MS);
}

/**
 * Hari terlambat menurut aturan modul denda (countOverdueDaysDifference di
 * pengembalian.controller.js): hari setelah jatuh tempo s.d. acuan, TANPA hari Minggu.
 */
export function hitungHariTerlambat(jatuhTempo, acuan) {
  let hari = 0;
  for (let t = jatuhTempo.getTime() + HARI_MS; t <= acuan.getTime(); t += HARI_MS) {
    if (new Date(t).getUTCDay() !== 0) hari += 1;
  }
  return hari;
}

// ---------------------------------------------------------------------------
// Akun (dokumen 09 §2). Kata sandi TIDAK ditulis di sini.
// ---------------------------------------------------------------------------
export const ROLE = { ADMIN: 'Admin', PUSTAKAWAN: 'Pustakawan', ANGGOTA: 'Anggota', PENGELOLA: 'Pengelola' };

export const AKUN = [
  { pengenal: 'UJI-ADM-01', nama: 'Admin Uji Satu', role: ROLE.ADMIN },
  { pengenal: 'UJI-ADM-02', nama: 'Admin Uji Dua', role: ROLE.ADMIN },
  { pengenal: 'UJI-PST-01', nama: 'Pustakawan Uji Satu', role: ROLE.PUSTAKAWAN },
  { pengenal: 'UJI-PST-02', nama: 'Pustakawan Uji Dua', role: ROLE.PUSTAKAWAN },
  { pengenal: 'UJI-PGL-01', nama: 'Pengelola Uji Satu', role: ROLE.PENGELOLA },
  { pengenal: '9900000001', nama: 'Anggota Uji Bersih', role: ROLE.ANGGOTA },
  { pengenal: '9900000002', nama: 'Anggota Uji Hampir Batas', role: ROLE.ANGGOTA },
  { pengenal: '9900000003', nama: 'Anggota Uji Batas Penuh', role: ROLE.ANGGOTA },
  { pengenal: '9900000004', nama: 'Anggota Uji Terlambat', role: ROLE.ANGGOTA },
  { pengenal: '9900000005', nama: 'Anggota Uji Denda', role: ROLE.ANGGOTA },
  { pengenal: '9900000006', nama: 'Anggota Uji Menunggu Verifikasi', role: ROLE.ANGGOTA },
  {
    pengenal: '9900000007',
    nama: 'Anggota Uji Nonaktif',
    role: ROLE.ANGGOTA,
    nonaktif: 'Masa keanggotaan berakhir',
  },
  { pengenal: '9900000008', nama: 'Anggota Uji Ubah Peran', role: ROLE.ANGGOTA },
  { pengenal: '9900000009', nama: 'Anggota Uji Riwayat', role: ROLE.ANGGOTA },
];

export const AKUN_DIBUAT_HARI = -90;
export const PUSTAKAWAN_PENCATAT = 'UJI-PST-01';

// ---------------------------------------------------------------------------
// Kategori (dokumen 09 §3): nama di JSON -> nama kategori yang dipakai
// ---------------------------------------------------------------------------
export const PEMETAAN_KATEGORI = {
  'Ilmu Sosial, Ekonomi & Hukum': 'Ilmu Sosial',
  'Teknologi & Ilmu Terapan': 'Teknologi',
};

export function namaKategori(namaJson) {
  return PEMETAAN_KATEGORI[namaJson] ?? namaJson;
}

/** Pemeriksaan isi koleksi-uji.json; mengembalikan daftar masalah (kosong = baik). */
export function periksaKoleksi(daftar) {
  const masalah = [];
  const kodeKoleksi = new Set();
  const kodeEksemplar = new Set();
  for (const k of daftar) {
    if (!String(k.kode_koleksi ?? '').startsWith(PENANDA.kodeKoleksi)) {
      masalah.push(`Kode koleksi tanpa penanda uji: ${k.kode_koleksi}`);
    }
    if (kodeKoleksi.has(k.kode_koleksi)) masalah.push(`Kode koleksi ganda: ${k.kode_koleksi}`);
    kodeKoleksi.add(k.kode_koleksi);
    if (!k.judul || !k.kategori) masalah.push(`Judul/kategori kosong: ${k.kode_koleksi}`);
    if (!Array.isArray(k.eksemplar) || k.eksemplar.length === 0) {
      masalah.push(`Tanpa eksemplar: ${k.kode_koleksi}`);
    }
    for (const e of k.eksemplar ?? []) {
      if (kodeEksemplar.has(e.kode_eksemplar)) masalah.push(`Kode eksemplar ganda: ${e.kode_eksemplar}`);
      kodeEksemplar.add(e.kode_eksemplar);
    }
  }
  return masalah;
}

// ---------------------------------------------------------------------------
// Sirkulasi (dokumen 09 §5). eks = urutan eksemplar (1 atau 2) dalam koleksi.
// ---------------------------------------------------------------------------
export const TRANSAKSI = [
  { no: 1, anggota: '9900000002', koleksi: 'KOL-UJI-001', eks: 1, jalur: 'MANDIRI', pinjam: -2 },
  { no: 2, anggota: '9900000002', koleksi: 'KOL-UJI-006', eks: 1, jalur: 'PUSTAKAWAN', pinjam: -1 },
  { no: 3, anggota: '9900000003', koleksi: 'KOL-UJI-014', eks: 1, jalur: 'MANDIRI', pinjam: -3 },
  { no: 4, anggota: '9900000003', koleksi: 'KOL-UJI-023', eks: 1, jalur: 'MANDIRI', pinjam: -3 },
  { no: 5, anggota: '9900000003', koleksi: 'KOL-UJI-037', eks: 1, jalur: 'PUSTAKAWAN', pinjam: -5 },
  { no: 6, anggota: '9900000004', koleksi: 'KOL-UJI-021', eks: 1, jalur: 'MANDIRI', pinjam: -10 },
  { no: 7, anggota: '9900000009', koleksi: 'KOL-UJI-021', eks: 2, jalur: 'PUSTAKAWAN', pinjam: -7 },
  { no: 8, anggota: '9900000004', koleksi: 'KOL-UJI-031', eks: 1, jalur: 'PUSTAKAWAN', pinjam: -35 },
  { no: 9, anggota: '9900000001', koleksi: 'KOL-UJI-002', eks: 1, jalur: 'MANDIRI', pinjam: -20, kembali: -14 },
  { no: 10, anggota: '9900000005', koleksi: 'KOL-UJI-010', eks: 1, jalur: 'MANDIRI', pinjam: -25, kembali: -13 },
  { no: 11, anggota: '9900000005', koleksi: 'KOL-UJI-015', eks: 1, jalur: 'PUSTAKAWAN', pinjam: -22, kembali: -12 },
  { no: 12, anggota: '9900000006', koleksi: 'KOL-UJI-024', eks: 1, jalur: 'MANDIRI', pinjam: -16, kembali: -7 },
  { no: 13, anggota: '9900000009', koleksi: 'KOL-UJI-030', eks: 1, jalur: 'MANDIRI', pinjam: -30, kembali: -16 },
  { no: 14, anggota: '9900000009', koleksi: 'KOL-UJI-040', eks: 1, jalur: 'PUSTAKAWAN', pinjam: -60, kembali: -55 },
];

export function nomorTransaksi(no) {
  return `${PENANDA.nomorTransaksi}${String(no).padStart(3, '0')}`;
}

/**
 * Melengkapi transaksi dengan tanggal dan status sesuai kondisi setelah penjadwal denda berjalan:
 * aktif tepat waktu -> DIPINJAM; aktif lewat jatuh tempo -> TERLAMBAT; sudah kembali -> SELESAI.
 */
export function bangunTransaksi(h) {
  return TRANSAKSI.map((t) => {
    const tanggalPinjam = geserHari(h, t.pinjam);
    const jatuhTempo = geserHari(h, t.pinjam + DURASI_PINJAM);
    const sudahKembali = t.kembali !== undefined;
    const tanggalKembali = sudahKembali ? geserHari(h, t.kembali) : null;
    const acuan = tanggalKembali ?? h;
    const hariTerlambat = hitungHariTerlambat(jatuhTempo, acuan);
    let statusPeminjaman = 'DIPINJAM';
    if (sudahKembali) statusPeminjaman = 'SELESAI';
    else if (hariTerlambat > 0) statusPeminjaman = 'TERLAMBAT';
    return {
      ...t,
      nomor: nomorTransaksi(t.no),
      tanggalPinjam,
      jatuhTempo,
      tanggalKembali,
      hariTerlambat,
      statusPeminjaman,
      statusDetail: sudahKembali ? 'KEMBALI' : 'DIPINJAM',
      statusEksemplar: sudahKembali ? 'TERSEDIA' : 'DIPINJAM',
    };
  });
}

// ---------------------------------------------------------------------------
// Denda dan pembayaran (dokumen 09 §6.1–§6.2)
// ---------------------------------------------------------------------------
// Nominal TIDAK ditulis tetap: hari terlambat bergantung pada jumlah hari Minggu sejak H,
// jadi nominal = hari terlambat (tanpa Minggu) x tarif, dihitung saat seed dijalankan.
export const DENDA = [
  { kode: 'D1', trx: 10, status: 'BELUM_LUNAS', lunas: false, dibuat: -13 },
  { kode: 'D2', trx: 11, status: 'BELUM_LUNAS', lunas: false, dibuat: -12 },
  { kode: 'D3', trx: 12, status: 'BELUM_LUNAS', lunas: false, dibuat: -7 },
  { kode: 'D4', trx: 13, status: 'LUNAS', lunas: true, dibuat: -16 },
  { kode: 'D5', trx: 6, status: 'BELUM_LUNAS', lunas: false, dibuat: -2 }, // denda berjalan
  { kode: 'D6', trx: 8, status: 'BELUM_LUNAS', lunas: false, dibuat: -27 }, // denda berjalan
];

/**
 * Koreksi denda (BR-08). Di modul denda, koreksi adalah PENYESUAIAN terhadap nominal hasil hitung:
 * nominal = hari x tarif + (nominal_baru - nominal_lama). Jadi nominal_lama = hasil hitung,
 * nominal_baru = hasil hitung dikurangi `kurangHari` x tarif, dan nominal denda = nominal_baru.
 */
export const KOREKSI = [{ denda: 'D2', kurangHari: 1, hari: -11 }];

export const ALASAN_KOREKSI = '1 hari keterlambatan bertepatan dengan libur fakultas';

/**
 * Riwayat tarif lama agar tarif Rp1.000 berlaku untuk seluruh rentang data uji.
 * Modul denda menentukan tarif per tanggal dari log_konfigurasi; seed bawaan mencatat
 * 500 -> 1000 pada hari seed dijalankan (baru berlaku besok), sehingga tanpa log ini
 * hari-hari sebelumnya dianggap bertarif 500 dan denda berubah saat penjadwal berjalan.
 */
export const LOG_TARIF_UJI = { oleh: 'UJI-ADM-01', hari: -120, nilaiLama: '500', nilaiBaru: '1000' };

/**
 * Log tarif (bukan milik akun uji) sesudah log H-120 yang MENGUBAH tarif menjadi selain 1.000.
 * Log seperti itu membuat tarif di rentang data uji berbeda dari Rp1.000, sehingga denda uji
 * berubah saat penjadwal berjalan. Log 500 -> 1000 dari seed bawaan tidak termasuk.
 */
export function logTarifBentrok(logs, h) {
  const batas = waktuWib(h, LOG_TARIF_UJI.hari, 9).getTime();
  return logs.filter(
    (l) =>
      l.waktu instanceof Date &&
      l.waktu.getTime() > batas &&
      String(l.nilai_baru ?? '').trim() !== LOG_TARIF_UJI.nilaiBaru,
  );
}

// Nominal pembayaran = nominal dendanya (dihitung saat seed dijalankan).
export const PEMBAYARAN = [
  {
    kode: 'B1',
    anggota: '9900000006',
    denda: 'D3',
    status: 'MENUNGGU VERIFIKASI',
    unggah: -1,
    berkas: 'bukti-uji-b1.webp',
  },
  {
    kode: 'B2',
    anggota: '9900000009',
    denda: 'D4',
    status: 'DITOLAK',
    unggah: -15,
    verifikasi: -15,
    alasan: 'Bukti transfer tidak terbaca',
    berkas: 'bukti-uji-b2.webp',
  },
  {
    kode: 'B3',
    anggota: '9900000009',
    denda: 'D4',
    status: 'TERVERIFIKASI',
    unggah: -14,
    verifikasi: -13,
    berkas: 'bukti-uji-b3.webp',
  },
];

/** Denda lengkap: hari terlambat (tanpa Minggu) dan nominal = hari x tarif. */
export function bangunDenda(transaksi, tarif = TARIF_DENDA) {
  return DENDA.map((d) => {
    const t = transaksi.find((x) => x.no === d.trx);
    if (!t || t.hariTerlambat <= 0) {
      throw new Error(`Denda ${d.kode} merujuk transaksi ${d.trx} yang tidak terlambat.`);
    }
    const hitungan = t.hariTerlambat * tarif;
    const koreksi = KOREKSI.find((k) => k.denda === d.kode);
    const nominal = koreksi ? hitungan - koreksi.kurangHari * tarif : hitungan;
    return {
      ...d,
      transaksi: t,
      hariTerlambat: t.hariTerlambat,
      tarif,
      hitungan,
      nominal,
      terbayar: d.lunas ? nominal : 0,
    };
  });
}

/**
 * Bukti pembayaran mengikuti format modul denda: berkas WebP di backend/app/public/denda,
 * kolom path_bukti = "denda/<nama>". Berkas contohnya disimpan di prisma/data-uji/bukti/.
 */
export const TIPE_BUKTI = 'image/webp';

export function pathBukti(berkas) {
  return `denda/${berkas}`;
}

/** Pembayaran lengkap dengan nominal = nominal dendanya. */
export function bangunPembayaran(denda) {
  return PEMBAYARAN.map((b) => ({ ...b, nominal: denda.find((d) => d.kode === b.denda).nominal }));
}

/** Koreksi lengkap: nominal lama = hasil hitung, nominal baru = nominal denda setelah koreksi. */
export function bangunKoreksi(denda) {
  return KOREKSI.map((k) => {
    const d = denda.find((x) => x.kode === k.denda);
    return { ...k, nominalLama: d.hitungan, nominalBaru: d.nominal, alasan: ALASAN_KOREKSI };
  });
}

// ---------------------------------------------------------------------------
// FAQ, chatbot, permintaan, usulan (dokumen 09 §6.3–§6.4)
// ---------------------------------------------------------------------------
export const FAQ_UJI = [
  {
    kunci: 'pinjam',
    pertanyaan: `${PENANDA.faq} Bagaimana cara meminjam buku secara mandiri?`,
    jawaban: 'Pilih buku di katalog, tekan Pinjam, lalu tunjukkan bukti peminjaman ke petugas saat mengambil buku.',
    kata_kunci: 'pinjam mandiri, cara pinjam, peminjaman',
    status_aktif: true,
  },
  {
    kunci: 'denda',
    pertanyaan: `${PENANDA.faq} Bagaimana cara mengunggah bukti pembayaran denda?`,
    jawaban: 'Buka menu Informasi Peminjaman, pilih denda, lalu unggah foto bukti transfer atau QRIS.',
    kata_kunci: 'bukti bayar, unggah bukti, denda',
    status_aktif: true,
  },
  {
    kunci: 'jam',
    pertanyaan: `${PENANDA.faq} Jam berapa layanan perpustakaan buka?`,
    jawaban: 'Senin sampai Jumat pukul 08.00 sampai 16.00 WIB.',
    kata_kunci: 'jam buka, jam layanan, buka',
    status_aktif: true,
  },
  {
    kunci: 'lama',
    pertanyaan: `${PENANDA.faq} Apakah peminjaman bisa lewat formulir kertas?`,
    jawaban: 'Topik lama, tidak berlaku lagi.',
    kata_kunci: 'formulir kertas',
    status_aktif: false,
  },
];

/** 13 pesan: 6 terjawab FAQ dan 7 fallback (masing-masing menjadi permintaan P1–P7). */
export const PESAN = [
  { kode: 'M1', anggota: '9900000001', faq: 'pinjam', hari: -20, pertanyaan: 'Cara pinjam buku sendiri gimana?' },
  { kode: 'M2', anggota: '9900000009', faq: 'denda', hari: -18, pertanyaan: 'Cara unggah bukti bayar denda?' },
  { kode: 'M3', anggota: '9900000001', faq: 'jam', hari: -15, pertanyaan: 'Perpustakaan buka jam berapa?' },
  { kode: 'M4', anggota: '9900000009', faq: 'pinjam', hari: -12, pertanyaan: 'Bagaimana prosedur peminjaman mandiri?' },
  { kode: 'M5', anggota: '9900000001', faq: 'denda', hari: -6, pertanyaan: 'Bukti bayar denda diunggah di mana?' },
  { kode: 'M6', anggota: '9900000009', faq: 'jam', hari: -2, pertanyaan: 'Jam layanan hari Jumat?' },
  { kode: 'P1', anggota: '9900000001', hari: -19, pertanyaan: 'Bisakah perpustakaan menambah buku Clean Architecture?' },
  { kode: 'P2', anggota: '9900000009', hari: -17, pertanyaan: 'Apakah ada ruang diskusi yang bisa dipesan?' },
  { kode: 'P3', anggota: '9900000001', hari: -14, pertanyaan: 'Bisakah saya memperpanjang pinjaman satu minggu lagi?' },
  { kode: 'P4', anggota: '9900000009', hari: -11, pertanyaan: 'Apakah perpustakaan menyediakan akses jurnal IEEE?' },
  { kode: 'P5', anggota: '9900000009', hari: -9, pertanyaan: 'Mohon pengadaan buku Deep Learning karya Goodfellow.' },
  { kode: 'P6', anggota: '9900000001', hari: -5, pertanyaan: 'Apakah kartu anggota bisa dicetak ulang?' },
  { kode: 'P7', anggota: '9900000009', hari: -1, pertanyaan: 'Bisakah pinjaman saya diperpanjang tanpa batas?' },
];

export const JAWABAN_FALLBACK =
  'Maaf, saya belum bisa menjawab pertanyaan ini. Kamu bisa mengajukannya ke Pustakawan.';

/** Status permintaan (status null = dianggap Baru oleh modul Clara). */
export const PERMINTAAN = [
  { pesan: 'P1', status: 'Baru' },
  { pesan: 'P2', status: null },
  { pesan: 'P3', status: 'Diproses', tanggapan: 'Sedang kami cek ketersediaan perpanjangan.' },
  { pesan: 'P4', status: 'Selesai', tanggapan: 'Akses IEEE tersedia lewat jaringan kampus.' },
  { pesan: 'P5', status: 'Selesai', tanggapan: 'Buku sudah diadakan dan tersedia di rak.' },
  { pesan: 'P6', status: 'Selesai', tanggapan: 'Kartu dapat dicetak ulang di meja layanan.' },
  { pesan: 'P7', status: 'Ditolak', tanggapan: 'Perpanjangan tanpa batas tidak sesuai aturan peminjaman.' },
];

export const JENIS_PERMINTAAN = 'Pertanyaan';

export const USULAN = [
  {
    permintaan: 'P1',
    judul: 'Clean Architecture',
    pengarang: 'Robert C. Martin',
    status: 'RENCANA_PENGADAAN',
    tahun: 2027,
  },
  {
    permintaan: 'P5',
    judul: 'Deep Learning',
    pengarang: 'Ian Goodfellow',
    status: 'SUDAH_DIADAKAN',
    tahun: 2026,
  },
];

// ---------------------------------------------------------------------------
// Konfigurasi acuan (dikembalikan setiap seed, tanpa menulis log)
// ---------------------------------------------------------------------------
export const KONFIGURASI_ACUAN = {
  maks_pinjam_eksemplar: '3',
  durasi_pinjam_hari: '7',
  tarif_denda_per_hari: '1000',
  chatbot_aktif: 'true',
};

/**
 * Ringkasan pengembalian konfigurasi. `sebelum` = { kunci: nilai lama } untuk parameter yang ada di
 * database. Parameter yang berubah ditampilkan dengan nilai lamanya agar bisa dikembalikan manual.
 */
export function ringkasPerubahanKonfigurasi(sebelum) {
  return Object.entries(KONFIGURASI_ACUAN).map(([kunci, baru]) => {
    if (!Object.hasOwn(sebelum, kunci)) return `${kunci}=(tidak ada di database)`;
    const lama = sebelum[kunci];
    return lama === baru ? `${kunci}=${baru}` : `${kunci}: ${lama ?? '(kosong)'} -> ${baru}`;
  });
}

// ---------------------------------------------------------------------------
// Kontribusi data uji ke indikator dashboard (dokumen 09 §7, kolom "Dari seed uji")
// ---------------------------------------------------------------------------
export function ringkasanHarapanUji(koleksi, h) {
  const transaksi = bangunTransaksi(h);
  const denda = bangunDenda(transaksi);
  const aktif = transaksi.filter((t) => t.tanggalKembali === null);
  const belumLunas = denda.filter((d) => d.status !== 'LUNAS');
  const permintaan = { Baru: 0, Diproses: 0, Selesai: 0, Ditolak: 0 };
  for (const p of PERMINTAAN) permintaan[p.status ?? 'Baru'] += 1;
  return {
    koleksiAktif: koleksi.filter((k) => k.status_aktif !== false).length,
    eksemplar: koleksi.reduce((n, k) => n + k.eksemplar.length, 0),
    sedangDipinjam: aktif.length,
    terlambat: aktif.filter((t) => t.jatuhTempo.getTime() < h.getTime()).length,
    dendaBelumLunas: belumLunas.length,
    nominalBelumLunas: belumLunas.reduce((n, d) => n + d.nominal, 0),
    permintaan,
  };
}
