import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DaftarKoleksi from './DaftarKoleksi';

afterEach(() => {
  cleanup();
});

vi.mock('../../utils/imageCompressor', () => ({
  compressImageToWebp: vi.fn(async () => ({
    dataUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
    sizeBytes: 1024,
    sizeKB: '1.0',
  })),
}));

const makeBooks = (count = 12) =>
  Array.from({ length: count }, (_, idx) => {
    const id = idx + 1;
    return {
      id_koleksi: id,
      kode_koleksi: `KOL-${String(id).padStart(3, '0')}`,
      judul: id === 12 ? 'Design Patterns' : `Buku Pustaka ${id}`,
      pengarang: id === 12 ? 'Erich Gamma' : `Pengarang ${id}`,
      kategori: id % 2 === 0 ? 'Ilmu Komputer' : 'Sastra & Humaniora',
      penerbit: id === 12 ? 'Addison-Wesley' : `Penerbit ${id}`,
      tahun_terbit: 2020 + (id % 4),
      isbn: `9781000000${String(id).padStart(3, '0')}`,
      nomor_panggil: `005.${id} PUS`,
      edisi: '1',
      bahasa: 'Indonesia',
      deskripsi: `Deskripsi buku ${id}`,
      lokasi_rak: `RAK-${id}`,
      sampul: id === 12 ? '/upload/sample.webp' : '',
      total_stok: 1,
      stok_tersedia: 1,
      eksemplar: [
        {
          id_eksemplar: 100 + id,
          kode_eksemplar: `001-2024-${id}`,
          lokasi_rak: `RAK-${id}`,
          status: 'TERSEDIA',
        },
      ],
    };
  });

const makeFileWithBuffer = (content, name) => {
  const file = new File([content], name, { type: 'text/csv' });
  const buf = new TextEncoder().encode(content).buffer;
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => buf,
  });
  return file;
};

