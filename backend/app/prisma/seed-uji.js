/**
 * Seed data dan akun uji (#183) untuk black-box testing (#184) dan UAT.
 *
 * Urutan dari kondisi bersih (lihat prisma/data-uji/README.md):
 *   0. npm run db:reset -w @siapt/backend-app          (opsional: MENGOSONGKAN database, hanya di laptop)
 *   1. npm run seed -w @siapt/backend-app              (seed bawaan, tidak menghapus data)
 *   2. npm run seed:auth-chatbot -w @siapt/backend-app (role Pengelola, parameter chatbot, FAQ)
 *   3. npm run seed:uji -w @siapt/backend-app          (script ini)
 *
 * Script ini idempoten: hanya menghapus lalu membuat ulang data berpenanda uji
 * (pengenal UJI-/99000000, kode KOL-UJI-, transaksi TRX-UJI-, FAQ [UJI]).
 * Semua perubahan database berjalan dalam SATU transaksi: gagal di tengah = tidak ada yang berubah.
 * Kata sandi semua akun uji dibaca dari SEED_UJI_PASSWORD di backend/app/.env.
 * Hanya untuk database lokal (lihat periksaTarget); server hanya dengan --izinkan-server.
 */
import '../src/config/database.js';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import * as R from './data-uji/rencana.js';

const OPSI_TRANSAKSI = { maxWait: 10_000, timeout: 300_000 };
const PESAN_RESET =
  'Kosongkan database dulu dengan npm run db:reset (hanya di laptop), lalu jalankan ' +
  'npm run seed, npm run seed:auth-chatbot, dan npm run seed:uji.';
const BCRYPT_COST = 10;

const prisma = new PrismaClient();

function berhenti(pesan) {
  console.error(`\n[seed-uji] ${pesan}\n`);
  process.exit(1);
}

function periksaLingkungan() {
  const masalah = R.periksaTarget({
    nodeEnv: process.env.NODE_ENV,
    databaseUrl: process.env.DATABASE_URL,
    izinkanServer: process.argv.includes('--izinkan-server'),
  });
  if (masalah) {
    berhenti(
      `${masalah} Seed uji membuat akun Admin dengan kata sandi bersama, jadi hanya dijalankan ke ` +
        'database lokal. Untuk server, pakai flag --izinkan-server (dengan persetujuan pengelola server).',
    );
  }
  const kataSandi = String(process.env.SEED_UJI_PASSWORD ?? '');
  if (kataSandi.length < R.PANJANG_MIN_KATA_SANDI) {
    berhenti(
      `SEED_UJI_PASSWORD di backend/app/.env kosong atau kurang dari ${R.PANJANG_MIN_KATA_SANDI} karakter.`,
    );
  }
  return kataSandi;
}

function bacaKoleksi() {
  const url = new URL('./data-uji/koleksi-uji.json', import.meta.url);
  const daftar = JSON.parse(readFileSync(url, 'utf8'));
  const masalah = R.periksaKoleksi(daftar);
  if (masalah.length) berhenti(`koleksi-uji.json tidak valid:\n- ${masalah.join('\n- ')}`);
  return daftar;
}

const filterAkunUji = {
  OR: [{ pengenal: { startsWith: R.PENANDA.pengenalStaf } }, { pengenal: { startsWith: R.PENANDA.pengenalAnggota } }],
};

