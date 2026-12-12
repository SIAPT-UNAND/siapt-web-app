import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import { headerBypass, resetPengenalSementara } from './services/apiClient.js';
import BerandaKoleksi from './pages/anggota/BerandaKoleksi.jsx';
import DaftarKoleksi from './pages/pustakawan/DaftarKoleksi.jsx';

// Sesi login dipalsukan: tiap test menentukan siapa yang sedang login
const sesi = vi.hoisted(() => ({ user: null, loading: false }));

vi.mock('./hooks/useSession.js', async () => {
  const { useState } = await import('react');
  function useSessionPalsu() {
    const [user, setUser] = useState(sesi.user);
    return {
      user,
      loading: sesi.loading,
      // Login lewat form: masuk sebagai pengenal yang diketik, dengan peran yang sama seperti sesi awal
      login: async (pengenal) => {
        const akun = { id: 2, nama: pengenal, pengenal, role: sesi.user?.role ?? 'Admin' };
        setUser(akun);
        return akun;
      },
      logout: async () => setUser(null),
    };
  }
  return { default: useSessionPalsu };
});

function loginSebagai(role, nama = `${role} Penguji`, pengenal = 'UJI-001') {
  sesi.user = { id: 1, nama, pengenal, role };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  resetPengenalSementara();
  sesi.user = null;
  sesi.loading = false;
});

const sampleCollections = [
  {
    id_koleksi: 1,
    kode_koleksi: 'KOL-CS-001',
    judul: 'Clean Code',
    pengarang: 'Robert C. Martin',
    penerbit: 'Prentice Hall',
    tahun_terbit: 2008,
    isbn: '9780132350884',
    nomor_panggil: '005.1 MAR c',
    kategori: 'Ilmu Komputer',
    lokasi_rak: 'RAK-CS-01',
    stok_tersedia: 2,
    total_stok: 2,
    eksemplar: [
      { id_eksemplar: 101, kode_eksemplar: 'EKS-001-A', lokasi_rak: 'RAK-CS-01', status: 'TERSEDIA' },
      { id_eksemplar: 102, kode_eksemplar: 'EKS-001-B', lokasi_rak: 'RAK-CS-01', status: 'TERSEDIA' },
    ],
  },
  {
    id_koleksi: 2,
    kode_koleksi: 'KOL-LIT-002',
    judul: 'Bumi Manusia',
    pengarang: 'Pramoedya Ananta Toer',
    penerbit: 'Lentera Dipantara',
    tahun_terbit: 2005,
    isbn: '9789799731234',
    nomor_panggil: '899.221 TOE b',
    kategori: 'Sastra & Humaniora',
    lokasi_rak: 'RAK-LIT-01',
    stok_tersedia: 1,
    total_stok: 1,
    eksemplar: [
      { id_eksemplar: 201, kode_eksemplar: 'EKS-002-A', lokasi_rak: 'RAK-LIT-01', status: 'TERSEDIA' },
    ],
  },
];

function clickButton(name, scope = screen) {
  fireEvent.click(scope.getByRole('button', { name }));
}

function changeValue(input, value) {
  fireEvent.change(input, { target: { value } });
}

function createKoleksiFetchMock(initialBooks = sampleCollections) {
  let dbBooks = initialBooks.map((b) => ({ ...b }));
  let nextId = Math.max(0, ...dbBooks.map((b) => b.id_koleksi || 0)) + 1;

  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
    const urlStr = String(url);
    const method = (options.method || 'GET').toUpperCase();

    if (urlStr.includes('/api/koleksi/opsi-form')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            kategori: ['Ilmu Komputer', 'Sastra & Humaniora'],
            pengarang: ['Robert C. Martin', 'Pramoedya Ananta Toer'],
            penerbit: ['Prentice Hall', 'Lentera Dipantara'],
            lokasi_rak: ['RAK-CS-01', 'RAK-SAS-02'],
            next_id_koleksi: nextId,
          },
        }),
      };
    }

    if (urlStr.includes('/api/koleksi/lokasi-rak')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: ['RAK-CS-01', 'RAK-SAS-02'],
        }),
      };
    }

    if (urlStr.match(/\/api\/koleksi\/\d+\/status$/) && method === 'PATCH') {
      const parts = urlStr.split('/');
      const id = Number(parts[parts.length - 2]);
      const body = JSON.parse(options.body || '{}');
      dbBooks = dbBooks.map((b) =>
        b.id_koleksi === id ? { ...b, status_aktif: Boolean(body.status_aktif), id_koleksi: id } : b
      );
      const updated = dbBooks.find((b) => b.id_koleksi === id);
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: updated }),
      };
    }

    if (urlStr.match(/\/api\/koleksi\/\d+$/) && method === 'PUT') {
      const id = Number(urlStr.split('/').pop());
      const body = JSON.parse(options.body || '{}');
      dbBooks = dbBooks.map((b) => (b.id_koleksi === id ? { ...b, ...body, id_koleksi: id } : b));
      const updated = dbBooks.find((b) => b.id_koleksi === id);
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: updated }),
      };
    }

    if (urlStr.match(/\/api\/koleksi\/\d+$/) && method === 'DELETE') {
      const id = Number(urlStr.split('/').pop());
      dbBooks = dbBooks.filter((b) => b.id_koleksi !== id);
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { id_koleksi: id } }),
      };
    }

    if (urlStr.includes('/api/koleksi') && method === 'POST') {
      const body = JSON.parse(options.body || '{}');
      const created = {
        ...body,
        id_koleksi: nextId++,
        kode_koleksi: `KOL-00${nextId}`,
        total_stok: Array.isArray(body.eksemplar) ? body.eksemplar.length : 0,
        stok_tersedia: Array.isArray(body.eksemplar) ? body.eksemplar.length : 0,
      };
      dbBooks = [created, ...dbBooks];
      return {
        ok: true,
        status: 201,
        json: async () => ({ success: true, data: created }),
      };
    }

    if (urlStr.includes('/api/koleksi')) {
      const parsedUrl = new URL(urlStr, 'http://localhost');
      const page = Math.max(1, parseInt(parsedUrl.searchParams.get('page') || '1', 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(parsedUrl.searchParams.get('limit') || '15', 10) || 15));
      const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
      const searchBy = parsedUrl.searchParams.get('searchBy') || 'all';
      const kategori = parsedUrl.searchParams.get('kategori') || '';
      const onlyAvailable = parsedUrl.searchParams.get('onlyAvailable') === 'true';
      const sampul = (parsedUrl.searchParams.get('sampul') || '').toLowerCase();
      const statusAktif = (parsedUrl.searchParams.get('statusAktif') || '').toLowerCase();
      const statusEksemplar = (parsedUrl.searchParams.get('statusEksemplar') || '').toUpperCase();
      const includeInactive = parsedUrl.searchParams.get('includeInactive') === 'true';

      const baseBooks = includeInactive
        ? dbBooks
        : dbBooks.filter((item) => item.status_aktif !== false);
      const sortedAll = [...baseBooks].sort((a, b) => (b.id_koleksi || 0) - (a.id_koleksi || 0));
      const filtered = sortedAll.filter((item) => {
        if (kategori && kategori !== 'Semua' && item.kategori !== kategori) return false;
        if (onlyAvailable && !(item.stok_tersedia > 0)) return false;
        if (statusAktif === 'aktif' && item.status_aktif === false) return false;
        if (statusAktif === 'nonaktif' && item.status_aktif !== false) return false;
        if (statusEksemplar && statusEksemplar !== 'SEMUA') {
          const eksList = Array.isArray(item.eksemplar) ? item.eksemplar : [];
          if (!eksList.some((e) => (e.status || 'TERSEDIA').toUpperCase() === statusEksemplar)) {
            return false;
          }
        }
        const hasCover = Boolean(String(item.sampul || '').trim());
        if (sampul === 'belum' && hasCover) return false;
        if (sampul === 'sudah' && !hasCover) return false;
        if (!q) return true;
        if (searchBy === 'judul') return Boolean(item.judul?.toLowerCase().includes(q));
        if (searchBy === 'penulis') return Boolean(item.pengarang?.toLowerCase().includes(q));
        if (searchBy === 'isbn') return Boolean(item.isbn?.toLowerCase().includes(q));
        if (searchBy === 'penerbit') return Boolean(item.penerbit?.toLowerCase().includes(q));
        if (searchBy === 'kategori') return Boolean(item.kategori?.toLowerCase().includes(q));
        return Boolean(
          item.judul?.toLowerCase().includes(q) ||
            item.pengarang?.toLowerCase().includes(q) ||
            item.isbn?.toLowerCase().includes(q) ||
            item.penerbit?.toLowerCase().includes(q) ||
            item.kategori?.toLowerCase().includes(q) ||
            item.kode_koleksi?.toLowerCase().includes(q) ||
            item.nomor_panggil?.toLowerCase().includes(q)
        );
      });

      const start = (page - 1) * limit;
      const sliced = filtered.slice(start, start + limit);
      const totalEks = baseBooks.reduce((s, b) => s + (b.total_stok || 0), 0);
      const stokTersedia = baseBooks.reduce((s, b) => s + (b.stok_tersedia || 0), 0);
      const filteredEks = filtered.reduce((s, b) => s + (b.total_stok || 0), 0);

      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          meta: {
            total: filtered.length,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
            stats: {
              total_judul: baseBooks.length,
              total_eksemplar: totalEks,
              stok_tersedia: stokTersedia,
              filtered_eksemplar: filteredEks,
            },
          },
          data: sliced,
        }),
      };
    }

    return {
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: [] }),
    };
  });
}

