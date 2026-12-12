import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LandingPage, KatalogPublik } from './index.jsx';

afterEach(() => {
  cleanup();
});

const makeBooks = (count = 18) =>
  Array.from({ length: count }, (_, idx) => {
    const id = idx + 1;
    return {
      id_koleksi: id,
      kode_koleksi: `KOL-${String(id).padStart(3, '0')}`,
      judul: id === 18 ? 'Clean Code' : `Buku Umum ${id}`,
      pengarang: id === 18 ? 'Robert C. Martin' : `Penulis ${id}`,
      kategori: id % 2 === 0 ? 'Ilmu Komputer' : 'Sastra & Fiksi',
      penerbit: id === 18 ? 'Prentice Hall' : `Penerbit ${id}`,
      tahun_terbit: 2020 + (id % 5),
      isbn: `9780000000${String(id).padStart(3, '0')}`,
      nomor_panggil: `005.${id} BUK`,
      edisi: '1',
      bahasa: 'Indonesia',
      deskripsi: `Sinopsis buku ${id}`,
      lokasi_rak: `Rak ${id}`,
      total_stok: id === 17 ? 0 : 2,
      stok_tersedia: id === 17 ? 0 : 1,
      eksemplar:
        id === 18
          ? [
              { id_eksemplar: 1, kode_eksemplar: 'EKS-001', lokasi_rak: 'Rak IT-1', status: 'TERSEDIA' },
              { id_eksemplar: 2, kode_eksemplar: 'EKS-002', lokasi_rak: 'Rak IT-1', status: 'DIPINJAM' },
            ]
          : [],
    };
  });

describe('LandingPage (Publik)', () => {
  it('renders welcome copy without header and Login + Katalog Buku cards with working actions', () => {
    const onGoToLogin = vi.fn();
    const onGoToCatalog = vi.fn();

    render(<LandingPage onGoToLogin={onGoToLogin} onGoToCatalog={onGoToCatalog} />);

    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getByAltText('Logo SIAPT UNAND')).toHaveAttribute('src', '/siapt_logo.png');
    expect(screen.getByText(/Sistem Informasi Perpustakaan Terpadu/i)).toBeInTheDocument();
    expect(screen.getByText(/Selamat Datang di/i)).toBeInTheDocument();
    expect(screen.getByText('SIAPT UNAND')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Login' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Katalog Buku' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Halaman Login/i }));
    expect(onGoToLogin).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Buka Katalog Buku/i }));
    expect(onGoToCatalog).toHaveBeenCalledTimes(1);
  });
});

