import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const db = vi.hoisted(() => ({
  pengguna: {
    findUnique: vi.fn(),
  },
  kategori: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
  },
  pengarang: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
  },
  koleksi: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
  },
  koleksiPengarang: {
    deleteMany: vi.fn(),
    create: vi.fn(),
  },
  eksemplar: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
    count: vi.fn(),
  },
  detailPeminjaman: {
    findMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  denda: {
    findMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  koreksiDenda: {
    deleteMany: vi.fn(),
  },
  rincianPembayaran: {
    deleteMany: vi.fn(),
  },
  $queryRaw: vi.fn(),
}));

vi.mock('../lib/prisma.js', () => ({ default: db, prisma: db }));

const { default: app } = await import('../app.js');
const { hapusCacheStatistikKatalog } = await import('./koleksi.controller.js');
const { hapusCacheKategori } = await import('../services/pencarianKoleksi.js');

const baseBookPayload = {
  judul: 'Clean Code',
  pengarang: 'Robert C. Martin',
  kategori: 'Ilmu Komputer',
  penerbit: 'Prentice Hall',
  tahun_terbit: 2008,
  isbn: '9780132350884',
  nomor_panggil: '005.1 MAR c',
  bahasa: 'Inggris',
  deskripsi: 'Panduan kode bersih.',
};

const existingBookWithCopies = {
  id_koleksi: 1,
  kode_koleksi: 'KOL-001',
  id_kategori: 1,
  ...baseBookPayload,
  sampul: null,
  status_aktif: true,
  kategori: { id_kategori: 1, nama_kategori: 'Ilmu Komputer' },
  koleksi_pengarang: [{ urutan: 1, pengarang: { nama_pengarang: 'Robert C. Martin' } }],
  eksemplar: [
    { id_eksemplar: 101, kode_eksemplar: 'EKS-001-A', lokasi_rak: 'RAK-1', status: 'TERSEDIA' },
    { id_eksemplar: 102, kode_eksemplar: 'EKS-001-B', lokasi_rak: 'RAK-1', status: 'TERSEDIA' },
  ],
};

const librarianUser = {
  id_pengguna: 2,
  pengenal: '198805122014042001',
  status_aktif: true,
  role: { nama_role: 'Pustakawan' },
};

const memberUser = {
  id_pengguna: 3,
  pengenal: '2211521001',
  status_aktif: true,
  role: { nama_role: 'Anggota' },
};

beforeEach(() => {
  vi.clearAllMocks();
  hapusCacheStatistikKatalog();
  hapusCacheKategori();
  db.pengguna.findUnique.mockImplementation(async ({ where }) => {
    if (where?.pengenal === librarianUser.pengenal) return librarianUser;
    if (where?.pengenal === memberUser.pengenal) return memberUser;
    return null;
  });
  db.koleksi.findFirst.mockResolvedValue(null);
  db.koleksi.findMany.mockResolvedValue([]);
  db.koleksi.count.mockResolvedValue(0);
  db.kategori.findMany.mockResolvedValue([]);
  db.pengarang.findMany.mockResolvedValue([]);
  db.eksemplar.findMany.mockResolvedValue([]);
  db.eksemplar.count.mockResolvedValue(2);
  db.kategori.findUnique.mockResolvedValue({ id_kategori: 1, nama_kategori: 'Ilmu Komputer' });
  db.pengarang.findFirst.mockResolvedValue({ id_pengarang: 1, nama_pengarang: 'Robert C. Martin' });
  db.koleksiPengarang.deleteMany.mockResolvedValue({ count: 1 });
  db.koleksiPengarang.create.mockResolvedValue({});
  db.koleksi.update.mockResolvedValue(existingBookWithCopies);
  db.koleksi.delete.mockResolvedValue(existingBookWithCopies);
  db.eksemplar.deleteMany.mockResolvedValue({ count: 1 });
  db.eksemplar.update.mockResolvedValue({});
  db.eksemplar.create.mockResolvedValue({ id_eksemplar: 103 });
  db.koleksi.create.mockResolvedValue(existingBookWithCopies);
  db.detailPeminjaman.findMany.mockResolvedValue([]);
  db.$queryRaw.mockResolvedValue([]);
});

