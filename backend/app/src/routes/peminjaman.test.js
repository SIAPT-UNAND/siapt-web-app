import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// Database tiruan: test tidak memakai database asli.
const db = vi.hoisted(() => ({
  pengguna: { findUnique: vi.fn() },
  denda: { aggregate: vi.fn(), create: vi.fn(), fields: { total_terbayar: Symbol('total_terbayar') } },
  koleksi: { findUnique: vi.fn() },
  eksemplar: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
  konfigurasiSistem: { findMany: vi.fn() },
  detailPeminjaman: { count: vi.fn(), updateMany: vi.fn() },
  peminjaman: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
vi.mock('../lib/prisma.js', () => ({ default: db, prisma: db }));

const { default: app } = await import('../app.js');

const anggota = {
  id_pengguna: 3,
  pengenal: '2211521001',
  nama: 'Ahmad Fauzan',
  status_aktif: true,
  role: { nama_role: 'Anggota' },
};
const pustakawan = { id_pengguna: 2, status_aktif: true, role: { nama_role: 'Pustakawan' } };
const koleksi = { id_koleksi: 1, kode_koleksi: 'KOL-CS-001', judul: 'Clean Code', status_aktif: true };
const eksemplar = { id_eksemplar: 10, id_koleksi: 1, kode_eksemplar: 'EKS-001-A', lokasi_rak: 'RAK-CS-01', status: 'TERSEDIA' };
const konfigurasi = [
  { kunci_parameter: 'maks_pinjam_eksemplar', nilai: '3' },
  { kunci_parameter: 'durasi_pinjam_hari', nilai: '7' },
];

const hasilTersimpan = (overrides = {}) => ({
  id_peminjaman: 5,
  id_anggota: 3,
  nomor_transaksi: 'TRX-202611-005',
  jalur: 'MANDIRI',
  status: 'DIPINJAM',
  tanggal_pinjam: new Date('2026-11-14'),
  tanggal_jatuh_tempo: new Date('2026-11-21'),
  detail_peminjaman: [{ eksemplar: { ...eksemplar, koleksi } }],
  ...overrides,
});

// Pengguna yang login (header) dan anggota yang diperiksa syaratnya
const loginSebagai = (pengguna) => db.pengguna.findUnique.mockResolvedValue(pengguna);

const pinjam = (body = { id_koleksi: 1 }, pengenal = '2211521001') =>
  request(app).post('/api/peminjaman/mandiri').set('x-pengenal', pengenal).send(body);

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((fn) => fn(db));
  loginSebagai(anggota);
  db.denda.aggregate.mockResolvedValue({ _sum: { nominal: null, total_terbayar: null }, _count: 0 });
  db.denda.create.mockResolvedValue({ id_denda: 1 });
  db.koleksi.findUnique.mockResolvedValue(koleksi);
  db.eksemplar.findFirst.mockResolvedValue(eksemplar);
  db.eksemplar.updateMany.mockResolvedValue({ count: 1 });
  db.konfigurasiSistem.findMany.mockResolvedValue(konfigurasi);
  // Hitung pinjaman aktif: peminjaman anggota dulu, lalu detail berstatus DIPINJAM.
  db.peminjaman.findMany.mockResolvedValue([{ id_peminjaman: 1 }]);
  db.detailPeminjaman.count.mockResolvedValue(0);
  db.detailPeminjaman.updateMany.mockResolvedValue({ count: 1 });
  db.peminjaman.findUnique.mockResolvedValue(null);
  db.peminjaman.create.mockResolvedValue({ id_peminjaman: 5 });
  db.peminjaman.update.mockResolvedValue(hasilTersimpan({ tanggal_jatuh_tempo: new Date('2099-11-30') }));
});

describe('POST /api/peminjaman/mandiri', () => {
  it('mencatat peminjaman jika semua syarat terpenuhi', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-05T03:00:00Z'), toFake: ['Date'] });
    const res = await pinjam();
    vi.useRealTimers();

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      nomor_transaksi: 'TRX-202611-005',
      status: 'DIPINJAM',
      jalur: 'MANDIRI',
      koleksi: { judul: 'Clean Code' },
      eksemplar: { kode_eksemplar: 'EKS-001-A' },
    });

    // Eksemplar diubah menjadi DIPINJAM hanya jika masih TERSEDIA
    expect(db.eksemplar.updateMany).toHaveBeenCalledWith({
      where: { id_eksemplar: 10, status: 'TERSEDIA' },
      data: { status: 'DIPINJAM' },
    });

    // Tujuh hari operasional setelah Sabtu 5 Desember jatuh pada Senin 14 Desember.
    const data = db.peminjaman.create.mock.calls[0][0].data;
    expect(data.id_anggota).toBe(3);
    expect(data.jalur).toBe('MANDIRI');
    expect(data.status).toBe('DIPINJAM');
    expect(data.tanggal_jatuh_tempo).toEqual(new Date('2026-12-14'));
  });

  it('menolak akun tidak aktif', async () => {
    loginSebagai({ ...anggota, status_aktif: false });
    const res = await pinjam();
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/tidak aktif/);
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('menolak saat saldo denda belum lunas dan mengizinkan setelah lunas', async () => {
    db.denda.aggregate.mockResolvedValueOnce({ _sum: { nominal: '3000.00', total_terbayar: '1000.00' }, _count: 1 });
    const res = await pinjam();
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/selesaikan denda/i);
    expect(db.denda.aggregate).toHaveBeenCalledWith({
      where: {
        status: { in: ['BELUM_LUNAS', 'BELUM_DIBAYAR', 'MENUNGGU_VERIFIKASI'] },
        nominal: { gt: 0 },
        OR: [
          { total_terbayar: null },
          { nominal: { gt: db.denda.fields.total_terbayar } },
        ],
        detail_peminjaman: { peminjaman: { id_anggota: anggota.id_pengguna } },
      },
      _sum: { nominal: true, total_terbayar: true },
      _count: true,
    });
    expect(db.eksemplar.updateMany).not.toHaveBeenCalled();
    expect(db.peminjaman.create).not.toHaveBeenCalled();

    const setelahLunas = await pinjam();
    expect(setelahLunas.status).toBe(201);
    expect(db.peminjaman.create).toHaveBeenCalledTimes(1);
  });

  it('menolak koleksi yang tidak aktif', async () => {
    db.koleksi.findUnique.mockResolvedValue({ ...koleksi, status_aktif: false });
    const res = await pinjam();
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/tidak aktif/);
  });

  it('menolak koleksi yang tidak ada', async () => {
    db.koleksi.findUnique.mockResolvedValue(null);
    const res = await pinjam({ id_koleksi: 99 });
    expect(res.status).toBe(404);
  });

  it('menolak jika stok habis', async () => {
    db.eksemplar.findFirst.mockResolvedValue(null);
    const res = await pinjam();
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/habis/);
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('menolak jika batas peminjaman dari konfigurasi tercapai', async () => {
    db.detailPeminjaman.count.mockResolvedValue(3);
    const res = await pinjam();
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/maksimal 3/);
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('memakai batas dari konfigurasi, bukan angka tetap', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-05T03:00:00Z'), toFake: ['Date'] });
    db.konfigurasiSistem.findMany.mockResolvedValue([
      { kunci_parameter: 'maks_pinjam_eksemplar', nilai: '5' },
      { kunci_parameter: 'durasi_pinjam_hari', nilai: '14' },
    ]);
    db.detailPeminjaman.count.mockResolvedValue(3);
    const res = await pinjam();
    vi.useRealTimers();
    expect(res.status).toBe(201);
    const data = db.peminjaman.create.mock.calls[0][0].data;
    expect(data.tanggal_jatuh_tempo).toEqual(new Date('2026-12-22'));
  });

  it('menolak jika eksemplar keburu dipinjam orang lain', async () => {
    db.eksemplar.updateMany.mockResolvedValue({ count: 0 });
    const res = await pinjam();
    expect(res.status).toBe(409);
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('tidak membuat transaksi ganda jika dikirim dua kali dengan kunci yang sama', async () => {
    db.peminjaman.findUnique.mockResolvedValue(hasilTersimpan());
    const res = await pinjam({ id_koleksi: 1, kunci_idempotensi: 'abc-123' });
    expect(res.status).toBe(200);
    expect(res.body.data.nomor_transaksi).toBe('TRX-202611-005');
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('memeriksa ulang kunci idempotensi melalui transaksi setelah mengunci anggota', async () => {
    db.peminjaman.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(hasilTersimpan());

    const res = await pinjam({ id_koleksi: 1, kunci_idempotensi: 'abc-123' });

    expect(res.status).toBe(200);
    expect(res.body.data.nomor_transaksi).toBe('TRX-202611-005');
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.koleksi.findUnique).not.toHaveBeenCalled();
    expect(db.eksemplar.findFirst).not.toHaveBeenCalled();
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('bisa memilih koleksi lewat kode_koleksi', async () => {
    const res = await pinjam({ kode_koleksi: 'KOL-CS-001' });
    expect(res.status).toBe(201);
    expect(db.koleksi.findUnique).toHaveBeenCalledWith({ where: { kode_koleksi: 'KOL-CS-001' } });
    expect(db.eksemplar.findFirst.mock.calls[0][0].where.id_koleksi).toBe(1);
  });

  it('bisa meminjam langsung dengan kode_eksemplar spesifik dan menolak kode koleksi yang dimasukkan sebagai kode eksemplar', async () => {
    db.eksemplar.findUnique.mockResolvedValueOnce({ ...eksemplar, koleksi });
    const res = await pinjam({ kode_eksemplar: 'EKS-001-A', kunci_idempotensi: 'eks-key-1' });
    expect(res.status).toBe(201);
    expect(db.eksemplar.findUnique).toHaveBeenCalledWith({
      where: { kode_eksemplar: 'EKS-001-A' },
      include: { koleksi: true },
    });

    db.eksemplar.findUnique.mockResolvedValueOnce(null);
    const notEks = await pinjam({ kode_eksemplar: 'KOL-CS-001', kunci_idempotensi: 'eks-key-2' });
    expect(notEks.status).toBe(404);
    expect(notEks.body.message).toBe('Kode eksemplar tidak ditemukan.');
  });

  it('menolak jika koleksi tidak dipilih', async () => {
    const res = await pinjam({});
    expect(res.status).toBe(400);
  });

  it('menolak jika belum login', async () => {
    const res = await request(app).post('/api/peminjaman/mandiri').send({ id_koleksi: 1 });
    expect(res.status).toBe(401);
  });

  it('menolak peran selain Anggota', async () => {
    loginSebagai(pustakawan);
    const res = await pinjam({ id_koleksi: 1 }, '198805122014042001');
    expect(res.status).toBe(403);
  });
});

describe('GET /api/peminjaman/cek', () => {
  const cek = (kode = 'KOL-CS-001') =>
    request(app)
      .get('/api/peminjaman/cek')
      .query(kode === null ? {} : { kode_koleksi: kode })
      .set('x-pengenal', '2211521001');

  it('mengembalikan data koleksi dan sisa kuota tanpa menyimpan apa pun', async () => {
    db.eksemplar.count.mockResolvedValue(2);
    db.detailPeminjaman.count.mockResolvedValue(1);

    const res = await cek();

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      koleksi: { id_koleksi: 1, kode_koleksi: 'KOL-CS-001', judul: 'Clean Code', sampul: null },
      eksemplar: { kode_eksemplar: 'EKS-001-A', lokasi_rak: 'RAK-CS-01' },
      lokasi_rak: 'RAK-CS-01',
      eksemplar_tersedia: 2,
      maks_pinjam: 3,
      sisa_kuota: 2,
    });
    expect(db.peminjaman.create).not.toHaveBeenCalled();
    expect(db.eksemplar.updateMany).not.toHaveBeenCalled();
  });

  it('cek kelayakan dengan kode_eksemplar menemukan eksemplar spesifik dan menolak kode koleksi', async () => {
    db.eksemplar.count.mockResolvedValue(2);
    db.detailPeminjaman.count.mockResolvedValue(1);
    db.eksemplar.findUnique.mockResolvedValueOnce({ ...eksemplar, koleksi });

    const okRes = await request(app)
      .get('/api/peminjaman/cek')
      .query({ kode_eksemplar: 'EKS-001-A' })
      .set('x-pengenal', '2211521001');
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.eksemplar.kode_eksemplar).toBe('EKS-001-A');

    db.eksemplar.findUnique.mockResolvedValueOnce(null);
    const badRes = await request(app)
      .get('/api/peminjaman/cek')
      .query({ kode_eksemplar: 'KOL-CS-001' })
      .set('x-pengenal', '2211521001');
    expect(badRes.status).toBe(404);
    expect(badRes.body.message).toBe('Kode eksemplar tidak ditemukan.');
  });

  it('menolak dengan alasan yang sama seperti saat konfirmasi', async () => {
    db.eksemplar.findFirst.mockResolvedValue(null);
    const res = await cek();
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Stok koleksi ini sedang habis.');
  });

  it('menolak sebelum buku masuk keranjang jika denda belum lunas', async () => {
    db.denda.aggregate.mockResolvedValueOnce({ _sum: { nominal: '1000.00', total_terbayar: null }, _count: 1 });
    const res = await cek(koleksi.kode_koleksi);

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/selesaikan denda/i);
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('menolak jika kode koleksi kosong', async () => {
    const res = await cek(null);
    expect(res.status).toBe(400);
  });
});

describe('GET /api/peminjaman/saya', () => {
  const riwayat = (query = {}, pengenal = '2211521001') =>
    request(app).get('/api/peminjaman/saya').query(query).set('x-pengenal', pengenal);

  const baris = (overrides = {}, detail = {}) => ({
    id_peminjaman: 1,
    nomor_transaksi: 'TRX-202611-001',
    jalur: 'MANDIRI',
    status: 'DIPINJAM',
    tanggal_pinjam: new Date('2026-11-01'),
    tanggal_jatuh_tempo: new Date('2026-11-08'),
    detail_peminjaman: [
      {
        status: 'DIPINJAM',
        tanggal_kembali: null,
        eksemplar: { ...eksemplar, koleksi },
        denda: null,
        ...detail,
      },
    ],
    ...overrides,
  });

  beforeEach(() => {
    db.peminjaman.count.mockResolvedValue(0);
  });

  it('hanya mengambil transaksi milik anggota yang login', async () => {
    db.peminjaman.findMany.mockResolvedValue([]);
    const res = await riwayat();
    expect(res.status).toBe(200);
    expect(db.peminjaman.findMany.mock.calls[0][0].where).toEqual({ id_anggota: 3 });
    expect(res.body.data.transaksi).toEqual([]);
  });

  it('menandai pinjaman yang lewat jatuh tempo sebagai terlambat', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-11T03:00:00Z'), toFake: ['Date'] });
    db.peminjaman.findMany.mockResolvedValue([baris()]);
    const res = await riwayat();
    vi.useRealTimers();

    expect(res.body.data.transaksi[0]).toMatchObject({
      nomor_transaksi: 'TRX-202611-001',
      status: 'DIPINJAM',
      tanggal_jatuh_tempo: '2026-11-08',
      terlambat: true,
      hari_terlambat: 3,
      koleksi: { judul: 'Clean Code' },
      eksemplar: { kode_eksemplar: 'EKS-001-A' },
      denda: null,
    });
  });

  it('menampilkan pengembalian beserta dendanya', async () => {
    db.peminjaman.findMany.mockResolvedValue([
      baris(
        { status: 'SELESAI' },
        {
          status: 'KEMBALI',
          tanggal_kembali: new Date('2026-11-10'),
          denda: { hari_terlambat: 2, nominal: '2000.00', status: 'BELUM_DIBAYAR' },
        },
      ),
    ]);
    const res = await riwayat();
    expect(res.body.data.transaksi[0]).toMatchObject({
      status: 'SELESAI',
      tanggal_kembali: '2026-11-10',
      terlambat: true,
      hari_terlambat: 2,
      denda: { nominal: 2000, status: 'BELUM_DIBAYAR' },
    });
  });

  it('belum menganggap jatuh tempo Sabtu sebagai terlambat pada Minggu', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-06T03:00:00Z'), toFake: ['Date'] });
    const pinjamanAktif = baris({ tanggal_jatuh_tempo: new Date('2026-12-05') });
    db.peminjaman.findMany.mockResolvedValue([pinjamanAktif]);
    db.peminjaman.findFirst.mockResolvedValue(pinjamanAktif);
    const res = await riwayat();
    vi.useRealTimers();

    expect(res.body.data.transaksi[0]).toMatchObject({ terlambat: false, hari_terlambat: 0 });
    expect(res.body.data.ringkasan.jatuh_tempo_terdekat.sisa_hari).toBe(0);
    expect(db.peminjaman.count).toHaveBeenCalledWith({
      where: { id_anggota: anggota.id_pengguna, status: 'DIPINJAM', tanggal_jatuh_tempo: { lt: new Date('2026-12-05') } },
    });
  });

  it('mengirim ringkasan: jumlah per status, denda, dan jatuh tempo terdekat', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-05T03:00:00Z'), toFake: ['Date'] });
    db.peminjaman.findMany.mockResolvedValue([]);
    // urutan: sedang dipinjam, terlambat, dikembalikan
    db.peminjaman.count.mockResolvedValueOnce(2).mockResolvedValueOnce(1).mockResolvedValueOnce(4);
    db.denda.aggregate.mockResolvedValue({ _sum: { nominal: '5500.00', total_terbayar: '2000.00' }, _count: 2 });
    db.peminjaman.findFirst.mockResolvedValue(baris());

    const res = await riwayat();
    vi.useRealTimers();

    expect(res.body.data.ringkasan).toEqual({
      sedang_dipinjam: 2,
      dikembalikan: 4,
      terlambat: 1,
      maks_pinjam: 3,
      jumlah_denda_belum_lunas: 2,
      total_denda_belum_lunas: 3500,
      jatuh_tempo_terdekat: {
        nomor_transaksi: 'TRX-202611-001',
        judul: 'Clean Code',
        tanggal_jatuh_tempo: '2026-11-08',
        sisa_hari: 2,
      },
    });
  });

  it('tidak ada jatuh tempo terdekat jika tidak sedang meminjam', async () => {
    db.peminjaman.findMany.mockResolvedValue([]);
    db.peminjaman.findFirst.mockResolvedValue(null);
    const res = await riwayat();
    expect(res.body.data.ringkasan.jatuh_tempo_terdekat).toBeNull();
  });

  it('memfilter berdasarkan status dan kata kunci', async () => {
    db.peminjaman.findMany.mockResolvedValue([]);
    await riwayat({ status: 'dikembalikan', q: 'clean' });
    const where = db.peminjaman.findMany.mock.calls[0][0].where;
    expect(where.id_anggota).toBe(3);
    expect(where.status).toBe('SELESAI');
    expect(where.OR[0]).toEqual({ nomor_transaksi: { contains: 'clean' } });
  });

  it('menolak filter status yang tidak dikenal', async () => {
    expect((await riwayat({ status: 'constructor' })).status).toBe(400);
    expect((await riwayat({ status: 'aneh' })).status).toBe(400);
  });

  it('menolak peran selain Anggota', async () => {
    loginSebagai(pustakawan);
    const res = await riwayat({}, '198805122014042001');
    expect(res.status).toBe(403);
  });
});