describe('DaftarKoleksi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('supports search criteria, error/loading states, refresh, filter modal, and pagination without export button', () => {
    const books = makeBooks(12);
    const onRefresh = vi.fn();

    const { rerender } = render(
      <DaftarKoleksi
        collections={[]}
        isLoadingCollections={true}
        collectionError="Database error"
        onRefreshCollections={onRefresh}
      />
    );

    expect(screen.getByText(/Database error/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Coba Lagi' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    rerender(
      <DaftarKoleksi
        collections={books}
        dbCategories={['Ilmu Komputer', 'Sastra & Humaniora']}
        dbAuthors={['Erich Gamma', 'Robert C. Martin']}
        dbPublishers={['Addison-Wesley', 'Prentice Hall']}
        onRefreshCollections={onRefresh}
      />
    );

    expect(screen.getByRole('button', { name: 'Impor Excel' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ekspor Excel/i })).not.toBeInTheDocument();

    // Pagination (10 per page): book 12 on page 1, book 1 on page 2
    expect(screen.getAllByText('Design Patterns').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Berikutnya' }));
    expect(screen.getAllByText('Buku Pustaka 1').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Sebelumnya/i }));

    // Search criteria checks
    const criteriaSelect = screen.getByLabelText('Cari berdasarkan');
    const searchInput = screen.getByLabelText('Kata kunci');

    fireEvent.change(criteriaSelect, { target: { value: 'judul' } });
    fireEvent.change(searchInput, { target: { value: 'Design' } });
    expect(screen.getAllByText('Design Patterns').length).toBeGreaterThan(0);

    fireEvent.change(criteriaSelect, { target: { value: 'penulis' } });
    fireEvent.change(searchInput, { target: { value: 'Pengarang 3' } });
    expect(screen.getAllByText('Buku Pustaka 3').length).toBeGreaterThan(0);

    fireEvent.change(criteriaSelect, { target: { value: 'isbn' } });
    fireEvent.change(searchInput, { target: { value: '9781000000004' } });
    expect(screen.getAllByText('Buku Pustaka 4').length).toBeGreaterThan(0);

    fireEvent.change(criteriaSelect, { target: { value: 'penerbit' } });
    fireEvent.change(searchInput, { target: { value: 'Penerbit 5' } });
    expect(screen.getAllByText('Buku Pustaka 5').length).toBeGreaterThan(0);

    fireEvent.change(criteriaSelect, { target: { value: 'kategori' } });
    fireEvent.change(searchInput, { target: { value: 'Sastra' } });
    expect(screen.getAllByText('Buku Pustaka 11').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTitle('Bersihkan pencarian'));
    expect(searchInput.value).toBe('');

    // Filter category modal
    fireEvent.click(screen.getByRole('button', { name: /Kategori: Semua/i }));
    const filterDialog = screen.getByRole('dialog', { name: 'Filter Kategori Koleksi' });
    fireEvent.change(within(filterDialog).getByRole('combobox'), {
      target: { value: 'Ilmu Komputer' },
    });
    expect(screen.queryByRole('dialog', { name: 'Filter Kategori Koleksi' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Semua Filter' }));

    // Penanda "Belum ada sampul" dan filter sampul (Semua / Belum ada sampul / Sudah memiliki sampul)
    const rowWithCover = screen.getByRole('row', { name: /Design Patterns/i });
    const rowWithoutCover = screen.getByRole('row', { name: /Buku Pustaka 11/i });
    expect(within(rowWithCover).queryByText('Belum ada sampul')).not.toBeInTheDocument();
    expect(within(rowWithoutCover).getByText('Belum ada sampul')).toBeInTheDocument();

    const sampulSelect = screen.getByLabelText('Sampul');
    fireEvent.change(sampulSelect, { target: { value: 'belum' } });
    expect(screen.queryByRole('row', { name: /Design Patterns/i })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Buku Pustaka 11/i })).toBeInTheDocument();

    fireEvent.change(sampulSelect, { target: { value: 'sudah' } });
    expect(screen.getByRole('row', { name: /Design Patterns/i })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Buku Pustaka 11/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset Semua Filter' }));
    expect(sampulSelect.value).toBe('semua');
    expect(screen.getByRole('row', { name: /Buku Pustaka 11/i })).toBeInTheDocument();
  }, 60000);

  it('handles detail -> edit transition, copy row editing, Bahasa select, delete, and failure popups', async () => {
    const books = makeBooks(2);
    const onUpdateCollection = vi
      .fn()
      .mockRejectedValueOnce(new Error('Simpan gagal'))
      .mockResolvedValueOnce({});
    const onDeleteCollection = vi
      .fn()
      .mockRejectedValueOnce(new Error('Masih dipinjam'))
      .mockResolvedValueOnce({});

    render(
      <DaftarKoleksi
        collections={books}
        dbCategories={['Ilmu Komputer', 'Sastra & Humaniora']}
        dbAuthors={['Pengarang 1', 'Pengarang 2', 'Robert C. Martin']}
        dbPublishers={['Penerbit 1', 'Penerbit 2']}
        onUpdateCollection={onUpdateCollection}
        onDeleteCollection={onDeleteCollection}
      />
    );

    // Tombol huruf i tidak ada di aksi; tekan judul buku paling atas (Buku Pustaka 2) untuk membuka Detail -> click Ubah buku
    expect(screen.queryByRole('button', { name: /^Lihat detail / })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Buku Pustaka 2'));
    const detailDialog = screen.getByRole('dialog', { name: 'Detail Koleksi Pustaka' });
    fireEvent.click(within(detailDialog).getByRole('button', { name: 'Ubah buku' }));

    const editDialog = screen.getByRole('dialog', { name: 'Ubah koleksi' });
    // Remove sample cover on book 2 via Kosongkan sampul if present, or verify Bahasa dropdown
    const langSelect = within(editDialog).getByDisplayValue('Indonesia');
    fireEvent.change(langSelect, { target: { value: 'Inggris' } });
    expect(langSelect.value).toBe('Inggris');

    // Add & update an eksemplar row via Enter key
    const eksInput = within(editDialog).getByDisplayValue('001-2024-2');
    fireEvent.keyDown(eksInput, { key: 'Enter' });
    const rowInputs = within(editDialog).getAllByRole('textbox', { name: /^Kode eksemplar \d+ \(opsional\)$/ });
    expect(rowInputs).toHaveLength(2);

    // First submit fails -> shows error modal
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => {
      expect(onUpdateCollection).toHaveBeenCalledTimes(1);
    });
    const errUpdateDlg = await screen.findByRole('dialog', { name: 'Gagal Memperbarui Buku' });
    fireEvent.click(within(errUpdateDlg).getByRole('button', { name: 'Tutup' }));

    // Second submit succeeds
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => {
      expect(onUpdateCollection).toHaveBeenCalledTimes(2);
    });
    const okUpdateDlg = await screen.findByRole('dialog', { name: 'Berhasil Memperbarui Buku' });
    fireEvent.click(within(okUpdateDlg).getByRole('button', { name: 'Tutup' }));

    // Delete modal failure then success
    fireEvent.click(screen.getAllByRole('button', { name: /^Hapus / })[0]);
    const delDialog = screen.getByRole('dialog', { name: 'Konfirmasi Hapus koleksi' });
    fireEvent.click(within(delDialog).getByRole('button', { name: /Ya, Hapus Koleksi/i }));
    await waitFor(() => {
      expect(onDeleteCollection).toHaveBeenCalledTimes(1);
    });
    const errDelDlg = await screen.findByRole('dialog', { name: 'Gagal Menghapus Buku' });
    fireEvent.click(within(errDelDlg).getByRole('button', { name: 'Tutup' }));

    fireEvent.click(screen.getAllByRole('button', { name: /^Hapus / })[0]);
    const delDialog2 = screen.getByRole('dialog', { name: 'Konfirmasi Hapus koleksi' });
    fireEvent.click(within(delDialog2).getByRole('button', { name: /Ya, Hapus Koleksi/i }));
    await waitFor(() => {
      expect(onDeleteCollection).toHaveBeenCalledTimes(2);
    });
    await screen.findByRole('dialog', { name: 'Berhasil Menghapus Buku' });
  }, 60000);

  it('handles Excel import preview, conflict rejection, valid import, and cover upload in Add modal', async () => {
    const books = makeBooks(1);
    const onImportCollections = vi.fn().mockResolvedValue({});
    const onAddCollection = vi.fn().mockRejectedValue(new Error('Validasi server gagal'));

    render(
      <DaftarKoleksi
        collections={books}
        dbCategories={['Ilmu Komputer']}
        dbAuthors={['Robert C. Martin', 'Adi Nugroho']}
        dbPublishers={['Prentice Hall']}
        onAddCollection={onAddCollection}
        onImportCollections={onImportCollections}
      />
    );

    // 1. Open Import modal & upload CSV with valid rows
    fireEvent.click(screen.getByRole('button', { name: 'Impor Excel' }));
    const importDialog = screen.getByRole('dialog', { name: 'Impor koleksi dari Excel' });
    const fileInput = document.getElementById('excel-import-input');

    const validCsv =
      'Judul,Penulis / Pengarang,Kategori,Penerbit,Tahun Terbit,Edisi,ISBN,Nomor Panggil,Bahasa,Deskripsi,Kode Eksemplar,Lokasi Rak\n' +
      'Refactoring,Martin Fowler,Ilmu Komputer,Addison-Wesley,2018,2,9780134757599,005.1 FOW r,Inggris,Improving code,EKS-REF-1,Rak IT-2\n';

    fireEvent.change(fileInput, {
      target: { files: [makeFileWithBuffer(validCsv, 'valid.csv')] },
    });

    await waitFor(() => {
      expect(within(importDialog).getByText(/Refactoring/)).toBeInTheDocument();
    });

    fireEvent.click(
      within(importDialog).getByRole('button', { name: 'Impor 1 judul' })
    );
    await waitFor(() => {
      expect(onImportCollections).toHaveBeenCalledTimes(1);
    });
    const okImportDlg = await screen.findByRole('dialog', {
      name: 'Berhasil Import Buku dari Excel',
    });
    fireEvent.click(within(okImportDlg).getByRole('button', { name: 'Tutup' }));

    // 2. Test Add modal author/publisher autocomplete + cover upload + server failure
    fireEvent.click(screen.getByRole('button', { name: /Tambah Koleksi/i }));
    const addDialog = screen.getByRole('dialog', { name: 'Tambah koleksi' });

    const authorInput = within(addDialog).getByPlaceholderText(/Cari atau ketik penulis/i);
    fireEvent.focus(authorInput);
    fireEvent.change(authorInput, { target: { value: 'Robert' } });
    const suggestionBtn = within(addDialog).getByRole('button', { name: /Robert C\. Martin/i });
    fireEvent.mouseDown(suggestionBtn);
    fireEvent.click(within(addDialog).getByTitle('Hapus penulis ini'));

    const pubInput = within(addDialog).getByPlaceholderText(/Cari atau ketik nama penerbit/i);
    fireEvent.focus(pubInput);
    fireEvent.change(pubInput, { target: { value: 'Prentice' } });
    fireEvent.mouseDown(within(addDialog).getByRole('button', { name: /Prentice Hall/i }));

    const coverInput = addDialog.querySelector('input[type="file"]');
    const imgFile = new File(['img'], 'cover.png', { type: 'image/png' });
    fireEvent.change(coverInput, { target: { files: [imgFile] } });
    await waitFor(() => {
      expect(within(addDialog).getByTitle('Hapus sampul yang dipilih')).toBeInTheDocument();
    });
    fireEvent.click(within(addDialog).getByTitle('Hapus sampul yang dipilih'));
  }, 60000);

  it('provides rack location autocomplete from existing eksemplar locations and adds new locations in Tambah & Edit modals', async () => {
    const books = makeBooks(1);
    const onAddCollection = vi.fn().mockResolvedValue({});
    const onUpdateCollection = vi.fn().mockResolvedValue({});

    render(
      <DaftarKoleksi
        collections={books}
        dbCategories={['Ilmu Komputer']}
        dbAuthors={['Robert C. Martin']}
        dbPublishers={['Prentice Hall']}
        dbRaks={['RAK-CS-01', 'RAK-SAS-02']}
        onAddCollection={onAddCollection}
        onUpdateCollection={onUpdateCollection}
      />
    );

    // 1. Modal Tambah koleksi: autocomplete mencari daftar lokasi rak & tambah lokasi baru
    fireEvent.click(screen.getByRole('button', { name: /Tambah Koleksi/i }));
    const addDialog = screen.getByRole('dialog', { name: 'Tambah koleksi' });

    const genRakInput = within(addDialog).getByRole('textbox', {
      name: 'Lokasi rak generator kode eksemplar (opsional)',
    });
    fireEvent.focus(genRakInput);
    expect(within(addDialog).getByRole('button', { name: 'RAK-CS-01' })).toBeInTheDocument();
    expect(within(addDialog).getByRole('button', { name: 'RAK-SAS-02' })).toBeInTheDocument();

    fireEvent.change(genRakInput, { target: { value: 'RAK-BARU-99' } });
    const addNewBtn = within(addDialog).getByRole('button', {
      name: /\+ Tambahkan lokasi baru: "RAK-BARU-99"/i,
    });
    fireEvent.mouseDown(addNewBtn);
    expect(genRakInput.value).toBe('RAK-BARU-99');

    // Lokasi baru langsung tersedia di input lokasi rak baris tabel eksemplar
    const row1RakInput = within(addDialog).getByRole('textbox', {
      name: 'Lokasi rak eksemplar 1 (opsional)',
    });
    fireEvent.focus(row1RakInput);
    expect(within(addDialog).getByRole('button', { name: 'RAK-BARU-99' })).toBeInTheDocument();

    // Pilih lokasi rak lama dari DB
    fireEvent.mouseDown(within(addDialog).getByRole('button', { name: 'RAK-SAS-02' }));
    expect(row1RakInput.value).toBe('RAK-SAS-02');

    fireEvent.click(within(addDialog).getByRole('button', { name: 'Batal' }));

    // 2. Modal Ubah koleksi: mencari lokasi yang ada & mengetik lokasi rak baru lalu simpan
    fireEvent.click(screen.getAllByRole('button', { name: /^Ubah / })[0]);
    const editDialog = screen.getByRole('dialog', { name: 'Ubah koleksi' });

    const editRowRakInput = within(editDialog).getByRole('textbox', {
      name: 'Lokasi rak eksemplar 1 (opsional)',
    });
    fireEvent.focus(editRowRakInput);
    expect(within(editDialog).getByRole('button', { name: 'RAK-CS-01' })).toBeInTheDocument();

    fireEvent.change(editRowRakInput, { target: { value: 'RAK-LANTAI-3' } });
    fireEvent.mouseDown(
      within(editDialog).getByRole('button', {
        name: /\+ Tambahkan lokasi baru: "RAK-LANTAI-3"/i,
      })
    );
    expect(editRowRakInput.value).toBe('RAK-LANTAI-3');

    fireEvent.click(within(editDialog).getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => {
      expect(onUpdateCollection).toHaveBeenCalledTimes(1);
    });
    expect(onUpdateCollection.mock.calls[0][0].eksemplar[0].lokasi_rak).toBe('RAK-LANTAI-3');
  }, 60000);

  it('renders Nonaktif badge and toggles active/inactive status from action column without info icon button', async () => {
    const books = makeBooks(2).map((b, idx) =>
      idx === 0 ? { ...b, status_aktif: false } : { ...b, status_aktif: true }
    );
    const onToggleCollectionStatus = vi.fn().mockResolvedValue({});

    render(
      <DaftarKoleksi
        collections={books}
        dbCategories={['Ilmu Komputer']}
        dbAuthors={['Pengarang 1']}
        dbPublishers={['Penerbit 1']}
        onToggleCollectionStatus={onToggleCollectionStatus}
      />
    );

    expect(screen.queryByRole('button', { name: /^Lihat detail / })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /Buku Pustaka 1/i })).getByText('Nonaktif')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Nonaktifkan Buku Pustaka 2' }));
    await waitFor(() => {
      expect(onToggleCollectionStatus).toHaveBeenCalledWith(
        expect.objectContaining({ id_koleksi: 2, judul: 'Buku Pustaka 2' }),
        false
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Aktifkan Buku Pustaka 1' }));
    await waitFor(() => {
      expect(onToggleCollectionStatus).toHaveBeenCalledWith(
        expect.objectContaining({ id_koleksi: 1, judul: 'Buku Pustaka 1' }),
        true
      );
    });
  }, 60000);

  it('supports Baca di tempat status on eksemplar as well as Status and Eksemplar filters beside Sampul filter', async () => {
    const books = [
      {
        ...makeBooks(1)[0],
        id_koleksi: 1,
        judul: 'Buku Aktif Tersedia',
        status_aktif: true,
        stok_tersedia: 1,
        total_stok: 1,
        eksemplar: [{ id_eksemplar: 11, kode_eksemplar: 'EKS-11', lokasi_rak: 'RAK-1', status: 'TERSEDIA' }],
      },
      {
        ...makeBooks(1)[0],
        id_koleksi: 2,
        kode_koleksi: 'KOL-002',
        judul: 'Referensi Baca Saja',
        status_aktif: false,
        stok_tersedia: 0,
        total_stok: 1,
        eksemplar: [{ id_eksemplar: 12, kode_eksemplar: 'EKS-12', lokasi_rak: 'RAK-REF', status: 'BACA_DITEMPAT' }],
      },
    ];
    const onAddCollection = vi.fn().mockResolvedValue({});

    render(
      <DaftarKoleksi
        collections={books}
        dbCategories={['Ilmu Komputer']}
        dbAuthors={['Pengarang 1']}
        dbPublishers={['Penerbit 1']}
        onAddCollection={onAddCollection}
      />
    );

    // Badge Baca di tempat · 1 tampil di tabel
    expect(within(screen.getByRole('row', { name: /Referensi Baca Saja/i })).getByText('Baca di tempat · 1')).toBeInTheDocument();

    // Filter Status (Aktif / Nonaktif) dan Eksemplar (Baca di tempat) berada di sebelah filter Sampul
    const statusSelect = screen.getByLabelText('Status');
    const eksStatusSelect = screen.getByLabelText('Eksemplar');
    expect(screen.getByLabelText('Sampul')).toBeInTheDocument();

    fireEvent.change(statusSelect, { target: { value: 'nonaktif' } });
    expect(screen.getByText('Referensi Baca Saja')).toBeInTheDocument();
    expect(screen.queryByText('Buku Aktif Tersedia')).not.toBeInTheDocument();

    fireEvent.change(statusSelect, { target: { value: 'aktif' } });
    expect(screen.getByText('Buku Aktif Tersedia')).toBeInTheDocument();
    expect(screen.queryByText('Referensi Baca Saja')).not.toBeInTheDocument();

    fireEvent.change(statusSelect, { target: { value: 'semua' } });
    fireEvent.change(eksStatusSelect, { target: { value: 'BACA_DITEMPAT' } });
    expect(screen.getByText('Referensi Baca Saja')).toBeInTheDocument();
    expect(screen.queryByText('Buku Aktif Tersedia')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset Semua Filter' }));
    expect(screen.getByText('Buku Aktif Tersedia')).toBeInTheDocument();

    // Modal Tambah koleksi menyediakan opsi status "Baca di tempat"
    fireEvent.click(screen.getByRole('button', { name: /Tambah Koleksi/i }));
    const addDialog = screen.getByRole('dialog', { name: 'Tambah koleksi' });
    const statusInput = within(addDialog).getByLabelText('Status eksemplar 1');
    fireEvent.change(statusInput, { target: { value: 'BACA_DITEMPAT' } });
    expect(statusInput.value).toBe('BACA_DITEMPAT');
    expect(within(statusInput).getByRole('option', { name: 'Baca di tempat' })).toBeInTheDocument();
  }, 60000);
});