describe('Koleksi copy-removal & collection-deletion history preservation', () => {
  it('rejects hard deletion of a copy referenced by circulation records and leaves history untouched', async () => {
    db.koleksi.findUnique.mockResolvedValueOnce(existingBookWithCopies);
    db.detailPeminjaman.findMany.mockResolvedValueOnce([{ id_eksemplar: 101 }]);

    const res = await request(app)
      .put('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        eksemplar: [
          { id_eksemplar: 102, kode_eksemplar: 'EKS-001-B', lokasi_rak: 'RAK-1', status: 'TERSEDIA' },
        ],
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toContain('EKS-001-A');
    expect(db.rincianPembayaran.deleteMany).not.toHaveBeenCalled();
    expect(db.koreksiDenda.deleteMany).not.toHaveBeenCalled();
    expect(db.denda.deleteMany).not.toHaveBeenCalled();
    expect(db.detailPeminjaman.deleteMany).not.toHaveBeenCalled();
    expect(db.eksemplar.deleteMany).not.toHaveBeenCalled();
    expect(db.koleksi.update).not.toHaveBeenCalled();
  });

  it('allows hard deletion of copies that have no circulation history', async () => {
    const updatedBook = {
      ...existingBookWithCopies,
      eksemplar: [
        { id_eksemplar: 101, kode_eksemplar: 'EKS-001-A', lokasi_rak: 'RAK-1', status: 'TERSEDIA' },
      ],
    };
    db.koleksi.findUnique
      .mockResolvedValueOnce(existingBookWithCopies)
      .mockResolvedValueOnce(updatedBook);
    db.detailPeminjaman.findMany.mockResolvedValueOnce([]);

    const res = await request(app)
      .put('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        eksemplar: [
          { id_eksemplar: 101, kode_eksemplar: 'EKS-001-A', lokasi_rak: 'RAK-1', status: 'TERSEDIA' },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(db.detailPeminjaman.findMany).toHaveBeenCalledWith({
      where: { id_eksemplar: { in: [102] } },
      select: { id_eksemplar: true },
      distinct: ['id_eksemplar'],
    });
    expect(db.eksemplar.deleteMany).toHaveBeenCalledWith({
      where: { id_eksemplar: { in: [102] } },
    });
    expect(db.rincianPembayaran.deleteMany).not.toHaveBeenCalled();
    expect(db.koreksiDenda.deleteMany).not.toHaveBeenCalled();
    expect(db.denda.deleteMany).not.toHaveBeenCalled();
    expect(db.detailPeminjaman.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects hard deletion of a collection when any copy has circulation history', async () => {
    db.koleksi.findUnique.mockResolvedValueOnce(existingBookWithCopies);
    db.detailPeminjaman.findMany.mockResolvedValueOnce([{ id_eksemplar: 101 }]);

    const res = await request(app)
      .delete('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toContain('EKS-001-A');
    expect(db.koleksi.delete).not.toHaveBeenCalled();
    expect(db.rincianPembayaran.deleteMany).not.toHaveBeenCalled();
    expect(db.koreksiDenda.deleteMany).not.toHaveBeenCalled();
    expect(db.denda.deleteMany).not.toHaveBeenCalled();
    expect(db.detailPeminjaman.deleteMany).not.toHaveBeenCalled();
  });

  it('hard-deletes a collection when none of its copies have circulation history', async () => {
    db.koleksi.findUnique.mockResolvedValueOnce(existingBookWithCopies);
    db.detailPeminjaman.findMany.mockResolvedValueOnce([]);

    const res = await request(app)
      .delete('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(db.koleksi.delete).toHaveBeenCalledWith({
      where: { id_koleksi: 1 },
    });
    expect(db.rincianPembayaran.deleteMany).not.toHaveBeenCalled();
    expect(db.koreksiDenda.deleteMany).not.toHaveBeenCalled();
    expect(db.denda.deleteMany).not.toHaveBeenCalled();
    expect(db.detailPeminjaman.deleteMany).not.toHaveBeenCalled();
  });
});

describe('Koleksi route authorization', () => {
  it('allows public read access without authentication headers', async () => {
    const resList = await request(app).get('/api/koleksi');
    const resKat = await request(app).get('/api/koleksi/kategori');

    expect(resList.status).toBe(200);
    expect(resKat.status).toBe(200);
  });

  it('rejects unauthenticated requests (401) and non-librarian roles (403) on write routes', async () => {
    const unauthRoutes = [
      await request(app).post('/api/koleksi').send(baseBookPayload),
      await request(app).post('/api/koleksi/import').send({ items: [baseBookPayload] }),
      await request(app).patch('/api/koleksi/1/status').send({ status_aktif: false }),
      await request(app).put('/api/koleksi/1').send(baseBookPayload),
      await request(app).delete('/api/koleksi/1'),
    ];
    for (const res of unauthRoutes) {
      expect(res.status).toBe(401);
    }

    const forbiddenRoutes = [
      await request(app)
        .post('/api/koleksi')
        .set('x-pengenal', memberUser.pengenal)
        .send(baseBookPayload),
      await request(app)
        .post('/api/koleksi/import')
        .set('x-pengenal', memberUser.pengenal)
        .send({ items: [baseBookPayload] }),
      await request(app)
        .patch('/api/koleksi/1/status')
        .set('x-pengenal', memberUser.pengenal)
        .send({ status_aktif: false }),
      await request(app)
        .put('/api/koleksi/1')
        .set('x-pengenal', memberUser.pengenal)
        .send(baseBookPayload),
      await request(app).delete('/api/koleksi/1').set('x-pengenal', memberUser.pengenal),
    ];
    for (const res of forbiddenRoutes) {
      expect(res.status).toBe(403);
    }
  });
});

describe('Koleksi read endpoints (kategori, opsi-form, list, detail)', () => {
  it('GET /api/koleksi/kategori returns sorted categories and forwards errors', async () => {
    db.kategori.findMany.mockResolvedValueOnce([
      { id_kategori: 1, nama_kategori: 'Basis Data' },
      { id_kategori: 2, nama_kategori: 'Ilmu Komputer' },
    ]);

    const res = await request(app).get('/api/koleksi/kategori');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);

    db.kategori.findMany.mockRejectedValueOnce(new Error('DB down'));
    const errRes = await request(app).get('/api/koleksi/kategori');
    expect(errRes.status).toBe(500);
  });

  it('GET /api/koleksi/opsi-form returns form options and computes next_id_koleksi', async () => {
    db.kategori.findMany.mockResolvedValueOnce([{ nama_kategori: 'Ilmu Komputer' }]);
    db.pengarang.findMany.mockResolvedValueOnce([
      { nama_pengarang: 'Robert C. Martin' },
      { nama_pengarang: 'Robert C. Martin' },
    ]);
    db.koleksi.findMany.mockResolvedValueOnce([{ penerbit: 'Informatika' }, { penerbit: 'Andi' }]);
    db.eksemplar.findMany.mockResolvedValueOnce([
      { lokasi_rak: 'RAK-ENG-02' },
      { lokasi_rak: 'RAK-CS-01' },
      { lokasi_rak: '  rak-cs-01  ' },
    ]);
    db.koleksi.findFirst.mockResolvedValueOnce({ id_koleksi: 4 });
    db.$queryRaw.mockResolvedValueOnce([{ nextId: 7 }]);

    const res = await request(app).get('/api/koleksi/opsi-form');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      kategori: ['Ilmu Komputer'],
      pengarang: ['Robert C. Martin'],
      penerbit: ['Andi', 'Informatika'],
      lokasi_rak: ['RAK-CS-01', 'RAK-ENG-02'],
      next_id_koleksi: 7,
    });

    db.kategori.findMany.mockRejectedValueOnce(new Error('Query error'));
    const errRes = await request(app).get('/api/koleksi/opsi-form');
    expect(errRes.status).toBe(500);
  });

  it('GET /api/koleksi/lokasi-rak searches distinct rack locations and handles errors', async () => {
    db.eksemplar.findMany.mockResolvedValueOnce([
      { lokasi_rak: 'RAK-CS-02' },
      { lokasi_rak: 'RAK-CS-01' },
      { lokasi_rak: 'rak-cs-01' },
    ]);

    const res = await request(app).get('/api/koleksi/lokasi-rak?q=RAK-CS');
    expect(res.status).toBe(200);
    expect(db.eksemplar.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [{ lokasi_rak: { not: null } }, { lokasi_rak: { contains: 'RAK-CS' } }],
        },
        select: { lokasi_rak: true },
        distinct: ['lokasi_rak'],
      })
    );
    expect(res.body.data).toEqual(['RAK-CS-01', 'RAK-CS-02']);

    db.eksemplar.findMany.mockRejectedValueOnce(new Error('rak db error'));
    const errRes = await request(app).get('/api/koleksi/lokasi-rak');
    expect(errRes.status).toBe(500);
  });

  it('GET /api/koleksi supports filters across all searchBy modes and pagination', async () => {
    db.koleksi.findMany.mockResolvedValue([existingBookWithCopies]);
    db.koleksi.count.mockResolvedValue(1);
    db.kategori.findMany.mockResolvedValue([{ id_kategori: 1, nama_kategori: 'Ilmu Komputer' }]);
    db.pengarang.findMany.mockResolvedValue([{ id_pengarang: 1 }]);

    const queries = [
      '/api/koleksi',
      '/api/koleksi?kategori=Ilmu%20Komputer&onlyAvailable=true&page=1&limit=10',
      '/api/koleksi?q=Clean&searchBy=judul',
      '/api/koleksi?q=Martin&searchBy=penulis',
      '/api/koleksi?q=978&searchBy=isbn',
      '/api/koleksi?q=Prentice&searchBy=penerbit',
      '/api/koleksi?q=Komputer&searchBy=kategori',
      '/api/koleksi?q=Clean&searchBy=all',
    ];

    for (const url of queries) {
      const res = await request(app).get(url);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data[0]).toMatchObject({
        id_koleksi: 1,
        total_stok: 2,
        stok_tersedia: 2,
      });
    }

    db.koleksi.findMany.mockRejectedValueOnce(new Error('List failure'));
    const errRes = await request(app).get('/api/koleksi');
    expect(errRes.status).toBe(500);

    // Verifikasi batas limit aman (maks 100), sanitasi page negatif, dan statistik global pada meta
    hapusCacheStatistikKatalog();
    db.koleksi.findMany.mockResolvedValueOnce([existingBookWithCopies]);
    db.koleksi.count.mockResolvedValueOnce(1000).mockResolvedValueOnce(2500);
    db.$queryRaw.mockResolvedValueOnce([{ total: 5000n, tersedia: 4200n }]);
    db.eksemplar.count.mockResolvedValueOnce(1800);

    const pagedRes = await request(app).get(
      '/api/koleksi?page=3&limit=9999&q=Algoritma&searchBy=judul&withEksemplarCount=1'
    );
    expect(pagedRes.status).toBe(200);
    expect(db.koleksi.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ skip: 200, take: 100 })
    );
    expect(pagedRes.body.meta).toEqual({
      total: 1000,
      page: 3,
      limit: 100,
      totalPages: 10,
      stats: {
        total_judul: 2500,
        total_eksemplar: 5000,
        stok_tersedia: 4200,
        filtered_eksemplar: 1800,
      },
    });

    // Statistik global disimpan sementara: permintaan berikutnya tidak menghitung ulang,
    // dan tanpa saringan total diambil dari statistik itu.
    const panggilanRaw = db.$queryRaw.mock.calls.length;
    db.koleksi.findMany.mockResolvedValueOnce([]);
    const cachedRes = await request(app).get('/api/koleksi');
    expect(db.$queryRaw.mock.calls.length).toBe(panggilanRaw);
    expect(cachedRes.body.meta).toMatchObject({
      total: 2500,
      totalPages: 167,
      stats: { total_judul: 2500, total_eksemplar: 5000, stok_tersedia: 4200, filtered_eksemplar: 5000 },
    });

    // Verifikasi filter sampul=belum, sampul=sudah, serta filter aktif vs includeInactive
    db.koleksi.findMany.mockResolvedValueOnce([]);
    db.koleksi.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    await request(app).get('/api/koleksi?sampul=belum');
    expect(db.koleksi.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { OR: [{ status_aktif: true }, { status_aktif: null }] },
            { OR: [{ sampul: null }, { sampul: '' }] },
          ],
        },
      })
    );

    db.koleksi.findMany.mockResolvedValueOnce([]);
    db.koleksi.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    await request(app).get('/api/koleksi?sampul=sudah');
    expect(db.koleksi.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { OR: [{ status_aktif: true }, { status_aktif: null }] },
            { AND: [{ sampul: { not: null } }, { sampul: { not: '' } }] },
          ],
        },
      })
    );

    db.koleksi.findMany.mockResolvedValueOnce([]);
    db.koleksi.count.mockResolvedValueOnce(0);
    await request(app).get('/api/koleksi?includeInactive=true');
    expect(db.koleksi.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {},
      })
    );

    db.koleksi.findMany.mockResolvedValueOnce([]);
    db.koleksi.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    await request(app).get('/api/koleksi?includeInactive=true&statusAktif=nonaktif&statusEksemplar=BACA_DITEMPAT');
    expect(db.koleksi.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { status_aktif: false },
            { eksemplar: { some: { status: 'BACA_DITEMPAT' } } },
          ],
        },
      })
    );

    db.koleksi.findMany.mockResolvedValueOnce([]);
    db.koleksi.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    await request(app).get('/api/koleksi?includeInactive=true&statusAktif=aktif&statusEksemplar=TERSEDIA');
    expect(db.koleksi.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { OR: [{ status_aktif: true }, { status_aktif: null }] },
            { eksemplar: { some: { OR: [{ status: 'TERSEDIA' }, { status: null }] } } },
          ],
        },
      })
    );
  });

  it('GET /api/koleksi/:id returns 200 when found, 404 when missing, and 500 on error', async () => {
    db.koleksi.findUnique.mockResolvedValueOnce(existingBookWithCopies);
    const okRes = await request(app).get('/api/koleksi/1');
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.judul).toBe('Clean Code');

    db.koleksi.findUnique.mockResolvedValueOnce(null);
    const notFound = await request(app).get('/api/koleksi/999');
    expect(notFound.status).toBe(404);

    db.koleksi.findUnique.mockRejectedValueOnce(new Error('Lookup fail'));
    const errRes = await request(app).get('/api/koleksi/1');
    expect(errRes.status).toBe(500);
  });
});