describe('GET /api/peminjaman/ketentuan', () => {
  it('mengembalikan batas dan durasi dari konfigurasi', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-05T03:00:00Z'), toFake: ['Date'] });
    const res = await request(app).get('/api/peminjaman/ketentuan').set('x-pengenal', '2211521001');
    vi.useRealTimers();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      maks_pinjam: 3,
      durasi_hari: 7,
      tarif_denda_per_hari: null,
      perkiraan_jatuh_tempo: '2026-12-14',
    });

    db.konfigurasiSistem.findMany.mockResolvedValue([
      ...konfigurasi,
      { kunci_parameter: 'tarif_denda_per_hari', nilai: '1000' },
    ]);
    const res2 = await request(app).get('/api/peminjaman/ketentuan').set('x-pengenal', '2211521001');
    expect(res2.body.data.tarif_denda_per_hari).toBe(1000);
  });
});

describe('UC-09 Peminjaman melalui Pustakawan', () => {
  const NIP = '198805122014042001';
  const NIM = '2211521001';

  // Pengguna dicari berdasarkan pengenal (login & NIM anggota) atau id (pengecekan syarat)
  const pasangPengguna = (anggotaData = anggota) =>
    db.pengguna.findUnique.mockImplementation(async ({ where }) => {
      if (where.pengenal === NIP) return pustakawan;
      if (where.pengenal === NIM || where.id_pengguna === 3) return anggotaData;
      return null;
    });

  const pinjamLoket = (body) =>
    request(app).post('/api/peminjaman/pustakawan').set('x-pengenal', NIP).send(body);

  beforeEach(() => {
    pasangPengguna();
    db.eksemplar.findUnique.mockResolvedValue(null);
    db.peminjaman.update.mockResolvedValue(
      hasilTersimpan({
        jalur: 'PUSTAKAWAN',
        anggota: { pengenal: NIM, nama: 'Ahmad Fauzan' },
        pustakawan_peminjaman: { pengenal: NIP, nama: 'Siti Rahmawati' },
      }),
    );
  });

  it('mencatat peminjaman atas nama anggota beserta pustakawan pencatat', async () => {
    const res = await pinjamLoket({ pengenal_anggota: NIM, kode: 'KOL-CS-001' });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      jalur: 'PUSTAKAWAN',
      anggota: { pengenal: NIM, nama: 'Ahmad Fauzan' },
      pustakawan: { nama: 'Siti Rahmawati' },
    });
    const data = db.peminjaman.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ id_anggota: 3, id_pustakawan_peminjaman: 2, jalur: 'PUSTAKAWAN' });
  });

  it('memakai eksemplar yang tepat jika yang diinput kode eksemplar', async () => {
    db.eksemplar.findUnique.mockResolvedValue({
      ...eksemplar,
      id_eksemplar: 11,
      kode_eksemplar: 'EKS-001-B',
      koleksi,
    });

    const res = await pinjamLoket({ pengenal_anggota: NIM, kode: 'EKS-001-B' });

    expect(res.status).toBe(201);
    expect(db.eksemplar.findFirst).not.toHaveBeenCalled();
    expect(db.eksemplar.updateMany.mock.calls[0][0].where.id_eksemplar).toBe(11);
  });

  it('menolak eksemplar yang sedang dipinjam', async () => {
    db.eksemplar.findUnique.mockResolvedValue({
      ...eksemplar,
      kode_eksemplar: 'EKS-001-B',
      status: 'DIPINJAM',
      koleksi,
    });
    const res = await pinjamLoket({ pengenal_anggota: NIM, kode: 'EKS-001-B' });
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Eksemplar EKS-001-B tercatat sedang dipinjam.');
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('pustakawan tidak dapat melewati aturan peminjaman (denda belum lunas)', async () => {
    db.denda.aggregate.mockResolvedValue({ _sum: { nominal: '2000.00', total_terbayar: '0.00' }, _count: 1 });
    const res = await pinjamLoket({ pengenal_anggota: NIM, kode: 'KOL-CS-001' });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/denda/);
    expect(db.peminjaman.create).not.toHaveBeenCalled();
  });

  it('menolak NIM yang tidak terdaftar', async () => {
    const res = await pinjamLoket({ pengenal_anggota: '999', kode: 'KOL-CS-001' });
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/tidak ditemukan/);
  });

  it('menolak jika NIM atau kode kosong', async () => {
    expect((await pinjamLoket({ kode: 'KOL-CS-001' })).status).toBe(400);
    expect((await pinjamLoket({ pengenal_anggota: NIM })).status).toBe(400);
  });

  it('anggota tidak dapat memakai fitur pustakawan', async () => {
    const res = await request(app)
      .post('/api/peminjaman/pustakawan')
      .set('x-pengenal', NIM)
      .send({ pengenal_anggota: NIM, kode: 'KOL-CS-001' });
    expect(res.status).toBe(403);
  });

  it('memuat peminjaman aktif terpisah dari daftar lima transaksi terbaru', async () => {
    db.peminjaman.findMany.mockResolvedValue([
      hasilTersimpan({
        jalur: 'PUSTAKAWAN',
        anggota: { pengenal: NIM, nama: 'Ahmad Fauzan' },
      }),
    ]);
    db.peminjaman.count.mockResolvedValue(1);

    const res = await request(app)
      .get('/api/peminjaman/pustakawan/pengembalian')
      .query({ q: 'EKS-001-A', page: '1', limit: '20' })
      .set('x-pengenal', NIP);

    expect(res.status).toBe(200);
    expect(res.body.data.pagination).toEqual({
      halaman: 1,
      limit: 20,
      total: 1,
      halaman_total: 1,
    });
    expect(db.peminjaman.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'DIPINJAM',
        OR: expect.arrayContaining([
          expect.objectContaining({ nomor_transaksi: expect.anything() }),
        ]),
      }),
      skip: 0,
      take: 20,
    }));
  });

  it('mengembalikan peminjaman dan mengembalikan eksemplar lewat transaksi backend', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-23T03:00:00Z'), toFake: ['Date'] });
    db.konfigurasiSistem.findMany.mockResolvedValue([
      ...konfigurasi,
      { kunci_parameter: 'tarif_denda_per_hari', nilai: '1000' },
    ]);
    db.peminjaman.findUnique.mockResolvedValue(
      hasilTersimpan({
        status: 'DIPINJAM',
        detail_peminjaman: [{
          id_detail: 12,
          id_eksemplar: 10,
          status: 'DIPINJAM',
          eksemplar: { ...eksemplar, koleksi },
        }],
      }),
    );
    db.peminjaman.update.mockResolvedValue(
      hasilTersimpan({
        status: 'SELESAI',
        detail_peminjaman: [{
          status: 'KEMBALI',
          tanggal_kembali: new Date('2026-11-21'),
          eksemplar: { ...eksemplar, koleksi },
        }],
      }),
    );

    const res = await request(app)
      .post('/api/peminjaman/pustakawan/pengembalian/5')
      .set('x-pengenal', NIP);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('SELESAI');
    expect(db.detailPeminjaman.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id_peminjaman: 5, status: 'DIPINJAM' },
      data: expect.objectContaining({ status: 'KEMBALI', id_pustakawan_pengembalian: 2 }),
    }));
    expect(db.eksemplar.updateMany).toHaveBeenCalledWith({
      where: { id_eksemplar: 10, status: 'DIPINJAM' },
      data: { status: 'TERSEDIA' },
    });
    expect(db.denda.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_detail: 12,
        hari_terlambat: 1,
        tarif_per_hari: 1000,
        nominal: 1000,
        status: 'BELUM_DIBAYAR',
      }),
    });
    vi.useRealTimers();
  });

  it('memproses pengembalian terlambat meski batas peminjaman tidak tersedia', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-23T03:00:00Z'), toFake: ['Date'] });
    db.konfigurasiSistem.findMany.mockResolvedValue([
      { kunci_parameter: 'tarif_denda_per_hari', nilai: '1000' },
    ]);
    db.peminjaman.findUnique.mockResolvedValue(
      hasilTersimpan({
        status: 'DIPINJAM',
        detail_peminjaman: [{ id_detail: 12, id_eksemplar: 10, status: 'DIPINJAM', eksemplar: { ...eksemplar, koleksi } }],
      }),
    );
    db.peminjaman.update.mockResolvedValue(
      hasilTersimpan({ status: 'SELESAI', detail_peminjaman: [{ status: 'KEMBALI', tanggal_kembali: new Date('2026-11-23'), eksemplar: { ...eksemplar, koleksi } }] }),
    );

    const res = await request(app)
      .post('/api/peminjaman/pustakawan/pengembalian/5')
      .set('x-pengenal', NIP);

    expect(res.status).toBe(200);
    expect(db.denda.create).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('tidak membuat denda untuk tarif nol', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-23T03:00:00Z'), toFake: ['Date'] });
    db.konfigurasiSistem.findMany.mockResolvedValue([
      { kunci_parameter: 'tarif_denda_per_hari', nilai: '0' },
    ]);
    db.peminjaman.findUnique.mockResolvedValue(
      hasilTersimpan({
        status: 'DIPINJAM',
        detail_peminjaman: [{ id_detail: 12, id_eksemplar: 10, status: 'DIPINJAM', eksemplar: { ...eksemplar, koleksi } }],
      }),
    );
    db.peminjaman.update.mockResolvedValue(
      hasilTersimpan({ status: 'SELESAI', detail_peminjaman: [{ status: 'KEMBALI', tanggal_kembali: new Date('2026-11-23'), eksemplar: { ...eksemplar, koleksi } }] }),
    );

    const res = await request(app)
      .post('/api/peminjaman/pustakawan/pengembalian/5')
      .set('x-pengenal', NIP);

    expect(res.status).toBe(200);
    expect(db.denda.create).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('menolak pengembalian terlambat jika tarif denda kosong', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-23T03:00:00Z'), toFake: ['Date'] });
    db.konfigurasiSistem.findMany.mockResolvedValue([
      { kunci_parameter: 'tarif_denda_per_hari', nilai: '   ' },
    ]);
    db.peminjaman.findUnique.mockResolvedValue(
      hasilTersimpan({
        status: 'DIPINJAM',
        detail_peminjaman: [{ id_detail: 12, id_eksemplar: 10, status: 'DIPINJAM', eksemplar: { ...eksemplar, koleksi } }],
      }),
    );

    const res = await request(app)
      .post('/api/peminjaman/pustakawan/pengembalian/5')
      .set('x-pengenal', NIP);

    expect(res.status).toBe(500);
    expect(db.denda.create).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('menolak pengembalian terlambat jika tarif denda belum diatur', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-23T03:00:00Z'), toFake: ['Date'] });
    db.konfigurasiSistem.findMany.mockResolvedValue([
      { kunci_parameter: 'maks_pinjam_eksemplar', nilai: '3' },
      { kunci_parameter: 'durasi_pinjam_hari', nilai: '7' },
    ]);
    db.peminjaman.findUnique.mockResolvedValue(
      hasilTersimpan({
        status: 'DIPINJAM',
        detail_peminjaman: [{
          id_detail: 12,
          id_eksemplar: 10,
          status: 'DIPINJAM',
          eksemplar: { ...eksemplar, koleksi },
        }],
      }),
    );

    const res = await request(app)
      .post('/api/peminjaman/pustakawan/pengembalian/5')
      .set('x-pengenal', NIP);

    expect(res.status).toBe(500);
    expect(res.body.message).toMatch(/Tarif denda belum diatur/);
    expect(db.denda.create).not.toHaveBeenCalled();
    expect(db.eksemplar.updateMany).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  describe('kartu anggota', () => {
    const lihat = (nim = NIM) =>
      request(app).get(`/api/peminjaman/pustakawan/anggota/${nim}`).set('x-pengenal', NIP);

    it('menunjukkan anggota boleh meminjam', async () => {
      db.detailPeminjaman.count.mockResolvedValue(1);
      const res = await lihat();
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        pengenal: NIM,
        status_aktif: true,
        pinjaman_aktif: 1,
        maks_pinjam: 3,
        boleh_meminjam: true,
        alasan: null,
      });
    });

    it('menunjukkan alasan jika tidak boleh meminjam', async () => {
      db.denda.aggregate.mockResolvedValue({ _sum: { nominal: '3000.00', total_terbayar: '1000.00' }, _count: 1 });
      const res = await lihat();
      expect(res.body.data).toMatchObject({
        boleh_meminjam: false,
        alasan: 'Masih ada denda yang belum lunas.',
        denda_belum_lunas: { jumlah: 1, total: 2000 },
      });
    });

    it('akun nonaktif', async () => {
      pasangPengguna({ ...anggota, status_aktif: false });
      const res = await lihat();
      expect(res.body.data).toMatchObject({ status_aktif: false, boleh_meminjam: false });
    });

    it('NIM tidak ditemukan', async () => {
      expect((await lihat('999')).status).toBe(404);
    });
  });

  it('mengambil 5 transaksi terbaru', async () => {
    db.peminjaman.findMany.mockResolvedValue([
      hasilTersimpan({ anggota: { pengenal: NIM, nama: 'Ahmad Fauzan' }, pustakawan_peminjaman: null }),
    ]);
    const res = await request(app).get('/api/peminjaman/terbaru').set('x-pengenal', NIP);
    expect(res.status).toBe(200);
    expect(db.peminjaman.findMany.mock.calls[0][0]).toMatchObject({ take: 5, orderBy: { id_peminjaman: 'desc' } });
    expect(res.body.data[0]).toMatchObject({
      nomor_transaksi: 'TRX-202611-005',
      anggota: { nama: 'Ahmad Fauzan' },
      koleksi: { judul: 'Clean Code' },
    });
  });
});