/**
 * API tiruan untuk modul Admin (Kelola Akun memakai /api/admin/akun).
 * Permintaan lain diteruskan ke tiruan koleksi di atas.
 */
function createAdminFetchMock() {
  const spy = createKoleksiFetchMock();
  const lanjutkan = spy.getMockImplementation();
  const akun = [
    {
      id_pengguna: 1,
      pengenal: 'ADM-001',
      nama: 'Administrator',
      role: 'Admin',
      status_aktif: true,
      alasan_nonaktif: null,
      dibuat_pada: '2026-11-01T00:00:00.000Z',
    },
  ];
  let idBerikutnya = 2;
  const parameter = [
    {
      kunci_parameter: 'durasi_pinjam_hari',
      label: 'Durasi peminjaman',
      deskripsi: 'Jumlah hari sampai jatuh tempo.',
      nilai: '7',
      tipe_data: 'number',
      satuan: 'hari',
      nilai_min: '1',
      nilai_maks: '30',
      wajib: true,
    },
  ];
  const riwayat = [];
  const berhasil = (data, status = 200) => ({ ok: true, status, json: async () => ({ success: true, data }) });

  spy.mockImplementation(async (url, options = {}) => {
    const urlStr = String(url);
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};

    if (urlStr.startsWith('/api/admin/akun') && method === 'GET') {
      return berhasil({ items: akun, total: akun.length, halaman: 1, per_halaman: 10 });
    }
    if (urlStr === '/api/admin/akun' && method === 'POST') {
      const baru = {
        id_pengguna: idBerikutnya++,
        pengenal: body.pengenal,
        nama: body.nama,
        role: body.role,
        status_aktif: true,
        alasan_nonaktif: null,
        dibuat_pada: '2026-11-27T00:00:00.000Z',
      };
      akun.unshift(baru);
      return berhasil(baru, 201);
    }
    const status = urlStr.match(/^\/api\/admin\/akun\/(\d+)\/status$/);
    if (status && method === 'PATCH') {
      const target = akun.find((a) => a.id_pengguna === Number(status[1]));
      target.status_aktif = body.status_aktif;
      target.alasan_nonaktif = body.status_aktif ? null : body.alasan;
      return berhasil(target);
    }
    if (urlStr.startsWith('/api/admin/konfigurasi/riwayat')) {
      return berhasil(riwayat);
    }
    if (urlStr === '/api/admin/konfigurasi' && method === 'GET') {
      return berhasil(parameter);
    }
    const ubahNilai = urlStr.match(/^\/api\/admin\/konfigurasi\/([a-z_]+)$/);
    if (ubahNilai && method === 'PATCH') {
      const target = parameter.find((p) => p.kunci_parameter === ubahNilai[1]);
      riwayat.unshift({
        id_log: riwayat.length + 1,
        kunci_parameter: target.kunci_parameter,
        label: target.label,
        nilai_lama: target.nilai,
        nilai_baru: String(body.nilai),
        waktu: '2026-11-27T03:00:00.000Z',
        pengubah: { id_pengguna: 1, nama: 'Administrator', pengenal: 'ADM-001' },
      });
      target.nilai = String(body.nilai);
      return berhasil({ parameter: target, berubah: true });
    }
    return lanjutkan(url, options);
  });
  return spy;
}

