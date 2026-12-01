import './publik.css';

export default function LandingPage({ onGoToLogin, onGoToCatalog }) {
  return (
    <div className="public-landing-wrapper">
      <div className="public-landing-bg" aria-hidden="true">
        <div className="public-landing-bg-orb orb-1"></div>
        <div className="public-landing-bg-orb orb-2"></div>
      </div>

      <main className="public-landing-main">
        <div className="public-hero-section">
          <img
            src="/siapt_logo.png"
            alt="Logo SIAPT UNAND"
            className="public-hero-logo"
          />
          <span className="public-hero-eyebrow">
            Sistem Informasi Perpustakaan Terpadu
          </span>
          <h1 className="public-hero-title">
            Selamat Datang di <span>Perpustakaan UNAND</span>
          </h1>

        </div>

        <div className="public-choice-grid">
          {/* Card 1: Login */}
          <article className="public-choice-card card-login">
            <div className="choice-card-top">
              <div className="choice-icon-badge icon-login" aria-hidden="true">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path>
                  <polyline points="10 17 15 12 10 7"></polyline>
                  <line x1="15" y1="12" x2="3" y2="12"></line>
                </svg>
              </div>
              <span className="choice-card-tag">Akun Civitas</span>
            </div>

            <div className="choice-card-body">
              <h2 className="choice-card-title">Login</h2>
              <p className="choice-card-desc">
                Masuk dengan NIM atau NIP untuk layanan peminjaman mandiri, riwayat transaksi,
                dan pengelolaan koleksi perpustakaan.
              </p>
              <ul className="choice-feature-list">
                <li>Peminjaman &amp; riwayat transaksi anggota</li>
                <li>Layanan sirkulasi &amp; manajemen pustakawan</li>
                <li>Dashboard analitik &amp; administrasi</li>
              </ul>
            </div>

            <div className="choice-card-footer">
              <button
                type="button"
                className="btn-primary public-choice-btn"
                onClick={onGoToLogin}
              >
                <span>Masuk ke Halaman Login</span>
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </button>
            </div>
          </article>

          {/* Card 2: Katalog Buku */}
          <article className="public-choice-card card-catalog">
            <div className="choice-card-top">
              <div className="choice-icon-badge icon-catalog" aria-hidden="true">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8"></circle>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
              </div>
              <span className="choice-card-tag tag-public">Akses Umum</span>
            </div>

            <div className="choice-card-body">
              <h2 className="choice-card-title">Katalog Buku</h2>
              <p className="choice-card-desc">
                Telusuri koleksi buku perpustakaan tanpa login. Cek sinopsis, ketersediaan
                stok, nomor panggil, dan lokasi rak secara instan.
              </p>
              <ul className="choice-feature-list">
                <li>Pencarian multi-kriteria (judul, penulis, ISBN, penerbit)</li>
                <li>Filter kategori &amp; ketersediaan stok buku</li>
                <li>Informasi detail eksemplar &amp; lokasi rak</li>
              </ul>
            </div>

            <div className="choice-card-footer">
              <button
                type="button"
                className="public-choice-btn btn-catalog-cta"
                onClick={onGoToCatalog}
              >
                <span>Buka Katalog Buku</span>
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </button>
            </div>
          </article>
        </div>
      </main>

      <footer className="public-landing-footer">
        <span>
          <strong>SIAPT UNAND</strong> — Fasilitas Pencarian Katalog Umum Perpustakaan Universitas
          Andalas
        </span>
      </footer>
    </div>
  );
}