// ---------------------------------------------------------------------------
// 1. Bersihkan data uji lama
// ---------------------------------------------------------------------------
async function bersihkan(tx, h) {
  const idAkun = (await tx.pengguna.findMany({ where: filterAkunUji, select: { id_pengguna: true } })).map(
    (a) => a.id_pengguna,
  );
  const idKoleksi = (
    await tx.koleksi.findMany({
      where: { kode_koleksi: { startsWith: R.PENANDA.kodeKoleksi } },
      select: { id_koleksi: true },
    })
  ).map((k) => k.id_koleksi);
  const idEksemplar = (
    await tx.eksemplar.findMany({ where: { id_koleksi: { in: idKoleksi } }, select: { id_eksemplar: true } })
  ).map((e) => e.id_eksemplar);

  // Peminjaman milik uji: nomor TRX-UJI- atau dipinjam oleh Anggota uji (termasuk hasil pengujian)
  const peminjamanUji = { OR: [{ nomor_transaksi: { startsWith: R.PENANDA.nomorTransaksi } }, { id_anggota: { in: idAkun } }] };
  const bukanMilikUji = { NOT: peminjamanUji };
  const pesanUji = { id_anggota: { in: idAkun } };

  // Keterkaitan dua arah antara data uji dan data non-uji. Bila ada, pembersihan akan menghapus
  // atau memutus data non-uji lewat relasi (cascade/set null), jadi script berhenti tanpa mengubah apa pun.
  const cek = [
    // Data bawaan yang disentuh akun/koleksi uji
    ['detail bawaan memakai eksemplar uji', tx.detailPeminjaman.count({ where: { id_eksemplar: { in: idEksemplar }, peminjaman: bukanMilikUji } })],
    ['transaksi bawaan dicatat staf uji', tx.peminjaman.count({ where: { ...bukanMilikUji, id_pustakawan_peminjaman: { in: idAkun } } })],
    ['pengembalian bawaan diproses staf uji', tx.detailPeminjaman.count({ where: { peminjaman: bukanMilikUji, id_pustakawan_pengembalian: { in: idAkun } } })],
    ['denda bawaan dikoreksi staf uji', tx.koreksiDenda.count({ where: { id_pustakawan: { in: idAkun }, denda: { detail_peminjaman: { peminjaman: bukanMilikUji } } } })],
    ['pembayaran bawaan diverifikasi staf uji', tx.pembayaranDenda.count({ where: { id_anggota: { notIn: idAkun }, id_pemverifikasi: { in: idAkun } } })],
    ['permintaan bawaan ditanggapi staf uji', tx.tanggapanPermintaan.count({ where: { id_pustakawan: { in: idAkun }, permintaan_layanan: { pesan_chatbot: { id_anggota: { notIn: idAkun } } } } })],
    // Data uji yang disentuh staf/data non-uji (akan ikut terhapus atau terputus)
    ['transaksi uji dicatat staf non-uji', tx.peminjaman.count({ where: { ...peminjamanUji, id_pustakawan_peminjaman: { notIn: idAkun, not: null } } })],
    ['pengembalian uji diproses staf non-uji', tx.detailPeminjaman.count({ where: { peminjaman: peminjamanUji, id_pustakawan_pengembalian: { notIn: idAkun, not: null } } })],
    ['denda uji dikoreksi staf non-uji', tx.koreksiDenda.count({ where: { id_pustakawan: { notIn: idAkun }, denda: { detail_peminjaman: { peminjaman: peminjamanUji } } } })],
    ['pembayaran uji diverifikasi staf non-uji', tx.pembayaranDenda.count({ where: { id_anggota: { in: idAkun }, id_pemverifikasi: { notIn: idAkun, not: null } } })],
    ['permintaan uji ditanggapi staf non-uji', tx.tanggapanPermintaan.count({ where: { id_pustakawan: { notIn: idAkun }, permintaan_layanan: { pesan_chatbot: pesanUji } } })],
    ['pesan non-uji memakai FAQ uji', tx.pesanChatbot.count({ where: { id_anggota: { notIn: idAkun }, faq: { pertanyaan: { startsWith: R.PENANDA.faq } } } })],
    ['usulan non-uji menunjuk koleksi uji', tx.usulanKoleksi.count({ where: { id_koleksi: { in: idKoleksi }, permintaan_layanan: { pesan_chatbot: { id_anggota: { notIn: idAkun } } } } })],
  ];
  const jumlah = await Promise.all(cek.map(([, n]) => n));
  const terkait = cek.map(([nama], i) => (jumlah[i] > 0 ? `${nama} (${jumlah[i]})` : null)).filter(Boolean);
  if (terkait.length) {
    throw new Error(`Data uji sudah terkait dengan data non-uji: ${terkait.join('; ')}. ${PESAN_RESET}`);
  }

  // Riwayat tarif lain di rentang data uji yang mengubah tarif selain 1.000 (lihat logTarifBentrok)
  const logTarif = await tx.logKonfigurasi.findMany({
    where: { id_pengubah: { notIn: idAkun }, konfigurasi: { kunci_parameter: 'tarif_denda_per_hari' } },
    select: { waktu: true, nilai_baru: true },
  });
  const bentrok = R.logTarifBentrok(logTarif, h);
  if (bentrok.length) {
    throw new Error(
      `Ada ${bentrok.length} riwayat perubahan tarif denda (selain ke 1.000) sesudah ` +
        `${R.LOG_TARIF_UJI.hari} hari lalu, sehingga tarif data uji tidak konsisten. ${PESAN_RESET}`,
    );
  }

  // Eksemplar bawaan yang sempat dipinjam Anggota uji selama pengujian dikembalikan ke TERSEDIA
  const eksemplarBawaanDipinjam = (
    await tx.detailPeminjaman.findMany({
      where: { peminjaman: peminjamanUji, tanggal_kembali: null, id_eksemplar: { notIn: idEksemplar } },
      select: { id_eksemplar: true },
    })
  ).map((d) => d.id_eksemplar);

  await tx.pembayaranDenda.deleteMany({ where: { id_anggota: { in: idAkun } } });
  await tx.peminjaman.deleteMany({ where: peminjamanUji });
  for (const id of new Set(eksemplarBawaanDipinjam)) {
    const masihDipinjam = await tx.detailPeminjaman.count({ where: { id_eksemplar: id, tanggal_kembali: null } });
    if (masihDipinjam === 0) await tx.eksemplar.update({ where: { id_eksemplar: id }, data: { status: 'TERSEDIA' } });
  }
  await tx.eksemplar.deleteMany({ where: { id_eksemplar: { in: idEksemplar } } });
  await tx.koleksi.deleteMany({ where: { id_koleksi: { in: idKoleksi } } });
  await tx.pesanChatbot.deleteMany({ where: { id_anggota: { in: idAkun } } });
  await tx.tanggapanPermintaan.deleteMany({ where: { id_pustakawan: { in: idAkun } } });
  await tx.logKonfigurasi.deleteMany({ where: { id_pengubah: { in: idAkun } } });
  await tx.faq.deleteMany({ where: { pertanyaan: { startsWith: R.PENANDA.faq } } });
  await tx.pengguna.deleteMany({ where: { id_pengguna: { in: idAkun } } });
  return { akun: idAkun.length, koleksi: idKoleksi.length };
}