describe('UC-09 pratinjau buku', () => {
  const lihatBuku = (kode) =>
    request(app).get(`/api/peminjaman/pustakawan/buku/${kode}`).set('x-pengenal', '198805122014042001');

  beforeEach(() => {
    loginSebagai(pustakawan);
    db.eksemplar.findUnique.mockResolvedValue(null);
    db.eksemplar.count.mockResolvedValueOnce(1).mockResolvedValueOnce(2); // tersedia, total
  });

  it('kode koleksi: menunjukkan eksemplar yang akan dipilih dan jumlah tersedia', async () => {
    const res = await lihatBuku('KOL-CS-001');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      jenis: 'koleksi',
      koleksi: { kode_koleksi: 'KOL-CS-001', judul: 'Clean Code', sampul: null },
      eksemplar: { kode_eksemplar: 'EKS-001-A', lokasi_rak: 'RAK-CS-01', status: 'TERSEDIA' },
      eksemplar_tersedia: 1,
      total_eksemplar: 2,
      bisa_dipinjam: true,
      alasan: null,
    });
  });

  it('kode eksemplar yang sedang dipinjam', async () => {
    db.eksemplar.findUnique.mockResolvedValue({ ...eksemplar, kode_eksemplar: 'EKS-001-B', status: 'DIPINJAM', koleksi });
    const res = await lihatBuku('EKS-001-B');
    expect(res.body.data).toMatchObject({
      jenis: 'eksemplar',
      eksemplar: { kode_eksemplar: 'EKS-001-B', status: 'DIPINJAM' },
      bisa_dipinjam: false,
      alasan: 'Eksemplar EKS-001-B tercatat sedang dipinjam.',
    });
  });

  it('kode eksemplar berstatus Baca di Tempat menolak peminjaman dengan alasan jelas', async () => {
    db.eksemplar.findUnique.mockResolvedValue({ ...eksemplar, kode_eksemplar: 'EKS-001-BDT', status: 'BACA_DITEMPAT', koleksi });
    const res = await lihatBuku('EKS-001-BDT');
    expect(res.body.data).toMatchObject({
      jenis: 'eksemplar',
      eksemplar: { kode_eksemplar: 'EKS-001-BDT', status: 'BACA_DITEMPAT' },
      bisa_dipinjam: false,
      alasan: 'Eksemplar EKS-001-BDT berstatus Baca di Tempat dan hanya dapat dibaca di perpustakaan.',
    });
  });

  it('stok habis', async () => {
    db.eksemplar.findFirst.mockResolvedValue(null);
    const res = await lihatBuku('KOL-CS-001');
    expect(res.body.data).toMatchObject({ eksemplar: null, bisa_dipinjam: false, alasan: 'Stok koleksi ini sedang habis.' });
  });

  it('menyertakan sampul koleksi jika ada', async () => {
    db.koleksi.findUnique.mockResolvedValue({ ...koleksi, sampul: '/covers/clean-code.jpg' });
    const res = await lihatBuku('KOL-CS-001');
    expect(res.body.data.koleksi.sampul).toBe('/covers/clean-code.jpg');
  });

  it('kode tidak dikenal', async () => {
    db.koleksi.findUnique.mockResolvedValue(null);
    const res = await lihatBuku('XXX');
    expect(res.status).toBe(404);
  });
});