describe('Koleksi write validation and CRUD flows', () => {
  it('POST /api/koleksi validates required fields, duplicate ISBN, duplicate copies, and cover limits', async () => {
    const missingRes = await request(app)
      .post('/api/koleksi')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ judul: 'Only Title' });
    expect(missingRes.status).toBe(400);

    db.koleksi.findFirst.mockResolvedValueOnce({
      id_koleksi: 9,
      judul: 'Existing Book',
      kode_koleksi: 'KOL-009',
    });
    const dupIsbnRes = await request(app)
      .post('/api/koleksi')
      .set('x-pengenal', librarianUser.pengenal)
      .send(baseBookPayload);
    expect(dupIsbnRes.status).toBe(400);

    const dupInPayloadRes = await request(app)
      .post('/api/koleksi')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        eksemplar: [
          { kode_eksemplar: 'DUP-1', lokasi_rak: 'R1' },
          { kode_eksemplar: 'dup-1', lokasi_rak: 'R2' },
        ],
      });
    expect(dupInPayloadRes.status).toBe(400);

    db.eksemplar.findMany.mockResolvedValueOnce([{ kode_eksemplar: 'EKS-USED' }]);
    const dupInDbRes = await request(app)
      .post('/api/koleksi')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        eksemplar: [{ kode_eksemplar: 'EKS-USED', lokasi_rak: 'R1' }],
      });
    expect(dupInDbRes.status).toBe(400);

    const badCoverRes = await request(app)
      .post('/api/koleksi')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        sampul: 'data:image/webp;not-base64',
      });
    expect(badCoverRes.status).toBe(400);

    const hugeBase64 = Buffer.alloc(105 * 1024, 65).toString('base64');
    const bigCoverRes = await request(app)
      .post('/api/koleksi')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        sampul: `data:image/webp;base64,${hugeBase64}`,
      });
    expect(bigCoverRes.status).toBe(400);
  });

  it('POST /api/koleksi creates a book with cover upload and multiple authors, then DELETE removes the cover', async () => {
    const tinyWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    let savedCoverPath = null;

    db.kategori.findUnique.mockResolvedValueOnce(null);
    db.kategori.create.mockResolvedValueOnce({ id_kategori: 5, nama_kategori: 'Kategori Baru' });
    db.pengarang.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    db.pengarang.create
      .mockResolvedValueOnce({ id_pengarang: 11, nama_pengarang: 'Penulis Satu' })
      .mockResolvedValueOnce({ id_pengarang: 12, nama_pengarang: 'Penulis Dua' });
    db.koleksi.create.mockImplementationOnce(async ({ data }) => {
      savedCoverPath = data.sampul;
      return {
        ...existingBookWithCopies,
        id_koleksi: 25,
        sampul: data.sampul,
      };
    });
    db.koleksi.findUnique.mockResolvedValueOnce({
      ...existingBookWithCopies,
      id_koleksi: 25,
      sampul: '/upload/temp.webp',
    });

    const createRes = await request(app)
      .post('/api/koleksi')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        pengarang: 'Penulis Satu, Penulis Dua, Penulis Satu',
        kategori: 'Kategori Baru',
        sampul: tinyWebp,
        eksemplar: [{ kode_eksemplar: 'NEW-EKS-1', lokasi_rak: 'Rak Baru' }],
      });

    expect(createRes.status).toBe(201);
    expect(savedCoverPath).toMatch(/^\/upload\/cover-.*\.webp$/);
    expect(db.eksemplar.create).toHaveBeenCalledTimes(1);

    // Cleanup temporary cover file created during test via DELETE /api/koleksi/25
    db.koleksi.findUnique.mockResolvedValueOnce({
      ...existingBookWithCopies,
      id_koleksi: 25,
      sampul: savedCoverPath,
      eksemplar: [],
    });
    const delRes = await request(app)
      .delete('/api/koleksi/25')
      .set('x-pengenal', librarianUser.pengenal);
    expect(delRes.status).toBe(200);
  });

  it('POST /api/koleksi/import validates payload, detects conflicts, and imports grouped items', async () => {
    const emptyRes = await request(app)
      .post('/api/koleksi/import')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ items: [] });
    expect(emptyRes.status).toBe(400);

    const incompleteRes = await request(app)
      .post('/api/koleksi/import')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ items: [{ judul: 'Tanpa Field Lain' }] });
    expect(incompleteRes.status).toBe(400);

    db.koleksi.findMany.mockResolvedValueOnce([
      {
        ...existingBookWithCopies,
        isbn: '978-DB-1',
        eksemplar: [{ id_eksemplar: 1, kode_eksemplar: 'EKS-DB-1' }],
      },
    ]);
    const dbIsbnConflict = await request(app)
      .post('/api/koleksi/import')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        items: [{ ...baseBookPayload, judul: 'Judul Berbeda', isbn: '978-DB-1' }],
      });
    expect(dbIsbnConflict.status).toBe(400);

    db.koleksi.findMany.mockResolvedValueOnce([]);
    const inFileIsbnConflict = await request(app)
      .post('/api/koleksi/import')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        items: [
          { ...baseBookPayload, judul: 'Buku X', isbn: '978-SAME' },
          { ...baseBookPayload, judul: 'Buku Y', isbn: '978-SAME' },
        ],
      });
    expect(inFileIsbnConflict.status).toBe(400);

    db.koleksi.findMany.mockResolvedValueOnce([
      {
        ...existingBookWithCopies,
        eksemplar: [{ id_eksemplar: 1, kode_eksemplar: 'EKS-DB-DUP' }],
      },
    ]);
    const dbEksConflict = await request(app)
      .post('/api/koleksi/import')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        items: [{ ...baseBookPayload, kode_eksemplar: 'EKS-DB-DUP' }],
      });
    expect(dbEksConflict.status).toBe(400);

    db.koleksi.findMany.mockResolvedValueOnce([]);
    const inFileEksConflict = await request(app)
      .post('/api/koleksi/import')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        items: [
          { ...baseBookPayload, isbn: '978-1', eksemplar: [{ kode_eksemplar: 'SAME-EKS' }] },
          { ...baseBookPayload, judul: 'Clean Code 2', isbn: '978-2', kode_eksemplar: 'SAME-EKS' },
        ],
      });
    expect(inFileEksConflict.status).toBe(400);

    db.koleksi.findMany
      .mockResolvedValueOnce([existingBookWithCopies])
      .mockResolvedValueOnce([existingBookWithCopies]);
    db.koleksi.create.mockResolvedValueOnce({ ...existingBookWithCopies, id_koleksi: 88 });
    db.eksemplar.findUnique.mockResolvedValue(null);

    const okImport = await request(app)
      .post('/api/koleksi/import')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        items: [
          { ...baseBookPayload, kode_eksemplar: 'NEW-IMP-1, NEW-IMP-2', lokasi_rak: 'Rak Z' },
          {
            ...baseBookPayload,
            judul: 'Buku Impor Baru',
            isbn: '978-IMPORT-NEW',
            eksemplar: [{ kode_eksemplar: 'NEW-IMP-3', lokasi_rak: 'Rak W' }],
          },
        ],
      });

    expect(okImport.status).toBe(201);
    expect(okImport.body.count).toBe(2);
    expect(db.eksemplar.create).toHaveBeenCalledTimes(3);
  });

  it('PUT /api/koleksi/:id handles 404, 400 validations, rename/add copies, and sampul updates', async () => {
    db.koleksi.findUnique.mockResolvedValueOnce(null);
    const notFound = await request(app)
      .put('/api/koleksi/999')
      .set('x-pengenal', librarianUser.pengenal)
      .send(baseBookPayload);
    expect(notFound.status).toBe(404);

    db.koleksi.findUnique.mockResolvedValueOnce(existingBookWithCopies);
    const missing = await request(app)
      .put('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ judul: 'Only' });
    expect(missing.status).toBe(400);

    db.koleksi.findUnique.mockResolvedValueOnce(existingBookWithCopies);
    db.koleksi.findFirst.mockResolvedValueOnce({
      id_koleksi: 2,
      judul: 'Other',
      kode_koleksi: 'KOL-002',
    });
    const isbnConflict = await request(app)
      .put('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal)
      .send(baseBookPayload);
    expect(isbnConflict.status).toBe(400);

    db.koleksi.findUnique.mockResolvedValueOnce(existingBookWithCopies);
    const dupEksPayload = await request(app)
      .put('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        eksemplar: [{ kode_eksemplar: 'A-1' }, { kode_eksemplar: 'a-1' }],
      });
    expect(dupEksPayload.status).toBe(400);

    db.koleksi.findUnique.mockResolvedValueOnce(existingBookWithCopies);
    db.eksemplar.findMany.mockResolvedValueOnce([{ kode_eksemplar: 'OTHER-BOOK-EKS' }]);
    const otherBookEks = await request(app)
      .put('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        eksemplar: [{ kode_eksemplar: 'OTHER-BOOK-EKS' }],
      });
    expect(otherBookEks.status).toBe(400);

    // Rename copy 101, keep 102, add 103, and clear sampul
    db.koleksi.findUnique
      .mockResolvedValueOnce({ ...existingBookWithCopies, sampul: '/upload/non-existent.webp' })
      .mockResolvedValueOnce(existingBookWithCopies);
    const okUpdate = await request(app)
      .put('/api/koleksi/1')
      .set('x-pengenal', librarianUser.pengenal)
      .send({
        ...baseBookPayload,
        status_aktif: true,
        sampul: '',
        eksemplar: [
          { id_eksemplar: 101, kode_eksemplar: 'EKS-001-RENAMED', lokasi_rak: 'RAK-2', status: 'TERSEDIA' },
          { kode_eksemplar: 'EKS-001-B', lokasi_rak: 'RAK-1', status: 'TERSEDIA' },
          { kode_eksemplar: 'EKS-001-C', lokasi_rak: 'RAK-3', status: 'TERSEDIA' },
        ],
      });
    expect(okUpdate.status).toBe(200);
    expect(db.eksemplar.update).toHaveBeenCalled();
    expect(db.eksemplar.create).toHaveBeenCalled();
  });

  it('PATCH /api/koleksi/:id/status validates boolean status, handles 404, and toggles status_aktif', async () => {
    const invalidRes = await request(app)
      .patch('/api/koleksi/1/status')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ status_aktif: 'tidak' });
    expect(invalidRes.status).toBe(400);

    db.koleksi.findUnique.mockResolvedValueOnce(null);
    const notFoundRes = await request(app)
      .patch('/api/koleksi/999/status')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ status_aktif: false });
    expect(notFoundRes.status).toBe(404);

    db.koleksi.findUnique.mockResolvedValueOnce({ id_koleksi: 1 });
    db.koleksi.update.mockResolvedValueOnce({ ...existingBookWithCopies, status_aktif: false });
    const deactivateRes = await request(app)
      .patch('/api/koleksi/1/status')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ status_aktif: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.status_aktif).toBe(false);
    expect(db.koleksi.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id_koleksi: 1 },
        data: { status_aktif: false },
      })
    );
  });

  it('menghitung ulang statistik katalog setelah koleksi berhasil diubah, bukan setelah gagal', async () => {
    await request(app).get('/api/koleksi');
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);

    await request(app)
      .patch('/api/koleksi/1/status')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ status_aktif: 'tidak' });
    await request(app).get('/api/koleksi');
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);

    db.koleksi.findUnique.mockResolvedValueOnce({ id_koleksi: 1 });
    await request(app)
      .patch('/api/koleksi/1/status')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ status_aktif: false });
    await request(app).get('/api/koleksi');
    expect(db.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('DELETE /api/koleksi/:id returns 404 when collection does not exist', async () => {
    db.koleksi.findUnique.mockResolvedValueOnce(null);
    const res = await request(app)
      .delete('/api/koleksi/404')
      .set('x-pengenal', librarianUser.pengenal);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/koleksi: performa uji beban (COUNT eksemplar, kategori lewat id, FULLTEXT)', () => {
  const buku = (id) => ({ ...existingBookWithCopies, id_koleksi: id });
  const STATISTIK = [{ total: 5000n, tersedia: 4200n }];
  const bentukRespons = (res) => {
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(typeof res.body.meta.total).toBe('number');
    expect(res.body.meta.stats).toEqual(
      expect.objectContaining({ total_judul: expect.any(Number), total_eksemplar: 5000 })
    );
    expect(res.body.meta.stats).toHaveProperty('filtered_eksemplar');
  };

  beforeEach(() => {
    db.$queryRaw.mockResolvedValue(STATISTIK);
    db.kategori.findMany.mockResolvedValue([
      { id_kategori: 1, nama_kategori: 'Ilmu Komputer' },
      { id_kategori: 2, nama_kategori: 'Sistem Informasi' },
    ]);
  });

  it('withEksemplarCount: hanya dihitung bila diminta dan ada saringan', async () => {
    db.koleksi.count.mockResolvedValue(7);
    db.eksemplar.count.mockResolvedValue(21);

    const tanpa = await request(app).get('/api/koleksi?q=Clean&searchBy=judul');
    bentukRespons(tanpa);
    expect(tanpa.body.meta.stats.filtered_eksemplar).toBeNull();
    expect(db.eksemplar.count).not.toHaveBeenCalled();

    const dengan = await request(app).get('/api/koleksi?q=Clean&searchBy=judul&withEksemplarCount=1');
    expect(dengan.body.meta.stats.filtered_eksemplar).toBe(21);
    expect(db.eksemplar.count).toHaveBeenCalledTimes(1);

    // Tanpa saringan: jumlah eksemplar = total global dari cache, tanpa COUNT.
    const semua = await request(app).get('/api/koleksi?withEksemplarCount=1');
    expect(semua.body.meta.stats.filtered_eksemplar).toBe(5000);
    expect(db.eksemplar.count).toHaveBeenCalledTimes(1);
  });

  it('kategori disaring lewat id_kategori (cache); nama tidak dikenal -> kosong, bukan error', async () => {
    db.koleksi.findMany.mockResolvedValue([buku(1)]);
    db.koleksi.count.mockResolvedValue(1);

    const res = await request(app).get('/api/koleksi?kategori=ilmu%20komputer');
    bentukRespons(res);
    expect(db.koleksi.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { AND: [{ OR: [{ status_aktif: true }, { status_aktif: null }] }, { id_kategori: 1 }] },
      })
    );
    await request(app).get('/api/koleksi?kategori=Sistem%20Informasi');
    expect(db.kategori.findMany).toHaveBeenCalledTimes(1);

    db.koleksi.findMany.mockClear();
    const kosong = await request(app).get('/api/koleksi?kategori=Tidak%20Ada&withEksemplarCount=1');
    bentukRespons(kosong);
    expect(kosong.body.data).toEqual([]);
    expect(kosong.body.meta).toMatchObject({ total: 0, totalPages: 1, stats: { filtered_eksemplar: 0 } });
    expect(db.koleksi.findMany).not.toHaveBeenCalled();
  });

  it('searchBy judul/penerbit/isbn/penulis/kategori memakai FULLTEXT, awalan, atau id', async () => {
    db.koleksi.findMany.mockResolvedValue([buku(1)]);
    db.koleksi.count.mockResolvedValue(1);
    db.pengarang.findMany.mockResolvedValue([{ id_pengarang: 4 }, { id_pengarang: 9 }]);
    const kondisiTerakhir = () => db.koleksi.findMany.mock.lastCall[0].where.AND.at(-1);

    bentukRespons(await request(app).get('/api/koleksi?q=algor%20data&searchBy=judul'));
    expect(kondisiTerakhir()).toEqual({ judul: { search: '+algor* +data*' } });

    bentukRespons(await request(app).get('/api/koleksi?q=ab&searchBy=judul'));
    expect(kondisiTerakhir()).toEqual({ judul: { startsWith: 'ab' } });

    bentukRespons(await request(app).get('/api/koleksi?q=Prentice&searchBy=penerbit'));
    expect(kondisiTerakhir()).toEqual({ penerbit: { search: '+prentice*' } });

    bentukRespons(await request(app).get('/api/koleksi?q=978013&searchBy=isbn'));
    expect(kondisiTerakhir()).toEqual({ isbn: { startsWith: '978013' } });

    bentukRespons(await request(app).get('/api/koleksi?q=Martin&searchBy=penulis'));
    expect(db.pengarang.findMany).toHaveBeenLastCalledWith({
      where: { nama_pengarang: { search: '+martin*' } },
      select: { id_pengarang: true },
    });
    expect(kondisiTerakhir()).toEqual({ koleksi_pengarang: { some: { id_pengarang: { in: [4, 9] } } } });

    bentukRespons(await request(app).get('/api/koleksi?q=Si&searchBy=penulis'));
    expect(db.pengarang.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { nama_pengarang: { startsWith: 'Si' } } })
    );

    bentukRespons(await request(app).get('/api/koleksi?q=sistem&searchBy=kategori'));
    expect(kondisiTerakhir()).toEqual({ id_kategori: { in: [2] } });
  });

  it('tidak ada pengarang / kategori yang cocok -> kosong tanpa kueri koleksi', async () => {
    db.koleksi.findMany.mockClear();
    const a = await request(app).get('/api/koleksi?q=Tidakada&searchBy=penulis');
    const b = await request(app).get('/api/koleksi?q=zzz&searchBy=kategori');
    for (const res of [a, b]) {
      bentukRespons(res);
      expect(res.body.meta.total).toBe(0);
      expect(res.body.meta.stats.filtered_eksemplar).toBeNull();
    }
    expect(db.koleksi.findMany).not.toHaveBeenCalled();
  });

  it('mode all: id tiap cabang digabung, unik, menurun; kueri utama hanya id halaman', async () => {
    db.pengarang.findMany.mockResolvedValue([{ id_pengarang: 4 }]);
    db.eksemplar.count.mockResolvedValue(12);
    const idPerCabang = [[{ id_koleksi: 3 }, { id_koleksi: 10 }], [{ id_koleksi: 7 }], [{ id_koleksi: 10 }, { id_koleksi: 1 }], [{ id_koleksi: 5 }]];
    db.koleksi.findMany.mockImplementation(async (arg) => {
      if (arg.select) return idPerCabang.shift() ?? [];
      return arg.where.id_koleksi.in.map(buku);
    });

    const res = await request(app).get(
      '/api/koleksi?q=sistem&searchBy=all&page=2&limit=2&sampul=sudah&withEksemplarCount=1'
    );
    bentukRespons(res);

    const kueriId = db.koleksi.findMany.mock.calls.filter(([arg]) => arg.select);
    expect(kueriId).toHaveLength(4);
    for (const [arg] of kueriId) {
      // Saringan dasar (status aktif, sampul) ikut di tiap kueri id.
      expect(arg.where.AND.slice(0, 2)).toEqual([
        { OR: [{ status_aktif: true }, { status_aktif: null }] },
        { AND: [{ sampul: { not: null } }, { sampul: { not: '' } }] },
      ]);
    }
    expect(kueriId.map(([arg]) => arg.where.AND[2])).toEqual([
      { judul: { search: '+sistem*' } },
      { penerbit: { search: '+sistem*' } },
      { koleksi_pengarang: { some: { id_pengarang: { in: [4] } } } },
      {
        OR: [
          { kode_koleksi: { startsWith: 'sistem' } },
          { isbn: { startsWith: 'sistem' } },
          { nomor_panggil: { startsWith: 'sistem' } },
          { id_kategori: { in: [2] } },
        ],
      },
    ]);

    // Gabungan unik menurun: 10, 7, 5, 3, 1 -> halaman 2 (limit 2) = [5, 3].
    expect(db.koleksi.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { id_koleksi: { in: [5, 3] } } })
    );
    expect(res.body.data.map((b) => b.id_koleksi)).toEqual([5, 3]);
    expect(res.body.meta).toMatchObject({ total: 5, page: 2, totalPages: 3 });
    // Total = jumlah id unik; satu-satunya COUNT koleksi adalah statistik global (total_judul).
    expect(db.koleksi.count).toHaveBeenCalledTimes(1);
    expect(db.koleksi.count.mock.calls[0][0]).toEqual({
      where: { OR: [{ status_aktif: true }, { status_aktif: null }] },
    });
    expect(db.eksemplar.count).toHaveBeenCalledWith({ where: { id_koleksi: { in: [10, 7, 5, 3, 1] } } });
    expect(res.body.meta.stats.filtered_eksemplar).toBe(12);
  });

  it('mode all dengan kata pendek: judul awalan + kolom berindeks; halaman di luar jangkauan kosong', async () => {
    db.koleksi.findMany.mockImplementation(async (arg) => (arg.select ? [{ id_koleksi: 2 }] : []));
    const res = await request(app).get('/api/koleksi?q=LT&page=5');
    bentukRespons(res);
    const kueriId = db.koleksi.findMany.mock.calls.filter(([arg]) => arg.select);
    expect(kueriId.map(([arg]) => arg.where.AND.at(-1))).toEqual([
      { judul: { startsWith: 'LT' } },
      {
        OR: [
          { kode_koleksi: { startsWith: 'LT' } },
          { isbn: { startsWith: 'LT' } },
          { nomor_panggil: { startsWith: 'LT' } },
        ],
      },
    ]);
    expect(db.pengarang.findMany).not.toHaveBeenCalled();
    expect(res.body.data).toEqual([]);
    expect(res.body.meta).toMatchObject({ total: 1, page: 5 });
    expect(res.body.meta.stats.filtered_eksemplar).toBeNull();
  });

  it('jumlah eksemplar gabungan dihitung per potongan 5000 id', async () => {
    const banyak = Array.from({ length: 12000 }, (_, i) => ({ id_koleksi: i + 1 }));
    db.koleksi.findMany.mockImplementation(async (arg) => (arg.select ? banyak : []));
    db.eksemplar.count.mockResolvedValue(100);
    const res = await request(app).get('/api/koleksi?q=data&withEksemplarCount=1');
    expect(res.body.meta.total).toBe(12000);
    expect(db.eksemplar.count).toHaveBeenCalledTimes(3);
    expect(res.body.meta.stats.filtered_eksemplar).toBe(300);
  });

  it('kategori baru dari form tambah koleksi mengosongkan cache kategori', async () => {
    await request(app).get('/api/koleksi?kategori=Ilmu%20Komputer');
    expect(db.kategori.findMany).toHaveBeenCalledTimes(1);
    db.kategori.findUnique.mockResolvedValueOnce(null);
    db.kategori.create.mockResolvedValueOnce({ id_kategori: 9, nama_kategori: 'Kategori Baru' });
    db.koleksi.findUnique.mockResolvedValue(existingBookWithCopies);
    const tambah = await request(app)
      .post('/api/koleksi')
      .set('x-pengenal', librarianUser.pengenal)
      .send({ ...baseBookPayload, kategori: 'Kategori Baru' });
    expect(tambah.status).toBe(201);
    expect(db.kategori.create).toHaveBeenCalledTimes(1);
    await request(app).get('/api/koleksi?kategori=Ilmu%20Komputer');
    expect(db.kategori.findMany).toHaveBeenCalledTimes(2);
  });
});