// ---------------------------------------------------------------------------
// 2. Akun
// ---------------------------------------------------------------------------
async function buatAkun(tx, h, hash) {
  const role = {};
  for (const nama of Object.values(R.ROLE)) {
    role[nama] = await tx.role.upsert({ where: { nama_role: nama }, update: {}, create: { nama_role: nama } });
  }
  const akun = {};
  for (const a of R.AKUN) {
    akun[a.pengenal] = await tx.pengguna.create({
      data: {
        id_role: role[a.role].id_role,
        pengenal: a.pengenal,
        nama: a.nama,
        kata_sandi_hash: hash,
        status_aktif: !a.nonaktif,
        alasan_nonaktif: a.nonaktif ?? null,
        dibuat_pada: R.waktuWib(h, R.AKUN_DIBUAT_HARI, 8),
      },
    });
  }
  return akun;
}

// ---------------------------------------------------------------------------
// 3. Koleksi, pengarang, eksemplar
// ---------------------------------------------------------------------------
async function buatKoleksi(tx, h, daftar) {
  const kategori = {};
  const pengarang = {};
  const eksemplar = {};
  for (const k of daftar) {
    const nama = R.namaKategori(k.kategori);
    kategori[nama] ??=
      (await tx.kategori.findUnique({ where: { nama_kategori: nama } })) ??
      (await tx.kategori.create({ data: { nama_kategori: nama, status_aktif: true } }));

    const koleksi = await tx.koleksi.create({
      data: {
        kode_koleksi: k.kode_koleksi,
        id_kategori: kategori[nama].id_kategori,
        judul: k.judul,
        isbn: k.isbn ?? null,
        penerbit: k.penerbit ?? null,
        tahun_terbit: k.tahun_terbit ?? null,
        edisi: k.edisi ?? null,
        nomor_panggil: k.nomor_panggil ?? null,
        bahasa: k.bahasa ?? null,
        deskripsi: null,
        sampul: null,
        status_aktif: k.status_aktif !== false,
      },
    });

    for (const [i, namaPengarang] of (k.pengarang ?? []).entries()) {
      pengarang[namaPengarang] ??=
        (await tx.pengarang.findFirst({ where: { nama_pengarang: namaPengarang } })) ??
        (await tx.pengarang.create({ data: { nama_pengarang: namaPengarang } }));
      await tx.koleksiPengarang.create({
        data: { id_koleksi: koleksi.id_koleksi, id_pengarang: pengarang[namaPengarang].id_pengarang, urutan: i + 1 },
      });
    }

    eksemplar[k.kode_koleksi] = [];
    for (const e of k.eksemplar) {
      eksemplar[k.kode_koleksi].push(
        await tx.eksemplar.create({
          data: {
            id_koleksi: koleksi.id_koleksi,
            kode_eksemplar: e.kode_eksemplar,
            lokasi_rak: e.lokasi_rak ?? null,
            status: 'TERSEDIA',
            dibuat_pada: R.waktuWib(h, R.AKUN_DIBUAT_HARI, 9),
          },
        }),
      );
    }
  }
  return eksemplar;
}