describe('hitungPinjamanAktifAnggota (indeks status, id_peminjaman)', () => {
  it('menyaring peminjaman anggota dulu, lalu menghitung detail DIPINJAM pada id tersebut', async () => {
    const { hitungPinjamanAktifAnggota } = await import('../services/peminjaman.service.js');
    db.peminjaman.findMany.mockResolvedValue([{ id_peminjaman: 4 }, { id_peminjaman: 9 }]);
    db.detailPeminjaman.count.mockResolvedValue(2);

    expect(await hitungPinjamanAktifAnggota(db, 3)).toBe(2);
    expect(db.peminjaman.findMany).toHaveBeenCalledWith({
      where: { id_anggota: 3 },
      select: { id_peminjaman: true },
    });
    expect(db.detailPeminjaman.count).toHaveBeenCalledWith({
      where: { status: 'DIPINJAM', id_peminjaman: { in: [4, 9] } },
    });
  });

  it('anggota tanpa riwayat peminjaman -> 0 tanpa menghitung detail', async () => {
    const { hitungPinjamanAktifAnggota } = await import('../services/peminjaman.service.js');
    db.peminjaman.findMany.mockResolvedValue([]);
    db.detailPeminjaman.count.mockClear();
    expect(await hitungPinjamanAktifAnggota(db, 3)).toBe(0);
    expect(db.detailPeminjaman.count).not.toHaveBeenCalled();
  });
});
