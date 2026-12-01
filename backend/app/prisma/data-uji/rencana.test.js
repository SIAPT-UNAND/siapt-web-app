import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import * as R from './rencana.js';

const koleksi = JSON.parse(readFileSync(new URL('./koleksi-uji.json', import.meta.url), 'utf8'));
// 1 Des 2026 WIB (Selasa). Hari terlambat tidak menghitung hari Minggu.
const H = R.tanggalH(new Date('2026-12-01T05:00:00Z'));
const tgl = (d) => d.toISOString().slice(0, 10);

describe('tanggal relatif (WIB)', () => {
  it('H mengikuti tanggal WIB, bukan UTC', () => {
    expect(tgl(R.tanggalH(new Date('2026-11-30T16:59:59Z')))).toBe('2026-11-30'); // 23:59 WIB
    expect(tgl(R.tanggalH(new Date('2026-11-30T17:00:00Z')))).toBe('2026-12-01'); // 00:00 WIB
    expect(R.tanggalH(new Date('2026-12-01T12:00:00Z')).toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('hitungHariTerlambat tidak menghitung hari Minggu (aturan modul denda)', () => {
    const t = (s) => new Date(`${s}T00:00:00Z`);
    expect(R.hitungHariTerlambat(t('2026-11-23'), t('2026-12-01'))).toBe(7); // 8 hari, 1 Minggu
    expect(R.hitungHariTerlambat(t('2026-11-28'), t('2026-11-29'))).toBe(0); // hanya Minggu
    expect(R.hitungHariTerlambat(t('2026-11-30'), t('2026-11-30'))).toBe(0);
    expect(R.hitungHariTerlambat(t('2026-11-30'), t('2026-11-29'))).toBe(0);
  });

  it('geserHari, selisihHari, dan waktuWib', () => {
    expect(tgl(R.geserHari(H, -35))).toBe('2026-10-27');
    expect(tgl(R.geserHari(H, 6))).toBe('2026-12-07');
    expect(R.selisihHari(R.geserHari(H, -18), R.geserHari(H, -13))).toBe(5);
    expect(R.waktuWib(H, -1, 13, 30).toISOString()).toBe('2026-11-30T06:30:00.000Z');
    expect(R.waktuWib(H, 0).toISOString()).toBe('2026-12-01T03:00:00.000Z');
  });
});

describe('akun uji', () => {
  it('14 akun berpenanda uji (5 staf, 9 Anggota), pengenal unik, 4 peran, satu nonaktif beralasan', () => {
    const pengenal = R.AKUN.map((a) => a.pengenal);
    expect(pengenal).toHaveLength(14);
    expect(R.AKUN.filter((a) => a.role === R.ROLE.ANGGOTA)).toHaveLength(9);
    expect(new Set(pengenal).size).toBe(pengenal.length);
    for (const p of pengenal) {
      expect(p.startsWith(R.PENANDA.pengenalStaf) || p.startsWith(R.PENANDA.pengenalAnggota)).toBe(true);
    }
    expect(new Set(R.AKUN.map((a) => a.role))).toEqual(new Set(Object.values(R.ROLE)));
    const nonaktif = R.AKUN.filter((a) => a.nonaktif);
    expect(nonaktif).toEqual([expect.objectContaining({ pengenal: '9900000007', nonaktif: 'Masa keanggotaan berakhir' })]);
    expect(R.AKUN.find((a) => a.pengenal === R.PUSTAKAWAN_PENCATAT).role).toBe(R.ROLE.PUSTAKAWAN);
  });

  it('akun dibuat sebelum transaksi paling awal', () => {
    const palingAwal = Math.min(...R.TRANSAKSI.map((t) => t.pinjam));
    expect(R.AKUN_DIBUAT_HARI).toBeLessThan(palingAwal);
  });
});

describe('koleksi-uji.json', () => {
  it('40 judul, 80 eksemplar unik, 2 nonaktif, tanpa masalah', () => {
    expect(R.periksaKoleksi(koleksi)).toEqual([]);
    expect(koleksi).toHaveLength(40);
    expect(koleksi.flatMap((k) => k.eksemplar)).toHaveLength(80);
    expect(koleksi.filter((k) => k.status_aktif === false).map((k) => k.kode_koleksi)).toEqual([
      'KOL-UJI-035',
      'KOL-UJI-039',
    ]);
  });

  it('kategori dipetakan ke nama kategori seed bawaan', () => {
    const bawaan = [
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
    for (const k of koleksi) expect(bawaan).toContain(R.namaKategori(k.kategori));
    expect(R.namaKategori('Agama')).toBe('Agama');
  });

  it('periksaKoleksi menemukan kode tanpa penanda, ganda, dan data kosong', () => {
    const rusak = [
      { kode_koleksi: 'KOL-001', judul: 'A', kategori: 'X', eksemplar: [{ kode_eksemplar: 'E1' }] },
      { kode_koleksi: 'KOL-001', judul: '', kategori: 'X', eksemplar: [{ kode_eksemplar: 'E1' }] },
      { kode_koleksi: 'KOL-UJI-9', judul: 'B', kategori: 'X', eksemplar: [] },
    ];
    const masalah = R.periksaKoleksi(rusak);
    expect(masalah).toEqual(
      expect.arrayContaining([
        'Kode koleksi tanpa penanda uji: KOL-001',
        'Kode koleksi ganda: KOL-001',
        'Kode eksemplar ganda: E1',
        'Judul/kategori kosong: KOL-001',
        'Tanpa eksemplar: KOL-UJI-9',
      ]),
    );
  });

  it('setiap transaksi merujuk koleksi dan eksemplar yang ada, tanpa eksemplar dipinjam ganda', () => {
    const kode = new Map(koleksi.map((k) => [k.kode_koleksi, k]));
    const aktif = new Set();
    for (const t of R.bangunTransaksi(H)) {
      const k = kode.get(t.koleksi);
      expect(k, t.koleksi).toBeDefined();
      expect(k.status_aktif).not.toBe(false);
      expect(k.eksemplar[t.eks - 1]).toBeDefined();
      if (t.tanggalKembali === null) {
        const kunci = `${t.koleksi}#${t.eks}`;
        expect(aktif.has(kunci)).toBe(false);
        aktif.add(kunci);
      }
    }
    // KOL-UJI-021: kedua eksemplar dipinjam (stok habis)
    expect([...aktif].filter((x) => x.startsWith('KOL-UJI-021#'))).toHaveLength(2);
  });
});

describe('sirkulasi', () => {
  const transaksi = R.bangunTransaksi(H);
  const cari = (no) => transaksi.find((t) => t.no === no);

  it('nomor transaksi unik berpenanda uji, jatuh tempo = pinjam + 7', () => {
    expect(new Set(transaksi.map((t) => t.nomor)).size).toBe(14);
    expect(cari(1).nomor).toBe('TRX-UJI-001');
    for (const t of transaksi) expect(R.selisihHari(t.tanggalPinjam, t.jatuhTempo)).toBe(R.DURASI_PINJAM);
  });

  it('status mengikuti kondisi setelah penjadwal denda', () => {
    expect(cari(1)).toMatchObject({ statusPeminjaman: 'DIPINJAM', statusDetail: 'DIPINJAM', hariTerlambat: 0 });
    expect(cari(6)).toMatchObject({ statusPeminjaman: 'TERLAMBAT', statusEksemplar: 'DIPINJAM', hariTerlambat: 2 });
    expect(cari(7)).toMatchObject({ statusPeminjaman: 'DIPINJAM', hariTerlambat: 0 });
    expect(tgl(cari(7).jatuhTempo)).toBe(tgl(H)); // jatuh tempo hari ini, belum terlambat
    expect(cari(8)).toMatchObject({ statusPeminjaman: 'TERLAMBAT', hariTerlambat: 24 }); // 28 hari, 4 Minggu
    expect(cari(9)).toMatchObject({ statusPeminjaman: 'SELESAI', statusDetail: 'KEMBALI', statusEksemplar: 'TERSEDIA', hariTerlambat: 0 });
    expect(cari(14).hariTerlambat).toBe(0);
  });

  it('kondisi Anggota sesuai dokumen 09 §2', () => {
    const aktifMilik = (p) => transaksi.filter((t) => t.anggota === p && t.tanggalKembali === null).length;
    expect(aktifMilik('9900000001')).toBe(0);
    expect(aktifMilik('9900000002')).toBe(2);
    expect(aktifMilik('9900000003')).toBe(3);
    expect(aktifMilik('9900000004')).toBe(2);
    expect(aktifMilik('9900000008')).toBe(0);
  });

  it('di hari apa pun seed dijalankan, setiap denda tetap ada dan status konsisten', () => {
    for (let i = 0; i < 7; i += 1) {
      const h = R.geserHari(H, i);
      const tr = R.bangunTransaksi(h);
      expect(() => R.bangunDenda(tr)).not.toThrow();
      const per = (no) => tr.find((t) => t.no === no);
      expect(per(6).statusPeminjaman).toBe('TERLAMBAT');
      expect(per(8).statusPeminjaman).toBe('TERLAMBAT');
      expect(per(7)).toMatchObject({ statusPeminjaman: 'DIPINJAM', hariTerlambat: 0 });
      expect(per(9).hariTerlambat).toBe(0);
      expect(per(14).hariTerlambat).toBe(0);
    }
  });
});

describe('denda dan pembayaran', () => {
  const denda = R.bangunDenda(R.bangunTransaksi(H));
  const d = (kode) => denda.find((x) => x.kode === kode);

  it('nominal = hari terlambat (tanpa Minggu) x tarif', () => {
    expect(denda.map((x) => [x.kode, x.hariTerlambat, x.nominal])).toEqual([
      ['D1', 4, 4000],
      ['D2', 3, 2000], // 3 hari = 3.000, dikoreksi -1 hari
      ['D3', 2, 2000],
      ['D4', 6, 6000],
      ['D5', 2, 2000],
      ['D6', 24, 24000],
    ]);
    expect(R.bangunDenda(R.bangunTransaksi(H), 500).find((x) => x.kode === 'D6').nominal).toBe(12000);
  });

  it('status denda hanya yang ditulis modul denda; Lunas terbayar penuh; koreksi 1 hari', () => {
    for (const x of denda) expect(['BELUM_LUNAS', 'LUNAS']).toContain(x.status);
    expect(d('D4')).toMatchObject({ status: 'LUNAS', terbayar: 6000, nominal: 6000 });
    expect(d('D1').terbayar).toBe(0);
    expect(R.bangunKoreksi(denda)).toEqual([
      expect.objectContaining({ denda: 'D2', nominalLama: 3000, nominalBaru: 2000, alasan: R.ALASAN_KOREKSI }),
    ]);
    // Rumus modul denda: hari x tarif + (nominal_baru - nominal_lama) = nominal tersimpan
    const [k] = R.bangunKoreksi(denda);
    expect(d('D2').hariTerlambat * d('D2').tarif + (k.nominalBaru - k.nominalLama)).toBe(d('D2').nominal);
  });

  it('riwayat tarif uji berlaku sebelum transaksi paling awal', () => {
    const palingAwal = Math.min(...R.TRANSAKSI.map((t) => t.pinjam));
    expect(R.LOG_TARIF_UJI.hari).toBeLessThan(palingAwal);
    expect(R.LOG_TARIF_UJI.nilaiBaru).toBe(String(R.TARIF_DENDA));
    expect(R.AKUN.find((a) => a.pengenal === R.LOG_TARIF_UJI.oleh).role).toBe(R.ROLE.ADMIN);
  });

  it('pembayaran memakai status modul denda dan nominal sesuai dendanya', () => {
    expect(R.PEMBAYARAN.map((b) => b.status)).toEqual(['MENUNGGU VERIFIKASI', 'DITOLAK', 'TERVERIFIKASI']);
    for (const b of R.bangunPembayaran(denda)) {
      expect(b.nominal).toBe(d(b.denda).nominal);
      expect(b.anggota).toBe(d(b.denda).transaksi.anggota);
    }
    expect(R.PEMBAYARAN.find((b) => b.status === 'DITOLAK').alasan).toBeTruthy();
    expect(R.PEMBAYARAN.find((b) => b.status === 'MENUNGGU VERIFIKASI').verifikasi).toBeUndefined();
  });

  it('menolak denda untuk transaksi yang tidak terlambat', () => {
    const tanpaTerlambat = R.bangunTransaksi(H).map((t) => ({ ...t, hariTerlambat: 0 }));
    expect(() => R.bangunDenda(tanpaTerlambat)).toThrow('tidak terlambat');
  });
});

describe('layanan dan chatbot', () => {
  it('13 pesan: 6 lewat FAQ aktif, 7 fallback yang masing-masing jadi satu permintaan', () => {
    const faqAktif = new Set(R.FAQ_UJI.filter((f) => f.status_aktif).map((f) => f.kunci));
    const viaFaq = R.PESAN.filter((m) => m.faq);
    const fallback = R.PESAN.filter((m) => !m.faq);
    expect(viaFaq).toHaveLength(6);
    expect(fallback).toHaveLength(7);
    for (const m of viaFaq) expect(faqAktif.has(m.faq)).toBe(true);
    expect(R.PERMINTAAN.map((p) => p.pesan).sort()).toEqual(fallback.map((m) => m.kode).sort());
    for (const m of R.PESAN) expect(m.hari).toBeGreaterThanOrEqual(-29); // masuk periode 30 hari
  });

  it('FAQ uji berpenanda, satu nonaktif', () => {
    for (const f of R.FAQ_UJI) expect(f.pertanyaan.startsWith(R.PENANDA.faq)).toBe(true);
    expect(R.FAQ_UJI.filter((f) => !f.status_aktif)).toHaveLength(1);
  });

  it('permintaan mengikuti modul Clara: Ditolak dan status tertanggap punya tanggapan', () => {
    expect(R.JENIS_PERMINTAAN).toBe('Pertanyaan');
    for (const p of R.PERMINTAAN) {
      expect([null, 'Baru', 'Diproses', 'Selesai', 'Ditolak']).toContain(p.status);
      if (['Diproses', 'Selesai', 'Ditolak'].includes(p.status)) expect(p.tanggapan).toBeTruthy();
    }
    for (const u of R.USULAN) expect(R.PERMINTAAN.some((p) => p.pesan === u.permintaan)).toBe(true);
  });
});

describe('kontribusi ke dashboard (dokumen 09 §7)', () => {
  it('angka "dari seed uji" sesuai tabel hitungan manual', () => {
    expect(R.ringkasanHarapanUji(koleksi, H)).toEqual({
      koleksiAktif: 38,
      eksemplar: 80,
      sedangDipinjam: 8,
      terlambat: 2,
      dendaBelumLunas: 5,
      nominalBelumLunas: 34000,
      permintaan: { Baru: 2, Diproses: 1, Selesai: 3, Ditolak: 1 },
    });
  });

  it('ringkasan konfigurasi menampilkan nilai lama yang ditimpa', () => {
    expect(
      R.ringkasPerubahanKonfigurasi({
        maks_pinjam_eksemplar: '3',
        durasi_pinjam_hari: '14',
        tarif_denda_per_hari: null,
      }),
    ).toEqual([
      'maks_pinjam_eksemplar=3',
      'durasi_pinjam_hari: 14 -> 7',
      'tarif_denda_per_hari: (kosong) -> 1000',
      'chatbot_aktif=(tidak ada di database)',
    ]);
  });

  it('konfigurasi acuan sesuai nilai yang dipakai data uji', () => {
    expect(R.KONFIGURASI_ACUAN).toEqual({
      maks_pinjam_eksemplar: '3',
      durasi_pinjam_hari: String(R.DURASI_PINJAM),
      tarif_denda_per_hari: String(R.TARIF_DENDA),
      chatbot_aktif: 'true',
    });
  });
});

describe('pengaman target database', () => {
  it('hostDatabase membaca host dari DATABASE_URL', () => {
    expect(R.hostDatabase('mysql://root@127.0.0.1:3306/siapt')).toBe('127.0.0.1');
    expect(R.hostDatabase('mysql://u:p@LOCALHOST/siapt')).toBe('localhost');
    expect(R.hostDatabase('mysql://u:p@[::1]:3306/siapt')).toBe('::1');
    expect(R.hostDatabase('mysql://u:p@db.contoh.id:3306/siapt')).toBe('db.contoh.id');
    expect(R.hostDatabase('bukan url')).toBeNull();
    expect(R.hostDatabase(undefined)).toBeNull();
  });

  it('hanya database lokal di luar production yang lolos, kecuali --izinkan-server', () => {
    const lokal = 'mysql://root@localhost:3306/siapt';
    expect(R.periksaTarget({ nodeEnv: 'development', databaseUrl: lokal })).toBeNull();
    expect(R.periksaTarget({ nodeEnv: 'development', databaseUrl: 'mysql://root@127.0.0.1/siapt' })).toBeNull();
    expect(R.periksaTarget({ nodeEnv: 'production', databaseUrl: lokal })).toBe('NODE_ENV=production.');
    expect(R.periksaTarget({ nodeEnv: 'development', databaseUrl: 'mysql://u@db:3306/siapt' })).toBe(
      'Host database "db" bukan database lokal.',
    );
    expect(R.periksaTarget({ nodeEnv: 'development', databaseUrl: '' })).toBe('DATABASE_URL tidak dapat dibaca.');
    expect(R.periksaTarget({ nodeEnv: 'production', databaseUrl: 'mysql://u@db/siapt', izinkanServer: true })).toBeNull();
  });
});

describe('riwayat tarif yang bentrok dengan data uji', () => {
  const batas = R.waktuWib(H, R.LOG_TARIF_UJI.hari, 9);
  const sesudah = (hari, nilaiBaru) => ({ waktu: R.waktuWib(H, hari, 10), nilai_baru: nilaiBaru });

  it('log 500 -> 1000 dari seed bawaan tidak dianggap bentrok', () => {
    expect(R.logTarifBentrok([sesudah(0, '1000'), sesudah(-30, ' 1000 ')], H)).toEqual([]);
  });

  it('log sesudah H-120 yang mengubah tarif selain 1.000 dianggap bentrok', () => {
    const log = [sesudah(-5, '2000'), sesudah(-1, '1000')];
    expect(R.logTarifBentrok(log, H)).toEqual([log[0]]);
  });

  it('log sebelum log H-120 atau tanpa waktu diabaikan', () => {
    const sebelum = { waktu: new Date(batas.getTime() - 1), nilai_baru: '500' };
    expect(R.logTarifBentrok([sebelum, { waktu: null, nilai_baru: '2000' }], H)).toEqual([]);
  });
});

describe('berkas bukti pembayaran', () => {
  it('format path dan tipe sama dengan modul denda (WebP di public/denda)', () => {
    expect(R.pathBukti('bukti-uji-b1.webp')).toBe('denda/bukti-uji-b1.webp');
    expect(R.TIPE_BUKTI).toBe('image/webp');
  });

  it('setiap pembayaran punya berkas WebP asli di bawah 100 KB', () => {
    for (const b of R.PEMBAYARAN) {
      expect(b.berkas).toMatch(/^bukti-uji-b\d\.webp$/);
      const url = new URL(`./bukti/${b.berkas}`, import.meta.url);
      expect(existsSync(url), b.berkas).toBe(true);
      const isi = readFileSync(url);
      expect(isi.subarray(0, 4).toString('latin1')).toBe('RIFF');
      expect(isi.subarray(8, 12).toString('latin1')).toBe('WEBP');
      expect(statSync(url).size).toBeLessThanOrEqual(100 * 1024);
    }
  });
});
