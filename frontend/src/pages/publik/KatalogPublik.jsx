import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import BookCover from '../../components/BookCover.jsx';
import { Badge, Button, DataTable, EmptyState, PageHeader, SearchGroup, getPaginationItems } from '../../components/ui/Display.jsx';
import useCatalogPagination from '../../hooks/useCatalogPagination.js';
import './publik.css';

const ITEMS_PER_PAGE = 15; // Maksimal 15 buku per halaman (sama seperti Katalog Anggota)

export default function KatalogPublik({
  serverPagination = false,
  refreshKey = 0,
  collections = [],
  dbCategories = [],
  isLoadingCollections = false,
  collectionError = null,
  onRefreshCollections,
  onBackToLanding,
}) {
  // State Pencarian Multi-Kriteria (sama seperti halaman Anggota)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchBy, setSearchBy] = useState('all'); // 'all' | 'judul' | 'penulis' | 'isbn' | 'penerbit' | 'kategori'
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  // State Pagination (Maksimal 15 buku per halaman)
  const [currentPage, setCurrentPage] = useState(1);

  // State Detail Modal Buku
  const [selectedBookForDetail, setSelectedBookForDetail] = useState(null);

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

  const allCategoryNames = Array.from(
    new Set([
      ...dbCategories,
      ...collections.map((item) => item.kategori).filter(Boolean),
      ...paginatedCollections.map((item) => item.kategori).filter(Boolean),
    ])
  );
  const categories = ['Semua', ...allCategoryNames];

  const resetAllFilters = () => {
    setSearchQuery('');
    setSearchBy('all');
    setSelectedCategory('Semua');
    setOnlyAvailable(false);
    setCurrentPage(1);
  };

  const canRefresh = serverPagination || Boolean(onRefreshCollections);
  const pageItems = getPaginationItems(safeCurrentPage, totalPages);

  return (
    <div className="public-catalog-shell">
      {/* Header Navigasi Publik */}
      <header className="public-catalog-navbar">
        <div className="public-catalog-navbar-inner">
          <div className="public-catalog-nav-left">
            <div className="brand-logo">
              <div className="brand-badge-icon">
                <img
                  src="/siapt_logo.png"
                  alt="Logo SIAPT UNAND"
                  className="brand-logo-img"
                />
              </div>
              <div className="brand-text">
                <span className="brand-title">SIAPT UNAND</span>
                <span className="brand-subtitle">Katalog Buku Publik</span>
              </div>
            </div>
          </div>

          <div className="public-catalog-nav-right">
            {onBackToLanding && (
              <Button
                type="button"
                onClick={onBackToLanding}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="19" y1="12" x2="5" y2="12"></line>
                  <polyline points="12 19 5 12 12 5"></polyline>
                </svg>
                <span>Kembali ke Beranda</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="public-catalog-main">
        <section className="catalog-section">
          {/* Header Katalog Publik */}
          <PageHeader className="page-header-row">
            <div>
              <h1 className="page-title">Katalog Koleksi Pustaka</h1>
              <p className="page-subtitle">
                Cari koleksi umum Perpustakaan UNAND.
              </p>
            </div>
            <div className="header-actions-group">
              {canRefresh && (
                <Button
                  type="button"
                  onClick={handleRefreshCatalog}
                  disabled={isLoading}
                  title="Muat ulang katalog"
                >
                  {isLoading ? 'Memuat...' : 'Muat ulang'}
                </Button>
              )}
            </div>
          </PageHeader>

          {/* Bar Pencarian Multi-Kriteria & Filter (Sama seperti Katalog Anggota) */}
          <div className="search-filter-bar">
            <div className="search-criteria-wrapper">
              <label htmlFor="publik-search-criteria" className="search-criteria-label">
                Cari:
              </label>
              <select
                id="publik-search-criteria"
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

            <SearchGroup inputId="publik-search-query" label="Kata kunci">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                id="publik-search-query"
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
                    : 'Cari judul, penulis, ISBN…'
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

          {/* Info Status Filter Aktif */}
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
                onClick={resetAllFilters}
              >
                Reset Semua Filter
              </button>
            </div>
          )}

          {/* Pesan Error Koneksi Database jika ada */}
          {activeError && (
            <div className="search-status-bar search-status-bar--error" role="alert">
              <span>{activeError}</span>
              {canRefresh && (
                <button type="button" className="btn-reset-filters" onClick={handleRefreshCatalog}>
                  Coba Lagi
                </button>
              )}
            </div>
          )}

          {/* Grid Kartu Koleksi Buku (Khusus Pencarian & Informasi Katalog, Tanpa Peminjaman) */}
          <div className="collection-grid">
            {isLoading ? (
              <EmptyState className="empty-state-card" role="status">
                <p>Sedang memuat katalog koleksi…</p>
              </EmptyState>
            ) : totalFiltered === 0 ? (
              <EmptyState className="empty-state-card">
                <p>Tidak ada koleksi buku yang cocok dengan kriteria pencarian.</p>
                <Button
                  type="button"
                  onClick={resetAllFilters}
                >
                  Reset Pencarian
                </Button>
              </EmptyState>
            ) : (
              paginatedCollections.map((book) => {
                const isReady = book.stok_tersedia > 0;
                return (
                  <article key={book.id_koleksi} className="book-card book-card-with-cover">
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
                      <p className="book-author">
                        <strong>{book.pengarang}</strong>
                      </p>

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
                      <Button type="button" onClick={() => setSelectedBookForDetail(book)}>
                        Lihat detail buku
                      </Button>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Bar Navigasi Halaman (Pagination - Maksimal 15 Buku per Halaman) */}
          {!isLoading && totalFiltered > 0 && (
            <nav className="ui-pagination" aria-label="Paginasi">
              <span className="ui-pagination-caption">
                Menampilkan <strong>{startIndex + 1}</strong>–
                <strong>{Math.min(startIndex + paginatedCollections.length, totalFiltered)}</strong> dari{' '}
                <strong>{totalFiltered}</strong> buku (Halaman {safeCurrentPage} dari {totalPages})
              </span>

              <div className="ui-pagination-controls">
                <Button
                  type="button"
                  size="small"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>

                {pageItems.map((item) =>
                  typeof item === 'number' ? (
                    <Button
                      key={item}
                      type="button"
                      size="small"
                      aria-label={`Halaman ${item}`}
                      aria-current={safeCurrentPage === item ? 'page' : undefined}
                      onClick={() => setCurrentPage(item)}
                    >
                      {item}
                    </Button>
                  ) : (
                    <span key={item} className="ui-pagination-ellipsis" aria-hidden="true">
                      …
                    </span>
                  )
                )}

                <Button
                  type="button"
                  size="small"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Selanjutnya
                </Button>
              </div>
            </nav>
          )}

          {/* Modal Detail Buku Publik (Hanya Informasi Buku & Eksemplar, Tanpa Peminjaman) */}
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
                          : 'Sedang Habis Dipinjam'}
                      </span>
                    </div>

                    <h3 className="book-detail-title">{selectedBookForDetail.judul}</h3>
                    <p className="book-detail-author">
                      Penulis: <strong>{selectedBookForDetail.pengarang}</strong>
                    </p>

                    <div className="book-detail-grid">
                      <div className="detail-meta-cell">
                        <span className="detail-meta-label">Penerbit</span>
                        <strong className="detail-meta-val">
                          {selectedBookForDetail.penerbit || '-'}
                        </strong>
                      </div>
                      <div className="detail-meta-cell">
                        <span className="detail-meta-label">Tahun Terbit</span>
                        <strong className="detail-meta-val">
                          {selectedBookForDetail.tahun_terbit || '-'}
                        </strong>
                      </div>
                      <div className="detail-meta-cell">
                        <span className="detail-meta-label">ISBN</span>
                        <strong className="detail-meta-val">
                          {selectedBookForDetail.isbn || '-'}
                        </strong>
                      </div>
                      <div className="detail-meta-cell">
                        <span className="detail-meta-label">Nomor Panggil</span>
                        <strong className="detail-meta-val">
                          {selectedBookForDetail.nomor_panggil || '-'}
                        </strong>
                      </div>
                      <div className="detail-meta-cell">
                        <span className="detail-meta-label">Lokasi Rak</span>
                        <strong className="detail-meta-val text-green-bold">
                          {selectedBookForDetail.lokasi_rak || '-'}
                        </strong>
                      </div>
                      <div className="detail-meta-cell">
                        <span className="detail-meta-label">Bahasa &amp; Edisi</span>
                        <strong className="detail-meta-val">
                          {selectedBookForDetail.bahasa || 'Indonesia'}{' '}
                          {selectedBookForDetail.edisi ? `(${selectedBookForDetail.edisi})` : ''}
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
                              <th scope="col" style={{ width: '50px' }}>No</th>
                              <th scope="col">Kode eksemplar</th>
                              <th scope="col">Lokasi rak</th>
                              <th scope="col">Status</th>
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
                                  <span
                                    className={`stock-pill ${
                                      eks.status === 'TERSEDIA' ? 'in-stock' : 'out-stock'
                                    }`}
                                  >
                                    {eks.status || 'TERSEDIA'}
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
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setSelectedBookForDetail(null)}
                  >
                    Tutup
                  </Button>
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
                <label className="form-label" htmlFor="publik-filter-category">Kategori</label>
                <select
                  id="publik-filter-category"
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
                <Button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('Semua');
                    setOnlyAvailable(false);
                    setCurrentPage(1);
                    setIsFilterModalOpen(false);
                  }}
                >
                  Reset Filter
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setIsFilterModalOpen(false)}
                >
                  Terapkan Filter
                </Button>
              </div>
            </div>
          </Modal>
        </section>
      </main>
    </div>
  );
}