describe('App', () => {
  it('renders the application name', () => {
    createKoleksiFetchMock([]);

    render(<App />);

    expect(screen.getByText('SIAPT UNAND')).toBeInTheDocument();
  });

  it('menampilkan landing page dengan card Login dan Katalog Buku serta navigasi publik tanpa login', async () => {
    createKoleksiFetchMock(sampleCollections);

    render(<App />);

    expect(screen.getByText(/Selamat Datang di/i)).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Login' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Katalog Buku' })).toBeVisible();

    // Masuk ke Katalog Buku publik tanpa login
    clickButton(/Buka Katalog Buku/i);
    expect(await screen.findByRole('heading', { level: 3, name: 'Clean Code' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Pinjam Mandiri/i })).not.toBeInTheDocument();

    // Kembali ke Beranda lalu ke halaman Login, lalu kembali lagi ke Beranda
    clickButton(/Beranda/i);
    expect(screen.getByText(/Selamat Datang di/i)).toBeVisible();

    clickButton(/Masuk ke Halaman Login/i);
    expect(screen.getByRole('button', { name: 'Masuk' })).toBeVisible();

    clickButton(/Kembali ke Beranda/i);
    expect(screen.getByText(/Selamat Datang di/i)).toBeVisible();
  }, 15000);

  it('menampilkan status memuat saat sesi sedang dicek', () => {
    createKoleksiFetchMock([]);
    sesi.loading = true;
    render(<App />);
    expect(screen.getByText('Memuat…')).toBeVisible();
  });

  it('membuka sidebar dan mengakhiri sesi dari navbar', async () => {
    createKoleksiFetchMock();
    loginSebagai('Admin', 'Admin Perpustakaan');
    render(<App />);
    expect(screen.getByText('Admin Perpustakaan')).toBeVisible();

    const sidebar = screen.getByRole('complementary', { name: 'Navigasi utama' });
    clickButton('Buka menu navigasi');
    expect(sidebar).toHaveClass('open');
    expect(screen.getByRole('button', { name: 'Tutup menu navigasi' })).toHaveAttribute('aria-expanded', 'true');
    clickButton('Tutup Menu', within(sidebar));
    expect(sidebar).not.toHaveClass('open');
    clickButton('Buka menu navigasi');
    clickButton('Kelola akun');
    expect(sidebar).not.toHaveClass('open');
    clickButton('Keluar');
    expect(await screen.findByRole('button', { name: 'Masuk' })).toBeVisible();
  }, 15000);

  describe('identitas sesi saat Admin mengubah akunnya sendiri', () => {
    /** PATCH /api/admin/akun/1 ditahan sampai `selesaikan()` dipanggil. */
    function siapkanSimpanTertunda() {
      const spy = createAdminFetchMock();
      const lanjutkan = spy.getMockImplementation();
      let selesaikan;
      const tertunda = new Promise((r) => {
        selesaikan = r;
      });
      spy.mockImplementation(async (url, options = {}) => {
        if (String(url) === '/api/admin/akun/1' && options.method === 'PATCH') {
          const body = JSON.parse(options.body);
          await tertunda;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { id_pengguna: 1, role: 'Admin', status_aktif: true, alasan_nonaktif: null, ...body },
            }),
          };
        }
        return lanjutkan(url, options);
      });
      return { spy, selesaikan: () => selesaikan() };
    }

    const headerTerakhir = (spy, awalan) =>
      spy.mock.calls.filter(([u]) => String(u).startsWith(awalan)).at(-1)?.[1]?.headers?.['x-pengenal'];

    /** Sesi Admin ADM-001 (dari useSession tiruan), lalu tampilkan App. */
    function renderSebagaiAdmin() {
      loginSebagai('Admin', 'Administrator', 'ADM-001');
      render(<App />);
    }

    async function keluar() {
      clickButton('Keluar');
      await screen.findByRole('button', { name: 'Masuk' });
    }

    async function masukLewatForm(pengenal) {
      changeValue(screen.getByLabelText(/nomor pengenal/i), pengenal);
      changeValue(screen.getByLabelText('Kata sandi'), 'contoh');
      clickButton('Masuk');
      await screen.findByRole('button', { name: 'Kelola akun' });
    }

    async function ubahPengenalSendiri() {
      clickButton('Kelola akun');
      fireEvent.click(await screen.findByRole('button', { name: 'Ubah ADM-001' }));
      const dialog = within(screen.getByRole('dialog'));
      changeValue(dialog.getByLabelText('Pengenal *'), 'ADM-BARU');
      clickButton('Simpan perubahan', dialog);
    }

    afterEach(() => vi.unstubAllEnvs());

    const bypassAktif = { VITE_AUTH_SEMENTARA: 'true' };
    const tungguPatchSelesai = async (spy) => {
      await waitFor(() => expect(spy.mock.calls.some(([u, o]) => u === '/api/admin/akun/1' && o?.method === 'PATCH')).toBe(true));
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
    };

    it('selesai setelah logout: tetap di halaman login dan identitas tidak terpasang lagi', async () => {
      const { spy, selesaikan } = siapkanSimpanTertunda();
      renderSebagaiAdmin();
      await ubahPengenalSendiri();

      await keluar();
      selesaikan();
      await tungguPatchSelesai(spy);

      expect(screen.getByRole('button', { name: 'Masuk' })).toBeVisible();
      expect(headerBypass(bypassAktif)).toEqual({});
    }, 15000);

    it('selesai setelah login akun lain: identitas sesi baru tidak tertimpa', async () => {
      const { spy, selesaikan } = siapkanSimpanTertunda();
      renderSebagaiAdmin();
      await ubahPengenalSendiri();

      await keluar();
      await masukLewatForm('ADM-002');
      selesaikan();
      await tungguPatchSelesai(spy);

      expect(headerBypass(bypassAktif)).toEqual({ 'x-pengenal': 'ADM-002' });
      expect(screen.queryByText('ADM-BARU')).not.toBeInTheDocument();
    }, 15000);

    it('modal yang dibuka sebelum pengenal berganti tetap memperbarui identitas sesi', async () => {
      const { selesaikan } = siapkanSimpanTertunda();
      renderSebagaiAdmin();
      await ubahPengenalSendiri(); // ADM-001 -> ADM-BARU, masih tertunda

      // Tutup modal, buka lagi dari baris yang masih berpengenal ADM-001
      clickButton('Tutup Modal');
      clickButton('Ubah ADM-001');
      selesaikan();
      await waitFor(() => expect(headerBypass(bypassAktif)).toEqual({ 'x-pengenal': 'ADM-BARU' }));

      const dialog = within(screen.getByRole('dialog'));
      changeValue(dialog.getByLabelText('Pengenal *'), 'ADM-KEDUA');
      clickButton('Simpan perubahan', dialog);
      await waitFor(() => expect(headerBypass(bypassAktif)).toEqual({ 'x-pengenal': 'ADM-KEDUA' }));
    }, 15000);

    const jumlahPatch = (spy) =>
      spy.mock.calls.filter(([u, o]) => u === '/api/admin/akun/1' && o?.method === 'PATCH').length;

    it('pengaman simpan ganda berlaku sepanjang sesi, walau halaman Kelola Akun ditutup', async () => {
      const { spy, selesaikan } = siapkanSimpanTertunda();
      renderSebagaiAdmin();
      await ubahPengenalSendiri(); // ADM-001 -> ADM-BARU, masih tertunda

      // Pindah menu (KelolaAkun dilepas), lalu kembali dan simpan lagi
      clickButton('Tutup Modal');
      clickButton('Konfigurasi sistem');
      clickButton('Kelola akun');
      fireEvent.click(await screen.findByRole('button', { name: 'Ubah ADM-001' }));
      let dialog = within(screen.getByRole('dialog'));
      changeValue(dialog.getByLabelText('Pengenal *'), 'ADM-KEDUA');
      clickButton('Simpan perubahan', dialog);
      expect(await screen.findByText(/Perubahan akunmu sebelumnya masih diproses/)).toBeInTheDocument();
      expect(jumlahPatch(spy)).toBe(1);

      // Penyimpanan pertama selesai: identitas mengikuti hasilnya, dan simpan berikutnya boleh jalan
      selesaikan();
      await waitFor(() => expect(headerBypass(bypassAktif)).toEqual({ 'x-pengenal': 'ADM-BARU' }));
      dialog = within(screen.getByRole('dialog'));
      clickButton('Simpan perubahan', dialog);
      await waitFor(() => expect(headerBypass(bypassAktif)).toEqual({ 'x-pengenal': 'ADM-KEDUA' }));
      expect(jumlahPatch(spy)).toBe(2);
    }, 15000);

    it('simpan akun sendiri yang gagal melepas kunci sesi', async () => {
      const spy = createAdminFetchMock();
      const lanjutkan = spy.getMockImplementation();
      let gagalSekali = true;
      spy.mockImplementation(async (url, options = {}) => {
        if (String(url) === '/api/admin/akun/1' && options.method === 'PATCH') {
          if (gagalSekali) {
            gagalSekali = false;
            return { ok: false, status: 409, json: async () => ({ success: false, message: 'Pengenal sudah digunakan.' }) };
          }
          const body = JSON.parse(options.body);
          return { ok: true, status: 200, json: async () => ({ success: true, data: { id_pengguna: 1, role: 'Admin', ...body } }) };
        }
        return lanjutkan(url, options);
      });
      renderSebagaiAdmin();
      await ubahPengenalSendiri();
      expect(await screen.findByText('Pengenal sudah digunakan.')).toBeInTheDocument();

      clickButton('Simpan perubahan', within(screen.getByRole('dialog')));
      await waitFor(() => expect(headerBypass(bypassAktif)).toEqual({ 'x-pengenal': 'ADM-BARU' }));
    }, 15000);

    it('logout melepas kunci: sesi baru bisa menyimpan, balasan sesi lama diabaikan', async () => {
      const { spy, selesaikan } = siapkanSimpanTertunda();
      renderSebagaiAdmin();
      await ubahPengenalSendiri(); // sesi lama, tertunda

      await keluar();
      await masukLewatForm('ADM-001');
      clickButton('Kelola akun');
      fireEvent.click(await screen.findByRole('button', { name: 'Ubah ADM-001' }));
      const dialog = within(screen.getByRole('dialog'));
      changeValue(dialog.getByLabelText('Pengenal *'), 'ADM-KEDUA');
      clickButton('Simpan perubahan', dialog);
      await waitFor(() => expect(jumlahPatch(spy)).toBe(2));

      selesaikan();
      await waitFor(() => expect(headerBypass(bypassAktif)).toEqual({ 'x-pengenal': 'ADM-KEDUA' }));
      await tungguPatchSelesai(spy);
      expect(headerBypass(bypassAktif)).toEqual({ 'x-pengenal': 'ADM-KEDUA' });
    }, 15000);

    it('selesai saat sesi masih aktif: identitas ikut diperbarui', async () => {
      vi.stubEnv('VITE_AUTH_SEMENTARA', 'true');
      const { spy, selesaikan } = siapkanSimpanTertunda();
      renderSebagaiAdmin();
      await ubahPengenalSendiri();
      expect(headerTerakhir(spy, '/api/admin/akun')).toBe('ADM-001');

      selesaikan();
      // Daftar dimuat ulang setelah simpan, kini dengan pengenal yang baru
      await waitFor(() => expect(headerTerakhir(spy, '/api/admin/akun')).toBe('ADM-BARU'));
      expect(screen.queryByRole('button', { name: 'Masuk' })).not.toBeInTheDocument();
    }, 15000);
  });

  it('menambah pengguna, mengubah statusnya, dan menyimpan konfigurasi', async () => {
    createAdminFetchMock();
    loginSebagai('Admin', 'Administrator', 'ADM-001');
    render(<App />);
    clickButton('Kelola akun');
    await screen.findByText('ADM-001');

    // Kelola Akun memakai API (UC-13): tambah akun staf; kata sandi awal diisi manual
    clickButton('Tambah pengguna');
    let dialog = within(screen.getByRole('dialog'));
    changeValue(dialog.getByLabelText('Peran *'), 'Pustakawan');
    changeValue(dialog.getByLabelText('Pengenal (NIM / NIP / username) *'), '1985010101');
    changeValue(dialog.getByLabelText('Nama lengkap *'), 'Nadia Penguji');
    expect(dialog.getByLabelText('Gunakan NIM / pengenal sebagai kata sandi awal')).not.toBeChecked();
    changeValue(dialog.getByLabelText('Kata sandi awal *'), 'rahasia123');
    changeValue(dialog.getByLabelText('Ulangi kata sandi *'), 'rahasia123');
    clickButton('Simpan pengguna', dialog);
    await screen.findByRole('row', { name: /Nadia Penguji/ });

    // Nonaktifkan wajib alasan, lalu aktifkan kembali
    clickButton('Nonaktifkan 1985010101');
    dialog = within(screen.getByRole('dialog'));
    changeValue(dialog.getByLabelText('Alasan penonaktifan *'), 'Cuti panjang');
    clickButton('Nonaktifkan', dialog);
    await waitFor(() =>
      expect(within(screen.getByRole('row', { name: /Nadia Penguji/ })).getByText('Nonaktif')).toBeVisible(),
    );
    clickButton('Aktifkan 1985010101');
    clickButton('Aktifkan', within(screen.getByRole('dialog')));
    await waitFor(() =>
      expect(within(screen.getByRole('row', { name: /Nadia Penguji/ })).getByText('Aktif')).toBeVisible(),
    );

    // Konfigurasi memakai API (UC-15): nilai baru tersimpan dan tercatat di riwayat
    clickButton('Konfigurasi sistem');
    await screen.findByRole('row', { name: /Durasi peminjaman/i });
    clickButton('Ubah nilai Durasi peminjaman');
    dialog = within(screen.getByRole('dialog'));
    changeValue(dialog.getByLabelText('Nilai baru (hari) *'), '21');
    clickButton('Simpan Nilai', dialog);
    expect(await screen.findByText('Durasi peminjaman diubah menjadi 21 hari.')).toBeVisible();
    await waitFor(() =>
      expect(within(screen.getByRole('button', { name: 'Ubah nilai Durasi peminjaman' }).closest('tr')).getByText('21 hari')).toBeVisible(),
    );
  }, 15000);

  it('mencari, menambah, mengedit, dan menghapus koleksi dari akun pustakawan', async () => {
    createKoleksiFetchMock();
    loginSebagai('Pustakawan');
    render(<App />);

    await screen.findByRole('row', { name: /Bumi Manusia/i });

    const search = screen.getByPlaceholderText(/Cari judul, penulis/i);
    changeValue(search, 'koleksi yang tidak ada');
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /Bumi Manusia/i })).not.toBeInTheDocument(),
    );
    changeValue(search, '');
    expect(await screen.findByRole('row', { name: /Bumi Manusia/i })).toBeVisible();

    clickButton(/Kategori: Semua/i);
    let dialog = within(screen.getByRole('dialog'));
    const categorySelect = dialog.getByRole('combobox');
    changeValue(categorySelect, 'Sastra & Humaniora');
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /Clean Code/i })).not.toBeInTheDocument(),
    );

    clickButton(/Kategori: Sastra & Humaniora/i);
    dialog = within(screen.getByRole('dialog'));
    clickButton('Reset Kategori', dialog);
    expect(await screen.findByRole('row', { name: /Clean Code/i })).toBeVisible();

    clickButton(/^Tambah koleksi$/i);
    dialog = within(screen.getByRole('dialog'));
    changeValue(dialog.getByPlaceholderText(/Pemrograman Web/i), 'Koleksi Uji');
    changeValue(dialog.getByPlaceholderText(/Cari atau ketik penulis/i), 'Nadia');
    changeValue(dialog.getByPlaceholderText(/Cari atau ketik nama penerbit/i), 'Informatika');
    changeValue(dialog.getByPlaceholderText(/9780132350884/i), '9781111222299');
    changeValue(dialog.getByPlaceholderText(/005.1 MAR c/i), '005.1 NAD');
    changeValue(dialog.getByPlaceholderText(/Tuliskan ringkasan materi/i), 'Deskripsi koleksi uji.');
    clickButton('Simpan koleksi', dialog);

    await screen.findAllByText('Berhasil Menambahkan Buku');
    clickButton('Tutup');

    const row = within(await screen.findByRole('row', { name: /Koleksi Uji/ }));
    fireEvent.click(row.getByRole('button', { name: 'Ubah Koleksi Uji' }));
    dialog = within(screen.getByRole('dialog'));
    changeValue(dialog.getByDisplayValue('Koleksi Uji'), 'Koleksi Diperbarui');
    clickButton('Simpan perubahan', dialog);

    await screen.findAllByText('Berhasil Memperbarui Buku');
    clickButton('Tutup');
    expect(await screen.findByRole('row', { name: /Koleksi Diperbarui/ })).toBeVisible();

    const updatedRow = within(screen.getByRole('row', { name: /Koleksi Diperbarui/ }));
    fireEvent.click(updatedRow.getByRole('button', { name: 'Hapus Koleksi Diperbarui' }));
    clickButton('Ya, Hapus koleksi', within(screen.getByRole('dialog')));

    await screen.findAllByText('Berhasil Menghapus Buku');
    clickButton('Tutup');
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /Koleksi Diperbarui/i })).not.toBeInTheDocument(),
    );
  }, 60000);

  it('menonaktifkan dan mengaktifkan koleksi dari Pustakawan serta menyembunyikan koleksi nonaktif di katalog Umum & Anggota', async () => {
    const sampleBooks = [
      {
        id_koleksi: 1,
        kode_koleksi: 'KOL-0001',
        judul: 'Clean Code',
        pengarang: 'Robert C. Martin',
        penerbit: 'Prentice Hall',
        tahun_terbit: 2008,
        isbn: '9780132350884',
        nomor_panggil: '005.1 MAR c',
        kategori: 'Ilmu Komputer',
        lokasi_rak: 'RAK-CS-01',
        status_aktif: true,
        stok_tersedia: 1,
        total_stok: 1,
        eksemplar: [],
      },
      {
        id_koleksi: 2,
        kode_koleksi: 'KOL-0002',
        judul: 'Bumi Manusia',
        pengarang: 'Pramoedya Ananta Toer',
        penerbit: 'Lentera Dipantara',
        tahun_terbit: 2005,
        isbn: '9799731232',
        nomor_panggil: '899.221 PRA b',
        kategori: 'Sastra & Humaniora',
        lokasi_rak: 'RAK-SAS-02',
        status_aktif: true,
        stok_tersedia: 1,
        total_stok: 1,
        eksemplar: [],
      },
    ];

    createKoleksiFetchMock(sampleBooks);
    loginSebagai('Pustakawan', 'Pustakawan Uji', '198801012015042001');
    const { unmount } = render(<App />);

    // Tombol detail "i" sudah hilang dan menekan judul membuka modal info koleksi
    const rowCleanCode = within(await screen.findByRole('row', { name: /Clean Code/i }));
    expect(screen.queryByRole('button', { name: /^Lihat detail / })).not.toBeInTheDocument();
    fireEvent.click(rowCleanCode.getByText('Clean Code'));
    expect(await screen.findByRole('dialog', { name: 'Detail Koleksi Pustaka' })).toBeVisible();
    clickButton('Tutup', within(screen.getByRole('dialog', { name: 'Detail Koleksi Pustaka' })));

    // Pustakawan menonaktifkan "Clean Code": tetap terlihat di Pustakawan dengan status Nonaktif
    fireEvent.click(within(screen.getByRole('row', { name: /Clean Code/i })).getByRole('button', { name: 'Nonaktifkan Clean Code' }));
    expect(await screen.findByRole('button', { name: 'Aktifkan Clean Code' })).toBeVisible();
    const inactiveRow = screen.getByRole('row', { name: /Clean Code/i });
    expect(within(inactiveRow).getByText('Nonaktif')).toBeInTheDocument();
    unmount();

    // Katalog Umum tidak menampilkan koleksi yang dinonaktifkan
    cleanup();
    resetPengenalSementara();
    sesi.user = null;
    const { unmount: unmountPublik } = render(<App />);
    clickButton(/Buka Katalog Buku/i);
    expect(await screen.findByRole('heading', { level: 3, name: 'Bumi Manusia' })).toBeVisible();
    expect(screen.queryByRole('heading', { level: 3, name: 'Clean Code' })).not.toBeInTheDocument();
    unmountPublik();

    // Katalog Anggota juga tidak menampilkan koleksi yang dinonaktifkan
    cleanup();
    loginSebagai('Anggota', 'Anggota Uji', '9900000001');
    const { unmount: unmountAnggota } = render(<App />);
    expect(await screen.findByRole('heading', { level: 3, name: 'Bumi Manusia' })).toBeVisible();
    expect(screen.queryByRole('heading', { level: 3, name: 'Clean Code' })).not.toBeInTheDocument();
    unmountAnggota();

    // Pustakawan mengaktifkan kembali "Clean Code", lalu muncul lagi di Katalog Umum
    cleanup();
    loginSebagai('Pustakawan', 'Pustakawan Uji', '198801012015042001');
    const { unmount: unmountReenable } = render(<App />);
    const rowForActivate = await screen.findByRole('row', { name: /Clean Code/i });
    fireEvent.click(within(rowForActivate).getByRole('button', { name: 'Aktifkan Clean Code' }));
    await waitFor(() =>
      expect(within(screen.getByRole('row', { name: /Clean Code/i })).getByRole('button', { name: 'Nonaktifkan Clean Code' })).toBeVisible()
    );
    unmountReenable();

    cleanup();
    resetPengenalSementara();
    sesi.user = null;
    render(<App />);
    clickButton(/Buka Katalog Buku/i);
    expect(await screen.findByRole('heading', { level: 3, name: 'Clean Code' })).toBeVisible();
  }, 60000);

  it('memuat katalog per halaman (server-side pagination) untuk >200 buku di halaman Umum, Anggota, dan Pustakawan', async () => {
    const manyBooks = Array.from({ length: 250 }, (_, idx) => {
      const id = idx + 1;
      return {
        id_koleksi: id,
        kode_koleksi: `KOL-${String(id).padStart(4, '0')}`,
        judul: id === 1 ? 'Buku Langka Paling Awal' : `Koleksi Skala Besar ${id}`,
        pengarang: `Penulis ${id}`,
        penerbit: `Penerbit ${id}`,
        tahun_terbit: 2024,
        isbn: `978999${String(id).padStart(7, '0')}`,
        nomor_panggil: `001.${id} BUK`,
        kategori: id % 2 === 0 ? 'Ilmu Komputer' : 'Sastra & Humaniora',
        lokasi_rak: 'RAK-A',
        stok_tersedia: 1,
        total_stok: 2,
        eksemplar: [],
      };
    });

    // 1. Katalog Umum / Publik (16 buku per halaman, 16 halaman untuk 250 buku)
    const spyPublik = createKoleksiFetchMock(manyBooks);
    const { unmount: unmountPublik } = render(<App />);

    // Saat masih di LandingPage, belum menarik /api/koleksi
    expect(spyPublik.mock.calls.some(([u]) => String(u).startsWith('/api/koleksi?'))).toBe(false);

    clickButton(/Buka Katalog Buku/i);
    expect(await screen.findByRole('heading', { level: 3, name: 'Koleksi Skala Besar 250' })).toBeVisible();
    expect(screen.queryByRole('heading', { level: 3, name: 'Koleksi Skala Besar 234' })).not.toBeInTheDocument();

    // Lompat ke halaman terakhir (Halaman 16) dan pastikan buku ke-1 (di luar 200 teratas) terjangkau
    clickButton('Halaman 16');
    expect(await screen.findByRole('heading', { level: 3, name: 'Buku Langka Paling Awal' })).toBeVisible();
    unmountPublik();

    // 2. Katalog Anggota (15 buku per halaman + pencarian server-side ke buku di luar 200 teratas)
    cleanup();
    vi.restoreAllMocks();
    createKoleksiFetchMock(manyBooks);
    loginSebagai('Anggota', 'Anggota Uji', '9900000001');
    const { unmount: unmountAnggota } = render(<App />);

    expect(await screen.findByRole('heading', { level: 3, name: 'Koleksi Skala Besar 250' })).toBeVisible();
    changeValue(screen.getByLabelText('Kata kunci'), 'Buku Langka Paling Awal');
    expect(await screen.findByRole('heading', { level: 3, name: 'Buku Langka Paling Awal' })).toBeVisible();
    unmountAnggota();

    // 3. Katalog Pustakawan (10 buku per halaman + statistik global akurat 250 judul / 500 eksemplar)
    cleanup();
    vi.restoreAllMocks();
    createKoleksiFetchMock(manyBooks);
    loginSebagai('Pustakawan', 'Pustakawan Uji', 'UJI-PST-01');
    render(<App />);

    expect(await screen.findByRole('row', { name: /Koleksi Skala Besar 250/i })).toBeVisible();
    expect(within(screen.getByText('Total judul').closest('.stat-card-mini')).getByText('250')).toBeVisible();
    expect(within(screen.getByText('Total eksemplar').closest('.stat-card-mini')).getByText('500')).toBeVisible();
    expect(screen.getByText(/250 judul · 500 eksemplar/i)).toBeVisible();

    clickButton('Halaman 25');
    expect(await screen.findByRole('row', { name: /Buku Langka Paling Awal/i })).toBeVisible();
  }, 30000);

  it('menolak kode yang tidak dikenal dan memproses pengembalian yang valid', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
      const urlStr = String(url);
      const method = (options.method || 'GET').toUpperCase();

      if (urlStr.includes('/api/pengembalian/proses') && method === 'POST') {
        const body = JSON.parse(options.body || '{}');
        if (body.kode === 'KODE-TIDAK-ADA') {
          return {
            ok: false,
            status: 404,
            text: async () =>
              JSON.stringify({
                success: false,
                message: 'Eksemplar aktif dengan kode "KODE-TIDAK-ADA" tidak ditemukan.',
              }),
          };
        }
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              success: true,
              data: {
                item: {
                  id_detail: 11,
                  id_peminjaman: 1,
                  nomor_transaksi: 'TRX-202611-001',
                  kode_eksemplar: 'EKS-001-A',
                  judul: 'Clean Code',
                  tanggal_pinjam: '2026-11-01',
                  tanggal_jatuh_tempo: '2026-11-08',
                  tanggal_kembali: '2026-11-07',
                  status: 'SELESAI',
                  hari_terlambat: 0,
                  denda: 0,
                  status_denda: 'TIDAK_ADA',
                },
              },
            }),
        };
      }

      if (urlStr.includes('/api/pengembalian/pembayaran')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ success: true, data: [] }),
        };
      }

      if (urlStr.includes('/api/pengembalian')) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              success: true,
              data: [
                {
                  id_detail: 11,
                  id_peminjaman: 1,
                  nomor_transaksi: 'TRX-202611-001',
                  kode_eksemplar: 'EKS-001-A',
                  judul: 'Clean Code',
                  tanggal_pinjam: '2026-11-01',
                  tanggal_jatuh_tempo: '2026-11-08',
                  tanggal_kembali: null,
                  status: 'SEDANG_DIPINJAM',
                  hari_terlambat: 0,
                  denda: 0,
                  status_denda: 'TIDAK_ADA',
                },
              ],
            }),
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
        text: async () => JSON.stringify({ success: true, data: [] }),
      };
    });
    loginSebagai('Pustakawan');
    render(<App />);
    clickButton('Pengembalian & denda');

    expect(await screen.findByText('TRX-202611-001')).toBeInTheDocument();

    const code = screen.getByLabelText('Kode eksemplar');
    const returnForm = within(code.closest('form'));
    changeValue(code, 'KODE-TIDAK-ADA');
    clickButton('Kembalikan', returnForm);
    await waitFor(() =>
      expect(screen.getByText(/KODE-TIDAK-ADA/)).toBeVisible(),
    );

    changeValue(code, 'EKS-001-A');
    clickButton('Kembalikan', returnForm);
    await waitFor(() => expect(screen.getByText(/berhasil dikembalikan/)).toBeVisible());
    await waitFor(() => expect(screen.queryByText('TRX-202611-001')).not.toBeInTheDocument());
  }, 60000);

  it('menampilkan ringkasan sirkulasi untuk pengelola', async () => {
    // Dashboard Pengelola (UC-12) membaca indikator dari API, bukan angka contoh statis.
    const spy = createKoleksiFetchMock();
    const lanjutkan = spy.getMockImplementation();
    spy.mockImplementation(async (url, options = {}) => {
      if (String(url) === '/api/dashboard/ringkasan') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              koleksi_aktif: 4,
              koleksi_total: 5,
              peminjaman_dipinjam: 6,
              peminjaman_terlambat: 2,
              keterlambatan: { hari_1_7: 1, hari_8_30: 0, lebih_30: 1 },
              denda_belum_lunas: {
                jumlah: 3,
                total_nominal: 10000,
                rincian: {
                  belum_dibayar: { jumlah: 2, total_nominal: 8000 },
                  menunggu_verifikasi: { jumlah: 1, total_nominal: 2000 },
                  lainnya: { jumlah: 0, total_nominal: 0 },
                },
              },
              permintaan_layanan: { Baru: 2, Diproses: 1, Selesai: 3, Ditolak: 1, Lainnya: 0 },
              tanggal_acuan: '2026-11-27',
              dihitung_pada: '2026-11-27T03:00:00.000Z',
            },
          }),
        };
      }
      return lanjutkan(url, options);
    });

    loginSebagai('Pengelola');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Ringkasan' })).toBeVisible();
    expect(await screen.findByText('Lama keterlambatan')).toBeVisible();
    expect(screen.getByText('1 peminjaman terlambat lebih dari 30 hari')).toBeVisible();
    expect(screen.queryByText(/Top 5 Koleksi/)).not.toBeInTheDocument();
    for (const menu of ['Ringkasan', 'Koleksi & inventaris', 'Sirkulasi', 'Denda & pembayaran', 'Layanan & chatbot']) {
      expect(screen.getByRole('button', { name: menu })).toBeInTheDocument();
    }
  }, 15000);
});