describe('KatalogPublik', () => {
  it('supports public navigation, loading/error retry, multi-criteria search, filter modal, and reset without login or borrowing buttons', () => {
    const onRefresh = vi.fn();
    const onBackToLanding = vi.fn();

    const { rerender } = render(
      <KatalogPublik
        collections={[]}
        isLoadingCollections={true}
        collectionError="Koneksi gagal"
        onRefreshCollections={onRefresh}
        onBackToLanding={onBackToLanding}
      />
    );

    expect(screen.getByText(/Sedang memuat katalog koleksi/i)).toBeInTheDocument();
    expect(screen.getByText(/Koneksi gagal/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Coba Lagi' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    expect(screen.getByAltText('Logo SIAPT UNAND')).toHaveAttribute('src', '/siapt_logo.png');
    fireEvent.click(screen.getByRole('button', { name: /Kembali ke Beranda/i }));
    expect(onBackToLanding).toHaveBeenCalledTimes(1);

    // Pastikan tombol Login tidak ditampilkan di header katalog buku publik
    expect(screen.queryByRole('button', { name: /Login/i })).not.toBeInTheDocument();

    const books = makeBooks(5);
    rerender(
      <KatalogPublik
        collections={books}
        dbCategories={['Ilmu Komputer', 'Sastra & Fiksi']}
        isLoadingCollections={false}
        onRefreshCollections={onRefresh}
        onBackToLanding={onBackToLanding}
      />
    );

    // Pastikan tidak ada fitur peminjaman pada halaman katalog publik
    expect(screen.queryByRole('button', { name: /Pinjam Mandiri/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Buku Dipinjam:/i)).not.toBeInTheDocument();

    const select = screen.getByLabelText('Cari:');
    const input = screen.getByPlaceholderText(/Cari judul, penulis, ISBN/i);

    fireEvent.change(select, { target: { value: 'judul' } });
    expect(screen.getByPlaceholderText('Ketik judul buku...')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Buku Umum 4' } });
    expect(screen.getByRole('heading', { level: 3, name: 'Buku Umum 4' })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'penulis' } });
    fireEvent.change(input, { target: { value: 'Penulis 1' } });
    expect(screen.getByRole('heading', { level: 3, name: 'Buku Umum 1' })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'isbn' } });
    fireEvent.change(input, { target: { value: '9780000000002' } });
    expect(screen.getByRole('heading', { level: 3, name: 'Buku Umum 2' })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'penerbit' } });
    fireEvent.change(input, { target: { value: 'Penerbit 3' } });
    expect(screen.getByRole('heading', { level: 3, name: 'Buku Umum 3' })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'kategori' } });
    fireEvent.change(input, { target: { value: 'Sastra' } });
    expect(screen.getByRole('heading', { level: 3, name: 'Buku Umum 1' })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'all' } });
    fireEvent.change(input, { target: { value: 'TidakDitemukanXYZ' } });
    expect(screen.getByText(/Tidak ada koleksi buku yang cocok/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset Pencarian' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Buku Umum 5' })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Buku' } });
    fireEvent.click(screen.getByTitle('Bersihkan pencarian'));
    expect(input.value).toBe('');

    // Filter modal kategori + hanya tersedia + tombol reset/terapkan
    fireEvent.click(screen.getByRole('button', { name: /Kategori: Semua/i }));
    const filterDialog = screen.getByRole('dialog', { name: 'Filter Kategori Koleksi' });
    fireEvent.click(within(filterDialog).getByRole('checkbox'));
    fireEvent.change(within(filterDialog).getByRole('combobox'), {
      target: { value: 'Ilmu Komputer' },
    });
    expect(screen.queryByRole('dialog', { name: 'Filter Kategori Koleksi' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Semua Filter' }));

    fireEvent.click(screen.getByRole('button', { name: /Kategori: Semua/i }));
    const filterDialog2 = screen.getByRole('dialog', { name: 'Filter Kategori Koleksi' });
    fireEvent.click(within(filterDialog2).getByRole('button', { name: 'Reset Filter' }));
    expect(screen.queryByRole('dialog', { name: 'Filter Kategori Koleksi' })).not.toBeInTheDocument();
  });

  it('paginates books (16 per page) and shows read-only book detail modal without borrowing CTA', () => {
    const books = makeBooks(18);
    render(<KatalogPublik collections={books} />);

    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(16);
    expect(screen.getByRole('heading', { level: 3, name: 'Clean Code' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: 'Buku Umum 1' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Selanjutnya/i }));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 3, name: 'Buku Umum 1' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sebelumnya/i }));
    expect(screen.getByRole('heading', { level: 3, name: 'Clean Code' })).toBeInTheDocument();

    // Klik Lihat Detail Buku pada buku pertama (Clean Code)
    const detailBtns = screen.getAllByRole('button', { name: /Lihat Detail Buku/i });
    fireEvent.click(detailBtns[0]);

    const dialog = screen.getByRole('dialog', { name: 'Informasi Koleksi Buku' });
    expect(within(dialog).getByText('EKS-001')).toBeInTheDocument();
    expect(within(dialog).getByText('EKS-002')).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: /Pinjam Mandiri/i })
    ).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Tutup' }));
    expect(screen.queryByRole('dialog', { name: 'Informasi Koleksi Buku' })).not.toBeInTheDocument();
  });
});
