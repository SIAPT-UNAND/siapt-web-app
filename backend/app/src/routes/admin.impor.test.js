import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const db = vi.hoisted(() => ({
  pengguna: { findMany: vi.fn(), createMany: vi.fn() },
  role: { findUnique: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('../lib/prisma.js', () => ({ default: db, prisma: db }));

const bcryptMock = vi.hoisted(() => ({ hash: vi.fn() }));
vi.mock('bcryptjs', () => ({ default: bcryptMock }));

const sesi = vi.hoisted(() => ({ user: null }));
vi.mock('../middleware/auth.js', async (importOriginal) => {
  const asli = await importOriginal();
  return {
    requireRole: asli.requireRole,
    requireAuth: (req, res, next) => {
      if (!sesi.user) return res.status(401).json({ success: false, message: 'Silakan login terlebih dahulu.' });
      req.user = sesi.user;
      return next();
    },
  };
});

const { default: app } = await import('../app.js');
const { validasiBarisImpor, BATAS_BARIS_IMPOR } = await import('../controllers/akun.controller.js');

const ANGGOTA = { id_role: 3, nama_role: 'Anggota' };
const ADMIN_LOGIN = { id: 1, nama: 'Admin Demo', pengenal: 'admin01', role: 'Admin' };
const URL = '/api/admin/akun/impor';

/** Mock: findMany pertama = NIM yang sudah ada; findMany kedua = akun yang baru dibuat. */
function aturDb({ sudahAda = [], gagalDibuat = [] } = {}) {
  let dataDibuat = [];
  db.role.findUnique.mockResolvedValue(ANGGOTA);
  db.pengguna.createMany.mockImplementation(async ({ data }) => {
    dataDibuat = data.filter((d) => !gagalDibuat.includes(d.pengenal));
    return { count: dataDibuat.length };
  });
  db.pengguna.findMany.mockImplementation(async ({ where, select }) => {
    if (select) return sudahAda.filter((p) => where.pengenal.in.some((x) => x.toLowerCase() === p.toLowerCase())).map((pengenal) => ({ pengenal }));
    return dataDibuat.map((d, i) => ({ ...d, id_pengguna: 100 + i, role: ANGGOTA }));
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  bcryptMock.hash.mockImplementation(async (teks) => `hash:${teks}`);
  db.$transaction.mockImplementation((fn) => fn(db));
  sesi.user = ADMIN_LOGIN;
});

describe('POST /api/admin/akun/impor', () => {
  it('hanya Admin', async () => {
    sesi.user = null;
    expect((await request(app).post(URL).send({ akun: [] })).status).toBe(401);
    sesi.user = { ...ADMIN_LOGIN, role: 'Pustakawan' };
    expect((await request(app).post(URL).send({ akun: [] })).status).toBe(403);
  });

  it('semua baris valid: dibuat sebagai Anggota aktif, kata sandi awal = NIM (hash bcrypt cost 10)', async () => {
    aturDb();
    const res = await request(app)
      .post(URL)
      .send({ akun: [{ baris: 2, pengenal: ' 2211523001 ', nama: ' Siti Rahma ' }, { baris: 3, pengenal: '2211523002', nama: 'Budi' }] });

    expect(res.status).toBe(201);
    expect(res.body.data.dibuat).toBe(2);
    expect(res.body.data.dilewati).toEqual([]);
    expect(res.body.data.akun[0]).toMatchObject({ pengenal: '2211523001', nama: 'Siti Rahma', role: 'Anggota', status_aktif: true });
    expect(res.body.data.akun[0]).not.toHaveProperty('kata_sandi_hash');
    expect(bcryptMock.hash).toHaveBeenCalledWith('2211523001', 10);
    expect(bcryptMock.hash).toHaveBeenCalledWith('2211523002', 10);
    const { data, skipDuplicates } = db.pengguna.createMany.mock.calls[0][0];
    expect(skipDuplicates).toBe(true);
    expect(data[0]).toMatchObject({ id_role: 3, pengenal: '2211523001', nama: 'Siti Rahma', kata_sandi_hash: 'hash:2211523001', status_aktif: true });
  });

  it('baris bermasalah dilewati dengan nomor baris dan alasannya; baris valid tetap dibuat', async () => {
    aturDb({ sudahAda: ['2211523009'] });
    const res = await request(app)
      .post(URL)
      .send({
        akun: [
          { baris: 2, pengenal: '2211523001', nama: 'Valid Satu' },
          { baris: 3, pengenal: '', nama: 'Tanpa NIM' },
          { baris: 4, pengenal: '2211523005', nama: '' },
          { baris: 5, pengenal: '1234567', nama: 'NIM Pendek' },
          { baris: 6, pengenal: '2211 523', nama: 'Ada Spasi' },
          { baris: 7, pengenal: '2211523001', nama: 'Ganda' },
          { baris: 8, pengenal: '2211523009', nama: 'Sudah Ada' },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.dibuat).toBe(1);
    expect(res.body.data.dilewati.map((d) => [d.baris, d.alasan])).toEqual([
      [3, 'NIM wajib diisi.'],
      [4, 'Nama wajib diisi (2–255 karakter).'],
      [5, 'NIM minimal 8 karakter karena dipakai sebagai kata sandi awal.'],
      [6, 'NIM tidak valid (3–50 karakter: huruf, angka, titik, garis).'],
      [7, 'NIM ganda di file (sama dengan baris 2).'],
      [8, 'NIM sudah terdaftar.'],
    ]);
    expect(bcryptMock.hash).toHaveBeenCalledTimes(1);
  });

  it('NIM yang dibuat Admin lain di saat bersamaan dilaporkan sudah terdaftar (skipDuplicates)', async () => {
    aturDb({ gagalDibuat: ['2211523002'] });
    const res = await request(app)
      .post(URL)
      .send({ akun: [{ baris: 2, pengenal: '2211523001', nama: 'Satu' }, { baris: 3, pengenal: '2211523002', nama: 'Dua' }] });
    expect(res.body.data.dibuat).toBe(1);
    expect(res.body.data.dilewati).toEqual([{ baris: 3, pengenal: '2211523002', nama: 'Dua', alasan: 'NIM sudah terdaftar.' }]);
  });

  it('simpan dan baca ulang dalam satu transaksi; gagal membaca hasil -> error (penyimpanan dibatalkan)', async () => {
    aturDb();
    const res1 = await request(app).post(URL).send({ akun: [{ baris: 2, pengenal: '2211523001', nama: 'Satu' }] });
    expect(res1.status).toBe(201);
    expect(db.$transaction).toHaveBeenCalledTimes(1);

    const konsol = vi.spyOn(console, 'error').mockImplementation(() => {});
    db.$transaction.mockRejectedValueOnce(new Error('koneksi terputus saat membaca hasil'));
    const res2 = await request(app).post(URL).send({ akun: [{ baris: 2, pengenal: '2211523002', nama: 'Dua' }] });
    konsol.mockRestore();
    expect(res2.status).toBe(500);
    expect(res2.body.success).toBe(false);
  });

  it('semua baris dilewati: 200, tidak ada yang ditulis', async () => {
    aturDb({ sudahAda: ['2211523001'] });
    const res = await request(app).post(URL).send({ akun: [{ baris: 2, pengenal: '2211523001', nama: 'Satu' }] });
    expect(res.status).toBe(200);
    expect(res.body.data.dibuat).toBe(0);
    expect(db.pengguna.createMany).not.toHaveBeenCalled();
    expect(bcryptMock.hash).not.toHaveBeenCalled();
  });

  it('body kosong, bukan array, atau melebihi batas -> 400', async () => {
    for (const body of [{}, { akun: [] }, { akun: 'x' }, { akun: Array.from({ length: BATAS_BARIS_IMPOR + 1 }, () => ({})) }]) {
      const res = await request(app).post(URL).send(body);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    }
    expect(db.pengguna.createMany).not.toHaveBeenCalled();
  });
});

describe('validasiBarisImpor', () => {
  it('nomor baris default = indeks + 2 (baris 1 adalah judul kolom); NIM angka diterima', () => {
    const { valid, dilewati } = validasiBarisImpor([{ pengenal: 2211523001, nama: 'Angka' }, null]);
    expect(valid).toEqual([{ baris: 2, pengenal: '2211523001', nama: 'Angka' }]);
    expect(dilewati).toEqual([{ baris: 3, pengenal: '', nama: '', alasan: 'NIM wajib diisi.' }]);
  });

  it('NIM ganda tidak peka huruf besar/kecil', () => {
    const { dilewati } = validasiBarisImpor([
      { baris: 2, pengenal: 'abcdefgh', nama: 'Satu' },
      { baris: 3, pengenal: 'ABCDEFGH', nama: 'Dua' },
    ]);
    expect(dilewati[0]).toMatchObject({ baris: 3, alasan: 'NIM ganda di file (sama dengan baris 2).' });
  });
});