// ---------------------------------------------------------------------------
// 4. Sirkulasi, denda, koreksi, pembayaran
// ---------------------------------------------------------------------------
async function buatSirkulasi(tx, h, akun, eksemplar) {
  const pustakawan = akun[R.PUSTAKAWAN_PENCATAT];
  const transaksi = R.bangunTransaksi(h);
  const detailPerTrx = {};

  for (const t of transaksi) {
    const eks = eksemplar[t.koleksi]?.[t.eks - 1];
    if (!eks) throw new Error(`Eksemplar ke-${t.eks} ${t.koleksi} tidak ditemukan.`);
    const peminjaman = await tx.peminjaman.create({
      data: {
        nomor_transaksi: t.nomor,
        id_anggota: akun[t.anggota].id_pengguna,
        id_pustakawan_peminjaman: t.jalur === 'PUSTAKAWAN' ? pustakawan.id_pengguna : null,
        jalur: t.jalur,
        tanggal_pinjam: t.tanggalPinjam,
        tanggal_jatuh_tempo: t.jatuhTempo,
        status: t.statusPeminjaman,
        kunci_idempotensi: `IDEMP-${t.nomor}`,
      },
    });
    detailPerTrx[t.no] = await tx.detailPeminjaman.create({
      data: {
        id_peminjaman: peminjaman.id_peminjaman,
        id_eksemplar: eks.id_eksemplar,
        id_pustakawan_pengembalian: t.tanggalKembali ? pustakawan.id_pengguna : null,
        tanggal_kembali: t.tanggalKembali,
        status: t.statusDetail,
      },
    });
    if (t.statusEksemplar !== 'TERSEDIA') {
      await tx.eksemplar.update({ where: { id_eksemplar: eks.id_eksemplar }, data: { status: t.statusEksemplar } });
    }
  }

  const daftarDenda = R.bangunDenda(transaksi);
  const denda = {};
  for (const d of daftarDenda) {
    denda[d.kode] = await tx.denda.create({
      data: {
        id_detail: detailPerTrx[d.trx].id_detail,
        hari_terlambat: d.hariTerlambat,
        tarif_per_hari: d.tarif,
        nominal: d.nominal,
        total_terbayar: d.terbayar,
        status: d.status,
        dibuat_pada: R.waktuWib(h, d.dibuat, 9),
      },
    });
  }

  for (const k of R.bangunKoreksi(daftarDenda)) {
    await tx.koreksiDenda.create({
      data: {
        id_denda: denda[k.denda].id_denda,
        id_pustakawan: pustakawan.id_pengguna,
        nominal_lama: k.nominalLama,
        nominal_baru: k.nominalBaru,
        alasan: k.alasan,
        waktu: R.waktuWib(h, k.hari, 11),
      },
    });
  }

  for (const b of R.bangunPembayaran(daftarDenda)) {
    const bayar = await tx.pembayaranDenda.create({
      data: {
        id_anggota: akun[b.anggota].id_pengguna,
        id_pemverifikasi: b.verifikasi !== undefined ? pustakawan.id_pengguna : null,
        nominal_bayar: b.nominal,
        path_bukti: R.pathBukti(b.berkas),
        tipe_berkas: R.TIPE_BUKTI,
        status: b.status,
        alasan_penolakan: b.alasan ?? null,
        waktu_unggah: R.waktuWib(h, b.unggah, 13),
        waktu_verifikasi: b.verifikasi !== undefined ? R.waktuWib(h, b.verifikasi, 14) : null,
      },
    });
    await tx.rincianPembayaran.create({
      data: { id_pembayaran: bayar.id_pembayaran, id_denda: denda[b.denda].id_denda, nominal_dialokasikan: b.nominal },
    });
  }
  return { transaksi: transaksi.length, denda: Object.keys(denda).length, pembayaran: R.PEMBAYARAN.length };
}

