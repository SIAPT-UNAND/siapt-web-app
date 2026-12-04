import { Badge, Button, PageHeader, EmptyState, SearchGroup, DataTable, Pagination } from '../../components/ui/Display.jsx';
import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import BookCover from '../../components/BookCover.jsx';
import useCatalogPagination from '../../hooks/useCatalogPagination.js';
import {
  formatEksemplarStatusLabel,
  getEksemplarStatusPillClass,
} from '../../utils/eksemplarStatus.js';

const ITEMS_PER_PAGE = 15; // Maksimal 15 buku per halaman untuk Beranda Anggota

export default function BerandaKoleksi({
  serverPagination = false,
  refreshKey = 0,
  collections = [],
  dbCategories = [],
  cart = [],
  isLoadingCollections = false,
  collectionError = null,
  onRefreshCollections,
  loans = [],
  onAddToCart,
}) {
  // State Pencarian Multi-Kriteria (Identik dengan Katalog Pustakawan)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchBy, setSearchBy] = useState('all'); // 'all' | 'judul' | 'penulis' | 'isbn' | 'penerbit' | 'kategori'
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  // State Pagination (Maksimal 15 buku per halaman)
  const [currentPage, setCurrentPage] = useState(1);

  // State Detail Modal Buku & Modal Pilih Eksemplar
  const [selectedBookForDetail, setSelectedBookForDetail] = useState(null);
  const [selectedBookForEksemplar, setSelectedBookForEksemplar] = useState(null);

  const handleRequestAddToCart = (book) => {
    if (!book || !onAddToCart) return;
    if (Array.isArray(book.eksemplar) && book.eksemplar.length > 0) {
      setSelectedBookForEksemplar(book);
      return;
    }
    onAddToCart(book);
  };

  const handleSelectEksemplarToCart = (book, eks) => {
    if (!book || !eks || !onAddToCart) return;
    onAddToCart(book, eks);
    setSelectedBookForEksemplar(null);
  };

  const {
    items: paginatedCollections,
    totalFiltered,
    totalPages,
    safeCurrentPage,
    startIndex,
    isLoading,
    error: activeError,
    stats,
    refresh: handleRefreshCatalog,
  } = useCatalogPagination({
    serverPagination,
    collections,
    itemsPerPage: ITEMS_PER_PAGE,
    currentPage,
    onPageChange: setCurrentPage,
    searchQuery,
    searchBy,
    selectedCategory,
    onlyAvailable,
    isLoadingExternal: isLoadingCollections,
    externalError: collectionError,
    onRefreshExternal: onRefreshCollections,
    refreshKey,
  });

  const canRefresh = serverPagination || Boolean(onRefreshCollections);

  // Daftar kategori murni diambil dari Database (tabel kategori & koleksi di database)
  const allCategoryNames = Array.from(
    new Set([
      ...dbCategories,
      ...collections.map((item) => item.kategori).filter(Boolean),
      ...paginatedCollections.map((item) => item.kategori).filter(Boolean),
    ])
  );
  const categories = ['Semua', ...allCategoryNames];

  return (
    <section className="catalog-section">
      {/* Header Halaman Anggota */}
      <PageHeader className="page-header-row">
        <div>
          <h2 className="page-title">Katalog</h2>
          <p className="page-subtitle">Cari buku dan referensi Perpustakaan UNAND.</p>
        </div>
        <div className="header-actions-group">
          {canRefresh && (
            <button
              type="button"
              className="btn-outline-sm"
              onClick={handleRefreshCatalog}
              disabled={isLoading}
              title="Muat ulang katalog"
            >
              {isLoading ? 'Memuat...' : 'Muat ulang'}
            </button>
          )}
          {/* <div className="active-loans-badge">
            <span>Buku Dipinjam: </span>
            <strong>{loans.filter((l) => l.status !== 'SELESAI').length} / 3</strong>
          </div> */}
        </div>
      </PageHeader>

      {/* Bar Pencarian Multi-Kriteria & Filter (Sama seperti Katalog Pustakawan) */}
      <div className="search-filter-bar">
        {/* Dropdown Kriteria Pencarian: Judul, Penulis, ISBN, Penerbit, Kategori */}
        <div className="search-criteria-wrapper">
          <label htmlFor="anggota-search-criteria" className="search-criteria-label">
            Cari berdasarkan
          </label>
          <select
            id="anggota-search-criteria"
            className="search-criteria-select"
            value={searchBy}
            onChange={(e) => {
              setSearchBy(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Semua kriteria</option>
            <option value="judul">Judul buku</option>
            <option value="penulis">Penulis / pengarang</option>
            <option value="isbn">ISBN</option>
            <option value="penerbit">Penerbit</option>
            <option value="kategori">Kategori</option>
          </select>
        </div>

        {/* Input Kata Kunci Pencarian */}
        <SearchGroup inputId="cari-katalog-operasi" label="Kata kunci">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            id="cari-katalog-operasi"
            type="text"
            className="search-input"
            placeholder={
              searchBy === 'judul'
                ? 'Ketik judul buku...'
                : searchBy === 'penulis'
                ? 'Ketik nama penulis / pengarang...'
                : searchBy === 'isbn'
                ? 'Ketik nomor ISBN...'
                : searchBy === 'penerbit'
                ? 'Ketik nama penerbit...'
                : searchBy === 'kategori'
                ? 'Ketik kategori koleksi...'
                : 'Judul, penulis, atau ISBN'
            }
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
          />
          {searchQuery && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={() => {
                setSearchQuery('');
                setCurrentPage(1);
              }}
              title="Bersihkan pencarian"
            >
              &times;
            </button>
          )}
        </SearchGroup>

        {/* Tombol Trigger Filter Kategori (Sama seperti Pustakawan) */}
        <button
          type="button"
          className={`btn-filter-trigger ${
            selectedCategory !== 'Semua' || onlyAvailable ? 'has-active-filter' : ''
          }`}
          onClick={() => setIsFilterModalOpen(true)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
          </svg>
          <span>Kategori: {selectedCategory}</span>
          {onlyAvailable && <span className="filter-count-dot"></span>}
        </button>
      </div>

      {/* Info Status Filter Aktif (Sama seperti Pustakawan) */}
      {(searchQuery || selectedCategory !== 'Semua' || onlyAvailable || searchBy !== 'all') && (
        <div className="search-status-bar">
          <span>
            Menampilkan <strong>{totalFiltered}</strong> dari {stats.totalJudul} koleksi
            {searchQuery && (
              <> untuk pencarian &quot;<em>{searchQuery}</em>&quot; (berdasarkan {
                searchBy === 'all'
                  ? 'semua kriteria'
                  : searchBy === 'judul'
                  ? 'judul'
                  : searchBy === 'penulis'
                  ? 'penulis'
                  : searchBy === 'isbn'
                  ? 'ISBN'
                  : searchBy === 'penerbit'
                  ? 'penerbit'
                  : 'kategori'
              })</>
            )}
            {selectedCategory !== 'Semua' && (
              <> pada kategori &quot;<strong>{selectedCategory}</strong>&quot;</>
            )}
            {onlyAvailable && <> (hanya yang tersedia)</>}
          </span>
          <button
            type="button"
            className="btn-reset-filters"
            onClick={() => {
              setSearchQuery('');
              setSearchBy('all');
              setSelectedCategory('Semua');
              setOnlyAvailable(false);
              setCurrentPage(1);
            }}
          >
            Reset Semua Filter
          </button>
        </div>
      )}

      {/* Pesan Error Koneksi Database jika ada */}
      {activeError && (
        <div className="search-status-bar search-status-bar--error">
          <span>⚠️ {activeError}</span>
          {canRefresh && (
            <button type="button" className="btn-reset-filters" onClick={handleRefreshCatalog}>
              Coba Lagi
            </button>
          )}
        </div>
      )}

      {/* Grid Kartu Koleksi Buku (Maksimal 15 Buku per Halaman, Buku Terbaru di Paling Atas) */}
      <div className="collection-grid">
        {isLoading ? (
          <div className="empty-state-card">
            <p>Sedang memuat katalog koleksi…</p>
          </div>
        ) : totalFiltered === 0 ? (
          <EmptyState className="empty-state-card">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
            </svg>
            <p>Tidak ada koleksi buku yang cocok dengan kriteria pencarian.</p>
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => {
                setSearchQuery('');
                setSearchBy('all');
                setSelectedCategory('Semua');
                setOnlyAvailable(false);
                setCurrentPage(1);
              }}
            >
              Reset pencarian
            </button>
          </EmptyState>
        ) : (
          paginatedCollections.map((book) => {
            const isReady = book.stok_tersedia > 0;
            return (
              <article key={book.id_koleksi} className="book-card book-card-with-cover">
                {/* Kontainer Sampul Buku */}
                <div
                  className="book-card-cover-wrapper"
                  onClick={() => setSelectedBookForDetail(book)}
                  title="Klik untuk melihat sinopsis & detail"
                >
                  <BookCover
                    src={book.sampul}
                    title={book.judul}
                    author={book.pengarang}
                    category={book.kategori}
                    size="md"
                    className="catalog-cover"
                  />
                </div>

                {/* Konten Metadata Buku */}
                <div className="book-card-content">
                  <div className="book-card-top">
                    <span className="book-category-tag">{book.kategori}</span>
                    <Badge className={`stock-status-pill ${isReady ? 'available' : 'borrowed'}`} tone={isReady ? 'success' : 'warning'}>
                      {isReady ? `Tersedia (${book.stok_tersedia})` : 'Habis'}
                    </Badge>
                  </div>

                  <h3
                    className="book-title hover-link"
                    title={book.judul}
                    onClick={() => setSelectedBookForDetail(book)}
                  >
                    {book.judul}
                  </h3>
                  <p className="book-author"><strong>{book.pengarang}</strong></p>

                  <div className="book-meta-list">
                    <div className="meta-item">
                      <span className="meta-label">Penerbit</span>
                      <span className="meta-val">
                        {book.penerbit || '-'} {book.tahun_terbit ? `(${book.tahun_terbit})` : ''}
                      </span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">ISBN</span>
                      <span className="meta-val">{book.isbn || '-'}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">Lokasi rak</span>
                      <span className="meta-val text-green-bold">{book.lokasi_rak || '-'}</span>
                    </div>
                  </div>
                </div>

                <div className="book-card-actions">
                  <button
                    type="button"
                    className="btn-outline-sm btn-detail-trigger"
                    onClick={() => setSelectedBookForDetail(book)}
                  >
                    Detail
                  </button>
                  {isReady && (
                    <Button
                      type="button"
                      className="btn-action-primary"
                      onClick={() => handleRequestAddToCart(book)}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                      </svg>
                      <span>Tambah ke keranjang</span>
                    </Button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {!isLoading && totalFiltered > 0 && (
        <Pagination page={safeCurrentPage} pages={totalPages} onChange={setCurrentPage} numbered>
          Menampilkan {startIndex + 1}–{Math.min(startIndex + paginatedCollections.length, totalFiltered)} dari {totalFiltered} buku
        </Pagination>
      )}

      {/* Modal Detail Buku untuk Anggota */}
      <Modal
        isOpen={!!selectedBookForDetail}
        title="Informasi Koleksi Buku"
        size="lg"
        onClose={() => setSelectedBookForDetail(null)}
      >
        {selectedBookForDetail && (
          <div className="book-detail-container">
            <div className="book-detail-header-row">
              <div className="book-detail-cover">
                <BookCover
                  src={selectedBookForDetail.sampul}
                  title={selectedBookForDetail.judul}
                  author={selectedBookForDetail.pengarang}
                  category={selectedBookForDetail.kategori}
                  size="lg"
                />
              </div>

              <div className="book-detail-meta-group">
                <div className="book-detail-badge-row">
                  <span className="code-pill">{selectedBookForDetail.kode_koleksi}</span>
                  <span className="category-badge">{selectedBookForDetail.kategori}</span>
                  <span
                    className={`stock-pill ${
                      selectedBookForDetail.stok_tersedia > 0 ? 'in-stock' : 'out-stock'
                    }`}
                  >
                    {selectedBookForDetail.stok_tersedia > 0
                      ? `${selectedBookForDetail.stok_tersedia} dari ${selectedBookForDetail.total_stok} Eksemplar Tersedia`
                      : 'Habis'}
                  </span>
                </div>

                <h3 className="book-detail-title">{selectedBookForDetail.judul}</h3>
                <p className="book-detail-author">
                  Penulis: <strong>{selectedBookForDetail.pengarang}</strong>
                </p>

                <div className="book-detail-grid">
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Penerbit</span>
                    <strong className="detail-meta-val">{selectedBookForDetail.penerbit || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Tahun Terbit</span>
                    <strong className="detail-meta-val">{selectedBookForDetail.tahun_terbit || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">ISBN</span>
                    <strong className="detail-meta-val">{selectedBookForDetail.isbn || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Nomor Panggil</span>
                    <strong className="detail-meta-val">{selectedBookForDetail.nomor_panggil || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Lokasi Rak</span>
                    <strong className="detail-meta-val text-green-bold">{selectedBookForDetail.lokasi_rak || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Bahasa &amp; Edisi</span>
                    <strong className="detail-meta-val">
                      {selectedBookForDetail.bahasa || 'Indonesia'} {selectedBookForDetail.edisi ? `(${selectedBookForDetail.edisi})` : ''}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {selectedBookForDetail.deskripsi && (
              <div className="book-detail-desc-box">
                <h4 className="desc-heading">Sinopsis &amp; Pokok Bahasan</h4>
                <p className="desc-text">{selectedBookForDetail.deskripsi}</p>
              </div>
            )}

            {Array.isArray(selectedBookForDetail.eksemplar) &&
              selectedBookForDetail.eksemplar.length > 0 && (
                <div className="book-detail-desc-box">
                  <h4 className="desc-heading">
                    Daftar Kode Eksemplar ({selectedBookForDetail.eksemplar.length} Eksemplar)
                  </h4>
                  <div className="eksemplar-table-wrapper">
                    <DataTable className="eksemplar-input-table">
                      <thead>
                        <tr>
                          <th style={{ width: '50px' }}>No</th>
                          <th>Kode Eksemplar</th>
                          <th>Lokasi Rak</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedBookForDetail.eksemplar.map((eks, idx) => (
                          <tr key={eks.id_eksemplar || idx}>
                            <td>{idx + 1}</td>
                            <td>
                              <strong className="code-pill">{eks.kode_eksemplar}</strong>
                            </td>
                            <td>
                              <span className="rak-badge">{eks.lokasi_rak || '-'}</span>
                            </td>
                            <td>
                              <span className={getEksemplarStatusPillClass(eks.status)}>
                                {formatEksemplarStatusLabel(eks.status)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </DataTable>
                  </div>
                </div>
              )}

            <div className="modal-actions-row">
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => setSelectedBookForDetail(null)}
              >
                Tutup
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={selectedBookForDetail.stok_tersedia <= 0}
                onClick={() => {
                  const targetBook = selectedBookForDetail;
                  setSelectedBookForDetail(null);
                  handleRequestAddToCart(targetBook);
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <line x1="12" y1="5" x2="12" y2="19"></line>
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
                <span>
                  {selectedBookForDetail.stok_tersedia > 0
                    ? 'Pinjam Mandiri Sekarang'
                    : 'Stok Tidak Tersedia'}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Filter Kategori & Ketersediaan */}
      <Modal
        isOpen={isFilterModalOpen}
        title="Filter Kategori Koleksi"
        onClose={() => setIsFilterModalOpen(false)}
      >
        <div className="filter-modal-content">
          <div className="form-group">
            <label className="form-label">Pilih Kategori:</label>
            <select
              className="form-control"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
                setIsFilterModalOpen(false);
              }}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="checkbox-container">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => {
                  setOnlyAvailable(e.target.checked);
                  setCurrentPage(1);
                }}
              />
              <span className="checkbox-label">
                Hanya tampilkan buku yang sedang tersedia (stok &gt; 0)
              </span>
            </label>
          </div>

          <div className="modal-actions-row">
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => {
                setSelectedCategory('Semua');
                setOnlyAvailable(false);
                setCurrentPage(1);
                setIsFilterModalOpen(false);
              }}
            >
              Reset Kategori
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setIsFilterModalOpen(false)}
            >
              Tutup
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Pilih Eksemplar Sebelum Masuk Keranjang */}
      <Modal
        isOpen={Boolean(selectedBookForEksemplar)}
        title="Pilih Eksemplar untuk Keranjang"
        size="xl"
        onClose={() => setSelectedBookForEksemplar(null)}
      >
        {selectedBookForEksemplar && (
          <div className="book-detail-container">
            <div className="book-detail-desc-box">
              <div className="book-detail-badge-row">
                <span className="code-pill">{selectedBookForEksemplar.kode_koleksi}</span>
                <span className="category-badge">{selectedBookForEksemplar.kategori}</span>
              </div>
              <h3 className="book-detail-title">{selectedBookForEksemplar.judul}</h3>
              <p className="book-detail-author">
                Penulis: <strong>{selectedBookForEksemplar.pengarang}</strong>
              </p>
              <p className="form-help-text">
                Pilih kode eksemplar fisik yang tersedia untuk ditambahkan ke keranjang peminjaman mandiri:
              </p>
            </div>

            <div className="eksemplar-table-wrapper">
              <DataTable className="eksemplar-input-table">
                <thead>
                  <tr>
                    <th style={{ width: '50px' }}>No</th>
                    <th>Kode Eksemplar</th>
                    <th>Lokasi Rak</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedBookForEksemplar.eksemplar.map((eks, idx) => {
                    const normalizedStatus = String(eks?.status || 'TERSEDIA')
                      .trim()
                      .toUpperCase();
                    const isAvailable = normalizedStatus === 'TERSEDIA';
                    const isAlreadyInCart = cart.some(
                      (item) =>
                        item.kode_eksemplar &&
                        eks.kode_eksemplar &&
                        item.kode_eksemplar.toLowerCase() === eks.kode_eksemplar.toLowerCase()
                    );
                    return (
                      <tr key={eks.id_eksemplar || eks.kode_eksemplar || idx}>
                        <td>{idx + 1}</td>
                        <td>
                          <strong className="code-pill">{eks.kode_eksemplar}</strong>
                        </td>
                        <td>
                          <span className="rak-badge">{eks.lokasi_rak || '-'}</span>
                        </td>
                        <td>
                          <span className={getEksemplarStatusPillClass(eks.status)}>
                            {formatEksemplarStatusLabel(eks.status)}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className={
                              !isAvailable
                                ? 'btn-eks-unavailable'
                                : isAlreadyInCart
                                ? 'btn-outline-sm'
                                : 'btn-primary'
                            }
                            disabled={!isAvailable || isAlreadyInCart}
                            aria-label={`Pilih eksemplar ${eks.kode_eksemplar}`}
                            onClick={() =>
                              handleSelectEksemplarToCart(selectedBookForEksemplar, eks)
                            }
                          >
                            {isAlreadyInCart
                              ? 'Di keranjang'
                              : isAvailable
                              ? 'Tambahkan'
                              : 'Tidak tersedia'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </div>

            <div className="modal-actions-row">
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => setSelectedBookForEksemplar(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
