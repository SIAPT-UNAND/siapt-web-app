import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const db = vi.hoisted(() => ({
  pengguna: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
}));
vi.mock('../lib/prisma.js', () => ({ default: db, prisma: db }));

const bcryptMock = vi.hoisted(() => ({ hash: vi.fn(), compare: vi.fn() }));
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

const ANGGOTA = { id: 12, nama: 'Rafi', pengenal: '2311523041', role: 'Anggota' };
const akunDb = (tambahan = {}) => ({
  id_pengguna: 12,
  id_role: 3,
  pengenal: '2311523041',
  nama: 'Rafi',
  kata_sandi_hash: '$2b$10$hashLama',
  status_aktif: true,
  alasan_nonaktif: null,
  dibuat_pada: new Date('2026-11-21T04:10:00Z'),
  role: { id_role: 3, nama_role: 'Anggota' },
  ...tambahan,
});

beforeEach(() => {
  vi.resetAllMocks();
  sesi.user = ANGGOTA;
  db.pengguna.findUnique.mockResolvedValue(akunDb());
  db.pengguna.update.mockImplementation(async ({ data }) => akunDb(data));
  db.pengguna.updateMany.mockResolvedValue({ count: 1 });
  bcryptMock.hash.mockResolvedValue('$2b$10$hashBaru');
});

describe('GET /api/profil', () => {
  it('harus login', async () => {
    sesi.user = null;
    expect((await request(app).get('/api/profil')).status).toBe(401);
  });

  it('mengembalikan akun sendiri (dari sesi) tanpa hash kata sandi, untuk peran apa pun', async () => {
    for (const role of ['Anggota', 'Pustakawan', 'Pengelola', 'Admin']) {
      sesi.user = { ...ANGGOTA, role };
      const res = await request(app).get('/api/profil');
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id_pengguna: 12, pengenal: '2311523041', nama: 'Rafi', role: 'Anggota' });
      expect(res.body.data).not.toHaveProperty('kata_sandi_hash');
    }
    expect(db.pengguna.findUnique).toHaveBeenCalledWith({ where: { id_pengguna: 12 }, include: { role: true } });
  });
});

describe('PATCH /api/profil', () => {
  it('mengubah nama sendiri (dirapikan)', async () => {
    const res = await request(app).patch('/api/profil').send({ nama: '  Rafi Yandra  ' });
    expect(res.status).toBe(200);
    expect(res.body.data.nama).toBe('Rafi Yandra');
    expect(db.pengguna.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id_pengguna: 12 }, data: { nama: 'Rafi Yandra' } }));
  });

  it('menolak nama kosong dan kolom selain nama (pengenal, role, status, id)', async () => {
    expect((await request(app).patch('/api/profil').send({ nama: ' ' })).status).toBe(400);
    for (const body of [{ nama: 'Rafi', pengenal: 'baru123' }, { role: 'Admin' }, { status_aktif: false }, { id_pengguna: 1, nama: 'X Y' }]) {
      const res = await request(app).patch('/api/profil').send(body);
      expect(res.status).toBe(400);
    }
    expect(db.pengguna.update).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/profil/kata-sandi', () => {
  const URL = '/api/profil/kata-sandi';

  it('kata sandi lama benar: disimpan sebagai hash bcrypt cost 10', async () => {
    bcryptMock.compare.mockResolvedValue(true);
    const res = await request(app).patch(URL).send({ kata_sandi_lama: '2311523041', kata_sandi_baru: 'SandiBaru123' });
    expect(res.status).toBe(200);
    expect(bcryptMock.compare).toHaveBeenCalledWith('2311523041', '$2b$10$hashLama');
    expect(bcryptMock.hash).toHaveBeenCalledWith('SandiBaru123', 10);
    // Ditulis hanya jika hash masih sama dengan yang dicek (tidak menimpa reset Admin yang lebih baru)
    expect(db.pengguna.updateMany).toHaveBeenCalledWith({
      where: { id_pengguna: 12, kata_sandi_hash: '$2b$10$hashLama' },
      data: { kata_sandi_hash: '$2b$10$hashBaru' },
    });
    expect(JSON.stringify(res.body)).not.toContain('SandiBaru123');
  });

  it('kata sandi berubah di tempat lain di sela proses -> 409, tidak menimpa', async () => {
    bcryptMock.compare.mockResolvedValue(true);
    db.pengguna.updateMany.mockResolvedValue({ count: 0 });
    const res = await request(app).patch(URL).send({ kata_sandi_lama: '2311523041', kata_sandi_baru: 'SandiBaru123' });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/baru saja diubah/);
  });

  it('kata sandi lama salah -> 400, tidak ada yang disimpan', async () => {
    bcryptMock.compare.mockResolvedValue(false);
    const res = await request(app).patch(URL).send({ kata_sandi_lama: 'salah', kata_sandi_baru: 'SandiBaru123' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Kata sandi lama salah.');
    expect(db.pengguna.updateMany).not.toHaveBeenCalled();
  });

  it('validasi: lama kosong, baru < 8, baru = lama, baru = NIM', async () => {
    bcryptMock.compare.mockResolvedValue(true);
    const kasus = [
      [{ kata_sandi_baru: 'SandiBaru123' }, 'Kata sandi lama wajib diisi.'],
      [{ kata_sandi_lama: 'lama12345', kata_sandi_baru: 'pendek' }, 'Kata sandi minimal 8 karakter.'],
      [{ kata_sandi_lama: 'SamaSaja123', kata_sandi_baru: 'SamaSaja123' }, 'Kata sandi baru harus berbeda dari kata sandi lama.'],
      [{ kata_sandi_lama: 'lama12345', kata_sandi_baru: '2311523041' }, 'Kata sandi baru tidak boleh sama dengan NIM/pengenal.'],
    ];
    for (const [body, pesan] of kasus) {
      const res = await request(app).patch(URL).send(body);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(pesan);
    }
    expect(db.pengguna.updateMany).not.toHaveBeenCalled();
  });

  it('dibatasi 10 percobaan per 15 menit per akun', async () => {
    sesi.user = { ...ANGGOTA, id: 77 };
    bcryptMock.compare.mockResolvedValue(false);
    const status = [];
    for (let i = 0; i < 11; i += 1) {
      status.push((await request(app).patch(URL).send({ kata_sandi_lama: 'salah', kata_sandi_baru: 'SandiBaru123' })).status);
    }
    expect(status.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(status[10]).toBe(429);
  });
});