// ---------------------------------------------------------------------------
// 5. FAQ, pesan chatbot, permintaan, tanggapan, usulan
// ---------------------------------------------------------------------------
async function buatLayanan(tx, h, akun) {
  const pustakawan = akun[R.PUSTAKAWAN_PENCATAT];
  const faq = {};
  for (const f of R.FAQ_UJI) {
    const { kunci, ...data } = f;
    faq[kunci] = await tx.faq.create({ data });
  }

  const pesan = {};
  for (const [i, m] of R.PESAN.entries()) {
    const viaFaq = m.faq ? faq[m.faq] : null;
    pesan[m.kode] = await tx.pesanChatbot.create({
      data: {
        id_anggota: akun[m.anggota].id_pengguna,
        id_faq: viaFaq?.id_faq ?? null,
        pertanyaan: m.pertanyaan,
        jawaban: viaFaq ? viaFaq.jawaban : R.JAWABAN_FALLBACK,
        is_fallback: !viaFaq,
        waktu: R.waktuWib(h, m.hari, 9, i),
      },
    });
  }

  const permintaan = {};
  for (const p of R.PERMINTAAN) {
    const m = R.PESAN.find((x) => x.kode === p.pesan);
    const dibuat = R.waktuWib(h, m.hari, 9, 30);
    const diperbarui = p.tanggapan ? R.waktuWib(h, m.hari + 1, 10) : dibuat;
    permintaan[p.pesan] = await tx.permintaanLayanan.create({
      data: {
        id_pesan: pesan[p.pesan].id_pesan,
        jenis_permintaan: R.JENIS_PERMINTAAN,
        isi_permintaan: m.pertanyaan,
        status: p.status,
        dibuat_pada: dibuat,
        diperbarui_pada: diperbarui,
      },
    });
    if (p.tanggapan) {
      await tx.tanggapanPermintaan.create({
        data: {
          id_permintaan: permintaan[p.pesan].id_permintaan,
          id_pustakawan: pustakawan.id_pengguna,
          catatan: p.tanggapan,
          status_hasil: p.status,
          waktu: diperbarui,
        },
      });
    }
  }

  for (const u of R.USULAN) {
    await tx.usulanKoleksi.create({
      data: {
        id_permintaan: permintaan[u.permintaan].id_permintaan,
        judul_usulan: u.judul,
        pengarang_usulan: u.pengarang,
        status_pengadaan: u.status,
        tahun_rencana: u.tahun,
        diperbarui_pada: permintaan[u.permintaan].diperbarui_pada,
      },
    });
  }
  return { faq: R.FAQ_UJI.length, pesan: R.PESAN.length, permintaan: R.PERMINTAAN.length };
}

// ---------------------------------------------------------------------------
// 6. Konfigurasi acuan dan ringkasan dari database
// ---------------------------------------------------------------------------
async function kembalikanKonfigurasi(tx, h, akun) {
  // Riwayat tarif lama (lihat LOG_TARIF_UJI) agar tarif 1.000 berlaku untuk seluruh data uji
  const tarif = await tx.konfigurasiSistem.findUnique({ where: { kunci_parameter: 'tarif_denda_per_hari' } });
  if (tarif) {
    await tx.logKonfigurasi.create({
      data: {
        id_konfigurasi: tarif.id_konfigurasi,
        id_pengubah: akun[R.LOG_TARIF_UJI.oleh].id_pengguna,
        nilai_lama: R.LOG_TARIF_UJI.nilaiLama,
        nilai_baru: R.LOG_TARIF_UJI.nilaiBaru,
        waktu: R.waktuWib(h, R.LOG_TARIF_UJI.hari, 9),
      },
    });
  }
  // Nilai lama dicatat sebelum ditimpa, agar bisa dikembalikan manual bila perlu
  const sebelum = Object.fromEntries(
    (
      await tx.konfigurasiSistem.findMany({
        where: { kunci_parameter: { in: Object.keys(R.KONFIGURASI_ACUAN) } },
        select: { kunci_parameter: true, nilai: true },
      })
    ).map((k) => [k.kunci_parameter, k.nilai]),
  );
  for (const [kunci, nilai] of Object.entries(R.KONFIGURASI_ACUAN)) {
    await tx.konfigurasiSistem.updateMany({ where: { kunci_parameter: kunci }, data: { nilai } });
  }
  return R.ringkasPerubahanKonfigurasi(sebelum);
}

