import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../../services/akunService.js', () => ({
  PERAN_RESMI: ['Anggota', 'Pustakawan', 'Pengelola', 'Admin'],
  daftarAkun: vi.fn(),
  daftarPeran: vi.fn(),
  ubahPeran: vi.fn(),
}));

const service = await import('../../services/akunService.js');
const { default: KelolaHakAkses } = await import('./KelolaHakAkses.jsx');

const AKUN = [
  { id_pengguna: 1, pengenal: 'ADM-001', nama: 'Administrator', role: 'Admin', status_aktif: true },
  { id_pengguna: 12, pengenal: '2311523041', nama: 'Rafi', role: 'Anggota', status_aktif: true },
  { id_pengguna: 13, pengenal: '2211521009', nama: null, role: 'Anggota', status_aktif: false },
];
const PERAN = [
  { id_role: 1, nama_role: 'Admin' },
  { id_role: 9, nama_role: 'Auditor' },
  { id_role: 2, nama_role: 'Pustakawan' },
  { id_role: 3, nama_role: 'Anggota' },
  { id_role: 4, nama_role: 'Pengelola' },
];

function tampilkan() {
  return render(<KelolaHakAkses currentUser={{ id: 1, pengenal: 'ADM-001', role: 'Admin' }} />);
}

async function bukaUbahPeranRafi() {
  tampilkan();
  await screen.findByText('2311523041');
  fireEvent.click(screen.getByRole('button', { name: 'Ubah peran 2311523041' }));
  return screen.getByRole('dialog');
}

beforeEach(() => {
  vi.resetAllMocks();
  service.daftarAkun.mockResolvedValue({ items: AKUN, total: 3, halaman: 1, per_halaman: 10 });
  service.daftarPeran.mockResolvedValue(PERAN);
});

