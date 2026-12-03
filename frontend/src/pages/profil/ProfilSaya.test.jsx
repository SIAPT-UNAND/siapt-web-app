import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../services/profilService.js', () => ({
  ambilProfil: vi.fn(),
  ubahNamaProfil: vi.fn(),
  gantiKataSandi: vi.fn(),
}));

const service = await import('../../services/profilService.js');
const { default: ProfilSaya } = await import('./ProfilSaya.jsx');

const PROFIL = {
  id_pengguna: 12,
  pengenal: '2311523041',
  nama: 'Rafi Yandra',
  role: 'Anggota',
  status_aktif: true,
  alasan_nonaktif: null,
  dibuat_pada: '2026-11-21T04:10:00.000Z',
};

beforeEach(() => {
  vi.resetAllMocks();
  service.ambilProfil.mockResolvedValue(PROFIL);
});

afterEach(cleanup);

const isi = (label, nilai) => fireEvent.change(screen.getByLabelText(label), { target: { value: nilai } });

describe('ProfilSaya', () => {
  it('menampilkan data akun; NIM, peran, dan status hanya dibaca', async () => {
    render(<ProfilSaya />);
    expect(screen.getByText('Memuat profil...')).toBeInTheDocument();
    expect(await screen.findByText('2311523041')).toBeInTheDocument();
    expect(screen.getByText('NIM')).toBeInTheDocument();
    expect(screen.getByText('Aktif')).toBeInTheDocument();
    expect(screen.getByLabelText('Nama lengkap')).toHaveValue('Rafi Yandra');
    expect(screen.queryByLabelText(/^NIM/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Simpan nama' })).toBeDisabled();
  });

  it('peran selain Anggota memakai label NIP / pengenal', async () => {
    service.ambilProfil.mockResolvedValue({ ...PROFIL, role: 'Pustakawan', pengenal: 'UJI-PST-01' });
    render(<ProfilSaya />);
    expect(await screen.findByText('NIP / pengenal')).toBeInTheDocument();
  });

  it('ubah nama lewat onSimpanAkunSendiri (agar nama di navbar ikut berubah)', async () => {
    service.ubahNamaProfil.mockResolvedValue({ ...PROFIL, nama: 'Rafi Yandra M F' });
    const onSimpanAkunSendiri = vi.fn((simpan) => simpan());
    render(<ProfilSaya onSimpanAkunSendiri={onSimpanAkunSendiri} />);
    await screen.findByText('2311523041');

    isi('Nama lengkap', '  Rafi Yandra M F ');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan nama' }));

    expect(await screen.findByText('Nama berhasil diperbarui.')).toBeInTheDocument();
    expect(service.ubahNamaProfil).toHaveBeenCalledWith('Rafi Yandra M F');
    expect(onSimpanAkunSendiri).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('Rafi Yandra M F').length).toBeGreaterThan(0);
  });

  it('nama terlalu pendek ditolak di browser', async () => {
    render(<ProfilSaya />);
    await screen.findByText('2311523041');
    isi('Nama lengkap', 'R');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan nama' }));
    expect(await screen.findByText('Nama wajib diisi (2–255 karakter).')).toBeInTheDocument();
    expect(service.ubahNamaProfil).not.toHaveBeenCalled();
  });

  it('ganti kata sandi: validasi di browser sebelum dikirim', async () => {
    render(<ProfilSaya />);
    await screen.findByText('2311523041');
    const kirim = () => fireEvent.click(screen.getByRole('button', { name: 'Ganti kata sandi' }));

    kirim();
    expect(await screen.findByText('Kata sandi lama wajib diisi.')).toBeInTheDocument();
    expect(screen.getByText('Kata sandi baru minimal 8 karakter.')).toBeInTheDocument();

    isi('Kata sandi lama', '2311523041');
    isi('Kata sandi baru', '2311523041');
    kirim();
    expect(await screen.findByText('Kata sandi baru harus berbeda dari kata sandi lama.')).toBeInTheDocument();

    isi('Kata sandi lama', 'lamaSekali1');
    kirim();
    expect(await screen.findByText('Kata sandi baru tidak boleh sama dengan NIM.')).toBeInTheDocument();

    isi('Kata sandi baru', 'SandiBaru123');
    isi('Ulangi kata sandi baru', 'SandiBeda123');
    kirim();
    expect(await screen.findByText('Ulangi kata sandi tidak sama.')).toBeInTheDocument();
    expect(service.gantiKataSandi).not.toHaveBeenCalled();
  });

  it('ganti kata sandi berhasil: form dikosongkan dan notifikasi tampil; error server ditampilkan', async () => {
    service.gantiKataSandi.mockRejectedValueOnce(new Error('Kata sandi lama salah.')).mockResolvedValueOnce(null);
    render(<ProfilSaya />);
    await screen.findByText('2311523041');
    isi('Kata sandi lama', 'salah1234');
    isi('Kata sandi baru', 'SandiBaru123');
    isi('Ulangi kata sandi baru', 'SandiBaru123');
    fireEvent.click(screen.getByRole('button', { name: 'Ganti kata sandi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kata sandi lama salah.');

    isi('Kata sandi lama', '2311523041');
    fireEvent.click(screen.getByRole('button', { name: 'Ganti kata sandi' }));
    expect(await screen.findByText(/Kata sandi berhasil diganti/)).toBeInTheDocument();
    expect(service.gantiKataSandi).toHaveBeenLastCalledWith('2311523041', 'SandiBaru123');
    await waitFor(() => expect(screen.getByLabelText('Kata sandi lama')).toHaveValue(''));
  });

  it('gagal memuat profil menampilkan Coba lagi', async () => {
    service.ambilProfil.mockRejectedValueOnce(new Error('Server tidak dapat dihubungi.'));
    render(<ProfilSaya />);
    expect(await screen.findByText('Server tidak dapat dihubungi.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('2311523041')).toBeInTheDocument();
  });
});

describe('ProfilSaya: error hilang saat kolom diperbaiki', () => {
  it('error nama dan kata sandi dihapus ketika kolomnya diubah', async () => {
    render(<ProfilSaya />);
    await screen.findByText('2311523041');

    isi('Nama lengkap', 'R');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan nama' }));
    expect(await screen.findByText('Nama wajib diisi (2–255 karakter).')).toBeInTheDocument();
    isi('Nama lengkap', 'Rafi Y');
    expect(screen.queryByText('Nama wajib diisi (2–255 karakter).')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Nama lengkap')).not.toHaveAttribute('aria-invalid');

    isi('Kata sandi lama', 'lamaSekali1');
    isi('Kata sandi baru', 'SandiBaru123');
    isi('Ulangi kata sandi baru', 'beda');
    fireEvent.click(screen.getByRole('button', { name: 'Ganti kata sandi' }));
    expect(await screen.findByText('Ulangi kata sandi tidak sama.')).toBeInTheDocument();
    // Mengubah kata sandi baru juga menghapus error "ulangi" yang bergantung padanya
    isi('Kata sandi baru', 'SandiBaru124');
    expect(screen.queryByText('Ulangi kata sandi tidak sama.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Ulangi kata sandi baru')).not.toHaveAttribute('aria-invalid');
  });

  it('error dari server hilang saat pengguna mengubah isian', async () => {
    service.gantiKataSandi.mockRejectedValueOnce(new Error('Kata sandi lama salah.'));
    render(<ProfilSaya />);
    await screen.findByText('2311523041');
    isi('Kata sandi lama', 'salah1234');
    isi('Kata sandi baru', 'SandiBaru123');
    isi('Ulangi kata sandi baru', 'SandiBaru123');
    fireEvent.click(screen.getByRole('button', { name: 'Ganti kata sandi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kata sandi lama salah.');
    isi('Kata sandi lama', 'benar12345');
    expect(screen.queryByText('Kata sandi lama salah.')).not.toBeInTheDocument();
  });
});