describe('BerandaKoleksi (Anggota)', () => {
  it('displays books sorted by newest id_koleksi first and closes filter modal immediately on category selection', () => {
    render(
      <BerandaKoleksi
        collections={sampleCollections}
        dbCategories={['Ilmu Komputer', 'Sastra & Humaniora']}
        loans={[]}
        onAddToCart={vi.fn()}
      />
    );

    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings[0]).toHaveTextContent('Bumi Manusia');
    expect(headings[1]).toHaveTextContent('Clean Code');

    fireEvent.click(screen.getByRole('button', { name: /Kategori: Semua/i }));
    expect(screen.getByRole('dialog', { name: 'Filter Kategori Koleksi' })).toBeInTheDocument();

    const selectEl = screen.getByDisplayValue('Semua');
    fireEvent.change(selectEl, { target: { value: 'Ilmu Komputer' } });

    expect(screen.queryByText('Filter Kategori Koleksi')).not.toBeInTheDocument();
    expect(screen.getAllByText('Clean Code').length).toBeGreaterThan(0);
    expect(screen.queryByText('Bumi Manusia')).not.toBeInTheDocument();
  });
});

describe('DaftarKoleksi (Pustakawan)', () => {
  it('shows duplicate ISBN and Kode Eksemplar warnings inside Tambah Buku modal and shows feedback popup on success', async () => {
    const onAddCollection = vi.fn().mockResolvedValue({});

    render(
      <DaftarKoleksi
        collections={sampleCollections}
        dbCategories={['Ilmu Komputer', 'Sastra & Humaniora']}
        dbAuthors={['Robert C. Martin', 'Pramoedya Ananta Toer']}
        dbPublishers={['Prentice Hall', 'Lentera Dipantara']}
        onAddCollection={onAddCollection}
        onUpdateCollection={vi.fn()}
        onDeleteCollection={vi.fn()}
        onImportCollections={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tambah koleksi' }));
    expect(screen.getByRole('dialog', { name: 'Tambah koleksi' })).toBeInTheDocument();

    const isbnInput = screen.getByPlaceholderText(/9780132350884/i);
    fireEvent.change(isbnInput, { target: { value: '9780132350884' } });

    expect(
      screen.getAllByText(/ISBN "9780132350884" sudah terdaftar pada buku "Clean Code"/i).length
    ).toBeGreaterThan(0);

    fireEvent.change(isbnInput, { target: { value: '9781111222233' } });
    fireEvent.change(screen.getByPlaceholderText(/Pemrograman Web/i), {
      target: { value: 'Algoritma Pemrograman' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Cari atau ketik penulis/i), {
      target: { value: 'Rinaldi Munir' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Cari atau ketik nama penerbit/i), {
      target: { value: 'Informatika' },
    });
    fireEvent.change(screen.getByPlaceholderText(/005.1 MAR c/i), {
      target: { value: '005.1 MUN a' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tuliskan ringkasan materi/i), {
      target: { value: 'Buku dasar algoritma dan pemrograman.' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Simpan koleksi' }));

    await waitFor(() => {
      expect(onAddCollection).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findAllByText('Berhasil Menambahkan Buku')).toBeTruthy();
  }, 15000);

  it('generates kode eksemplar using <2-digit seq><4-digit year><6-digit id_buku> without hyphens for both new and existing books', () => {
    const year = String(new Date().getFullYear());

    render(
      <DaftarKoleksi
        collections={sampleCollections}
        dbCategories={['Ilmu Komputer', 'Sastra & Humaniora']}
        dbAuthors={['Robert C. Martin', 'Pramoedya Ananta Toer']}
        dbPublishers={['Prentice Hall', 'Lentera Dipantara']}
        nextBookId={11}
        onAddCollection={vi.fn()}
        onUpdateCollection={vi.fn()}
        onDeleteCollection={vi.fn()}
        onImportCollections={vi.fn()}
      />
    );

    // 1. Uji Generate pada Modal Tambah Buku (menggunakan nextBookId = 11 -> 000011)
    fireEvent.click(screen.getByRole('button', { name: 'Tambah koleksi' }));
    fireEvent.change(screen.getByDisplayValue('1'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat 2 kode' }));

    expect(screen.getByDisplayValue(`01${year}000011`)).toBeInTheDocument();
    expect(screen.getByDisplayValue(`02${year}000011`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Batal/i }));

    // 2. Uji Generate pada Modal Edit Buku (Clean Code id_koleksi = 1 -> 000001, sudah punya 2 eksemplar)
    clickButton('Ubah Clean Code');

    fireEvent.change(screen.getByDisplayValue('1'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat 2 kode' }));

    expect(screen.getByDisplayValue(`03${year}000001`)).toBeInTheDocument();
    expect(screen.getByDisplayValue(`04${year}000001`)).toBeInTheDocument();
  }, 15000);

  it('rejects generation explicitly without producing >2-digit sequences or discarding copies when sequence space 01-99 is exhausted', () => {
    const year = String(new Date().getFullYear());
    const ninetyEightCopies = Array.from({ length: 98 }, (_, idx) => ({
      id_eksemplar: 1000 + idx,
      kode_eksemplar: `${String(idx + 1).padStart(2, '0')}${year}000005`,
      lokasi_rak: 'RAK-FULL',
      status: 'TERSEDIA',
    }));
    const nearFullCollection = [
      {
        ...sampleCollections[0],
        id_koleksi: 5,
        kode_koleksi: 'KOL-FULL-005',
        judul: 'Buku Hampir Penuh',
        stok_tersedia: 98,
        total_stok: 98,
        eksemplar: ninetyEightCopies,
      },
    ];

    render(
      <DaftarKoleksi
        collections={nearFullCollection}
        dbCategories={['Ilmu Komputer']}
        dbAuthors={['Robert C. Martin']}
        dbPublishers={['Prentice Hall']}
        nextBookId={11}
        onAddCollection={vi.fn()}
        onUpdateCollection={vi.fn()}
        onDeleteCollection={vi.fn()}
        onImportCollections={vi.fn()}
      />
    );

    // 1. Pada Tambah Buku: minta 100 eksemplar (melebihi ruang 01-99) -> ditolak eksplisit, tidak ada kode 100...
    fireEvent.click(screen.getByRole('button', { name: 'Tambah koleksi' }));
    fireEvent.change(screen.getByDisplayValue('1'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat 100 kode' }));

    expect(
      screen.getByRole('dialog', { name: 'Batas Nomor Urut Eksemplar Tercapai' })
    ).toBeInTheDocument();
    expect(screen.queryByDisplayValue(`100${year}000011`)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue(`99${year}000011`)).not.toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Batas Nomor Urut Eksemplar Tercapai' })).getByRole(
        'button',
        { name: 'Tutup' }
      )
    );
    fireEvent.click(screen.getByRole('button', { name: /Batal/i }));

    // 2. Pada Edit Buku (98 eksemplar sudah ada -> sisa 1 slot: 99): minta 2 -> ditolak tanpa mengubah 98 eksemplar lama
    clickButton('Ubah Buku Hampir Penuh');
    fireEvent.change(screen.getByDisplayValue('1'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat 2 kode' }));

    const errDialog = screen.getByRole('dialog', { name: 'Batas Nomor Urut Eksemplar Tercapai' });
    expect(within(errDialog).getByText(/sisa slot yang tersedia hanya 1/i)).toBeInTheDocument();
    expect(screen.queryByDisplayValue(`99${year}000005`)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue(`100${year}000005`)).not.toBeInTheDocument();

    fireEvent.click(within(errDialog).getByRole('button', { name: 'Tutup' }));

    // Minta 1 (sesuai sisa slot) -> berhasil menghasilkan 99...
    fireEvent.change(screen.getByDisplayValue('2'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat 1 kode' }));
    expect(screen.getByDisplayValue(`99${year}000005`)).toBeInTheDocument();
  }, 15000);
});