/** Menyalin berkas bukti contoh ke folder yang dibaca modul denda (backend/app/public/denda). */
function salinBukti() {
  const tujuan = fileURLToPath(new URL('../public/denda/', import.meta.url));
  mkdirSync(tujuan, { recursive: true });
  for (const b of R.PEMBAYARAN) {
    copyFileSync(fileURLToPath(new URL(`./data-uji/bukti/${b.berkas}`, import.meta.url)), `${tujuan}${b.berkas}`);
  }
  return R.PEMBAYARAN.length;
}

async function ringkasanDatabase(h) {
  const aktif = { tanggal_kembali: null, OR: [{ status: null }, { status: { not: 'KEMBALI' } }] };
  const belumLunas = { OR: [{ status: null }, { status: { notIn: ['LUNAS', 'Lunas'] } }] };
  const [koleksiAktif, eksemplar, sedangDipinjam, terlambat, denda, permintaan] = await Promise.all([
    prisma.koleksi.count({ where: { status_aktif: true } }),
    prisma.eksemplar.count(),
    prisma.detailPeminjaman.count({ where: aktif }),
    prisma.detailPeminjaman.count({ where: { ...aktif, peminjaman: { tanggal_jatuh_tempo: { lt: h } } } }),
    prisma.denda.aggregate({ where: belumLunas, _count: { _all: true }, _sum: { nominal: true } }),
    prisma.permintaanLayanan.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  return {
    koleksiAktif,
    eksemplar,
    sedangDipinjam,
    terlambat,
    dendaBelumLunas: denda._count._all,
    nominalBelumLunas: Number(denda._sum.nominal ?? 0),
    permintaan: Object.fromEntries(permintaan.map((p) => [p.status ?? 'null (Baru)', p._count._all])),
  };
}

// ---------------------------------------------------------------------------
async function main() {
  const kataSandi = periksaLingkungan();
  const koleksi = bacaKoleksi();
  const h = R.tanggalH();
  const hash = await bcrypt.hash(kataSandi, BCRYPT_COST);

  console.log(`[seed-uji] H = ${h.toISOString().slice(0, 10)} (WIB)`);
  // Berkas disalin SEBELUM database diubah: bila penyalinan gagal, tidak ada data yang tersimpan
  console.log(`[seed-uji] Berkas bukti pembayaran disalin ke public/denda: ${salinBukti()}`);
  // Satu transaksi untuk semua perubahan database: gagal di tengah = database kembali seperti semula
  const hasil = await prisma.$transaction(async (tx) => {
    const lama = await bersihkan(tx, h);
    const akun = await buatAkun(tx, h, hash);
    const eksemplar = await buatKoleksi(tx, h, koleksi);
    const sirkulasi = await buatSirkulasi(tx, h, akun, eksemplar);
    const layanan = await buatLayanan(tx, h, akun);
    const konfigurasi = await kembalikanKonfigurasi(tx, h, akun);
    return { lama, akun, eksemplar, sirkulasi, layanan, konfigurasi };
  }, OPSI_TRANSAKSI);
  const { lama, akun, eksemplar, sirkulasi, layanan, konfigurasi } = hasil;
  console.log(`[seed-uji] Data uji lama dibersihkan: ${lama.akun} akun, ${lama.koleksi} koleksi.`);
  console.log(`[seed-uji] Akun uji: ${Object.keys(akun).length}`);
  console.log(`[seed-uji] Koleksi uji: ${koleksi.length}, eksemplar: ${Object.values(eksemplar).flat().length}`);
  console.log(
    `[seed-uji] Transaksi: ${sirkulasi.transaksi}, denda: ${sirkulasi.denda}, pembayaran: ${sirkulasi.pembayaran}`,
  );
  console.log(`[seed-uji] FAQ uji: ${layanan.faq}, pesan: ${layanan.pesan}, permintaan: ${layanan.permintaan}`);
  console.log(`[seed-uji] Konfigurasi dikembalikan ke acuan: ${konfigurasi.join(', ')}`);

  console.log('\n[seed-uji] Kontribusi data uji (dokumen 09 §7, kolom "Dari seed uji"):');
  console.table(R.ringkasanHarapanUji(koleksi, h));
  console.log('[seed-uji] Total di database sekarang (bandingkan dengan dokumen 09 §7, kolom "Total"):');
  console.table(await ringkasanDatabase(h));
  console.log('[seed-uji] Selesai. Semua akun uji memakai kata sandi dari SEED_UJI_PASSWORD.');
}

main()
  .catch((err) => {
    console.error('\n[seed-uji] Gagal:', err.message ?? err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