describe('KelolaHakAkses', () => {
  it('menampilkan daftar akun beserta perannya dan teks bantuan', async () => {
    tampilkan();

    expect(screen.getByText('Memuat daftar akun...')).toBeInTheDocument();
    expect(await screen.findByText('2311523041')).toBeInTheDocument();
    expect(screen.getAllByText('Anggota').length).toBe(2);
    expect(screen.getByText('Nonaktif')).toBeInTheDocument();
    expect(screen.getByText('Tetapkan peran akun dengan hak akses baku.')).toBeInTheDocument();
    expect(service.daftarAkun).toHaveBeenCalledWith({ q: '', halaman: 1, per_halaman: 10 });
  });

  it('akun sendiri tidak dapat diubah perannya', async () => {
    tampilkan();
    await screen.findByText('2311523041');

    expect(screen.getByRole('button', { name: 'Ubah peran ADM-001' })).toBeDisabled();
    expect(screen.getByText('Peran akunmu sendiri tidak dapat diubah.')).toBeInTheDocument();
  });

  it('pilihan peran mengikuti urutan resmi, peran lain di akhir', async () => {
    const dialog = await bukaUbahPeranRafi();
    const pilihan = within(dialog).getAllByRole('radio').map((r) => r.value);
    expect(pilihan).toEqual(['Anggota', 'Pustakawan', 'Pengelola', 'Admin', 'Auditor']);
    expect(within(dialog).getByRole('radio', { name: 'Anggota' })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Simpan' })).toBeDisabled();
  });

  it('pilih peran baru → konfirmasi → ubahPeran dipanggil dan notifikasi tampil', async () => {
    service.ubahPeran.mockResolvedValue({});
    const dialog = await bukaUbahPeranRafi();

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Pustakawan' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));

    expect(within(dialog).getByText(/Ubah peran/)).toHaveTextContent('Ubah peran Rafi dari Anggota menjadi Pustakawan?');
    expect(service.ubahPeran).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, ubah peran' }));

    expect(await screen.findByText('Peran 2311523041 berhasil diubah menjadi Pustakawan.')).toBeInTheDocument();
    expect(service.ubahPeran).toHaveBeenCalledWith(12, 'Pustakawan');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(service.daftarAkun).toHaveBeenCalledTimes(2));
  });

  it('Kembali dari konfirmasi tidak memanggil service', async () => {
    const dialog = await bukaUbahPeranRafi();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Admin' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kembali' }));

    expect(within(dialog).getByRole('radio', { name: 'Admin' })).toBeChecked();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(service.ubahPeran).not.toHaveBeenCalled();
  });

  it.each([
    ['400', 'Peran tidak dikenal.'],
    ['409', 'Minimal harus ada satu Admin aktif.'],
  ])('error %s dari server ditampilkan', async (_kode, pesan) => {
    service.ubahPeran.mockRejectedValue(new Error(pesan));
    const dialog = await bukaUbahPeranRafi();

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Pengelola' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, ubah peran' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(pesan);
  });

  it('memakai nama pengenal jika nama kosong', async () => {
    tampilkan();
    await screen.findByText('2211521009');
    fireEvent.click(screen.getByRole('button', { name: 'Ubah peran 2211521009' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Pustakawan' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    expect(within(dialog).getByText(/Ubah peran/)).toHaveTextContent('Ubah peran 2211521009 dari Anggota');
  });

  it('pencarian memanggil service dengan q', async () => {
    tampilkan();
    await screen.findByText('2311523041');

    fireEvent.change(screen.getByLabelText('Cari pengenal atau nama'), { target: { value: ' siti ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    await waitFor(() =>
      expect(service.daftarAkun).toHaveBeenLastCalledWith({ q: 'siti', halaman: 1, per_halaman: 10 }),
    );
  });

  it('kosong dan error + Coba lagi', async () => {
    service.daftarAkun.mockRejectedValueOnce(new Error('Kamu tidak memiliki izin untuk mengakses fungsi ini.'));
    service.daftarAkun.mockResolvedValueOnce({ items: [], total: 0, halaman: 1, per_halaman: 10 });
    tampilkan();

    expect(await screen.findByText(/tidak memiliki izin/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Belum ada akun.')).toBeInTheDocument();
  });
});

afterEach(() => {
  cleanup();
});

describe('KelolaHakAkses: keadaan kosong', () => {
  it('pencarian tanpa hasil menampilkan tombol Hapus pencarian', async () => {
    tampilkan();
    await screen.findByText('2311523041');

    service.daftarAkun.mockResolvedValue({ items: [], total: 0, halaman: 1, per_halaman: 10 });
    fireEvent.change(screen.getByLabelText('Cari pengenal atau nama'), { target: { value: 'zzz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    expect(await screen.findByText('Tidak ada akun yang cocok dengan pencarian.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hapus pencarian' }));

    await waitFor(() =>
      expect(service.daftarAkun).toHaveBeenLastCalledWith({ q: '', halaman: 1, per_halaman: 10 }),
    );
    expect(screen.getByLabelText('Cari pengenal atau nama')).toHaveValue('');
  });
});

describe('KelolaHakAkses: peran yang belum ada di database', () => {
  it('Pengelola tetap tampil tetapi tidak bisa dipilih jika belum ada di tabel role', async () => {
    service.daftarPeran.mockResolvedValue(PERAN.filter((p) => p.nama_role !== 'Pengelola'));
    const dialog = await bukaUbahPeranRafi();

    const pengelola = within(dialog).getByRole('radio', { name: 'Pengelola' });
    expect(pengelola).toBeDisabled();
    expect(within(dialog).getByText('Peran belum tersedia. Hubungi pengelola sistem.')).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Pustakawan' })).toBeEnabled();
  });
});

describe('KelolaHakAkses: perbaikan review CodeRabbit', () => {
  const halamanData = (items, total) => ({ items, total, halaman: 1, per_halaman: 10 });

  it('halaman yang menjadi kosong pindah ke halaman terakhir yang berisi data', async () => {
    service.daftarAkun.mockResolvedValue(halamanData([AKUN[1]], 21));
    tampilkan();
    await screen.findByText('Halaman 1 dari 3');
    fireEvent.click(screen.getByRole('button', { name: 'Berikutnya' }));
    await screen.findByText('Halaman 2 dari 3');

    // Sebelum halaman 3 dibuka, data berkurang menjadi 20: halaman 3 kosong
    service.daftarAkun.mockImplementation(async ({ halaman }) =>
      halaman === 3 ? halamanData([], 20) : halamanData([AKUN[1]], 20),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Berikutnya' }));

    expect(await screen.findByText('Halaman 2 dari 2')).toBeInTheDocument();
    expect(service.daftarAkun).toHaveBeenLastCalledWith(expect.objectContaining({ halaman: 2 }));
    expect(screen.getByText('2311523041')).toBeInTheDocument();
  });

  it('total nol tetap di halaman 1 dan menampilkan keadaan kosong', async () => {
    service.daftarAkun.mockResolvedValue(halamanData([], 0));
    tampilkan();
    await waitFor(() => expect(service.daftarAkun).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Belum ada|tidak ditemukan|Tidak ada/i)).toBeInTheDocument();
    expect(service.daftarAkun).toHaveBeenCalledWith(expect.objectContaining({ halaman: 1 }));
  });

  it('penyimpanan lama tidak menutup modal yang dibuka sesudahnya; notifikasi dan muat ulang tetap jalan', async () => {
    let selesai;
    service.ubahPeran.mockImplementation(() => new Promise((r) => { selesai = r; }));
    let dialog = await bukaUbahPeranRafi();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Pustakawan' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, ubah peran' }));

    // Admin menutup modal lalu membuka lagi untuk akun yang SAMA sebelum penyimpanan selesai
    fireEvent.click(screen.getByRole('button', { name: 'Tutup Modal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ubah peran 2311523041' }));
    dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Pengelola' }));
    const panggilanDaftar = service.daftarAkun.mock.calls.length;

    selesai({});
    expect(await screen.findByText('Peran 2311523041 berhasil diubah menjadi Pustakawan.')).toBeInTheDocument();
    await waitFor(() => expect(service.daftarAkun.mock.calls.length).toBeGreaterThan(panggilanDaftar));
    // Modal pengganti tetap terbuka dengan pilihan yang belum disimpan
    expect(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Pengelola' })).toBeChecked();
  });

  it('tanpa modal pengganti, modal asal tetap tertutup setelah simpan', async () => {
    service.ubahPeran.mockResolvedValue({});
    const dialog = await bukaUbahPeranRafi();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Pustakawan' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, ubah peran' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
