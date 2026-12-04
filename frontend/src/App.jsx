import { useState, useEffect, useCallback, useRef } from 'react';
import './App.css';

import Navbar from './components/Navbar.jsx';
import Sidebar from './components/ui/PortalSidebar.jsx';
import ChatbotWidget from './components/ChatbotWidget.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import { LandingPage, KatalogPublik } from './pages/publik/index.jsx';
import AnggotaPage from './pages/anggota/index.jsx';
import PustakawanPage from './pages/pustakawan/index.jsx';
import PengelolaPage from './pages/pengelola/index.jsx';
import AdminPage from './pages/admin/index.jsx';
import ProfilSaya from './pages/profil/ProfilSaya.jsx';
import PermintaanLayanan from './pages/pustakawan/PermintaanLayanan.jsx';
import useSession from './hooks/useSession.js';
import { aturPengenalSementara } from './services/apiClient.js';

import {
  initialLoans,
} from './mockData.js';

// Menu Profil saya tersedia untuk semua peran (lihat PortalSidebar)
const MENU_PROFIL = 'profil';

// Default menu per role
const getDefaultMenuForRole = (role) => {
  switch (role) {
    case 'Anggota':
      return 'beranda';
    case 'Pustakawan':
      return 'daftar-koleksi';
    case 'Pengelola':
      return 'dashboard-analitik';
    case 'Admin':
      return 'home';
    default:
      return 'beranda';
  }
};

export default function App() {
  // Session dari backend (menggantikan login mock lama)
  const { user, loading, sessionError, retrySession, login, logout } = useSession();
  const [logoutError, setLogoutError] = useState('');
  // Perubahan nama/pengenal akun sendiri (Admin) yang belum tercermin di session backend
  const [perubahanAkun, setPerubahanAkun] = useState(null);
  const currentUser = user ? { ...user, ...perubahanAkun } : null;
  // Nomor sesi login: naik setiap login/logout. Hasil simpan yang selesai setelah sesinya
  // berganti tidak boleh mengubah identitas sesi yang baru.
  const sesiAktifRef = useRef(0);
  const [idSesi, setIdSesi] = useState(0);
  // Penyimpanan akun sendiri yang sedang berjalan (milik seluruh sesi, bukan milik halaman),
  // agar tetap tercatat walau halaman Kelola Akun ditutup lalu dibuka lagi.
  const simpanSendiriRef = useRef(null);
  const gantiSesi = () => {
    sesiAktifRef.current += 1;
    setIdSesi(sesiAktifRef.current);
    simpanSendiriRef.current = null; // sesi baru tidak ikut terkunci oleh penyimpanan sesi lama
    setPerubahanAkun(null);
  };

  // Bypass auth sementara (lihat services/apiClient.js): identitas mengikuti akun session
  const pengenalSesi = user?.pengenal;
  useEffect(() => {
    if (pengenalSesi) aturPengenalSementara(pengenalSesi);
  }, [pengenalSesi]);

  // Active Menu State
  const [activeMenu, setActiveMenu] = useState('beranda');
  // Tampilan publik saat belum login: 'landing' | 'login' | 'katalog'
  const [publicView, setPublicView] = useState('landing');

  // Mobile Sidebar Toggle
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Opsi metadata katalog (kategori, penulis, penerbit, lokasi rak) diambil ringan tanpa menarik semua koleksi sekaligus
  const [dbCategories, setDbCategories] = useState([]);
  const [dbAuthors, setDbAuthors] = useState([]);
  const [dbPublishers, setDbPublishers] = useState([]);
  const [dbRaks, setDbRaks] = useState([]);
  const [dbNextBookId, setDbNextBookId] = useState(1);
  const [catalogRefreshTick, setCatalogRefreshTick] = useState(0);

  const [loans] = useState(initialLoans);

  const bumpCatalog = useCallback(() => {
    setCatalogRefreshTick((n) => n + 1);
  }, []);

  const fetchCatalogOptions = useCallback(async () => {
    try {
      const opsiRes = await fetch('/api/koleksi/opsi-form').catch(() => null);
      if (opsiRes && opsiRes.ok) {
        const opsiJson = await opsiRes.json();
        if (opsiJson && opsiJson.success && opsiJson.data) {
          if (Array.isArray(opsiJson.data.kategori)) {
            setDbCategories(opsiJson.data.kategori);
          }
          if (Array.isArray(opsiJson.data.pengarang)) {
            setDbAuthors(opsiJson.data.pengarang);
          }
          if (Array.isArray(opsiJson.data.penerbit)) {
            setDbPublishers(opsiJson.data.penerbit);
          }
          if (Array.isArray(opsiJson.data.lokasi_rak)) {
            setDbRaks(opsiJson.data.lokasi_rak);
          }
          if (opsiJson.data.next_id_koleksi) {
            setDbNextBookId(Number(opsiJson.data.next_id_koleksi));
          }
        }
      }
    } catch {
      // Opsi tambahan gagal dimuat tidak menghalangi tampilan katalog per halaman
    }
  }, []);

  const needsCatalogOptions =
    (!user && publicView === 'katalog') ||
    user?.role === 'Anggota' ||
    user?.role === 'Pustakawan';

  useEffect(() => {
    if (!needsCatalogOptions) return;
    fetchCatalogOptions();
  }, [needsCatalogOptions, fetchCatalogOptions]);

  // Helper menyinkronkan opsi kategori, penulis, penerbit, dan lokasi rak lokal setelah tambah/edit/import
  const syncOptionsWithBooks = (booksArray) => {
    const newCats = [];
    const newAuthors = [];
    const newPubs = [];
    const newRaks = [];
    const existingRakKeys = new Set(dbRaks.map((r) => r.trim().toLowerCase()));

    for (const b of booksArray) {
      if (b.kategori && !dbCategories.includes(b.kategori) && !newCats.includes(b.kategori)) {
        newCats.push(b.kategori);
      }
      if (b.penerbit && !dbPublishers.includes(b.penerbit) && !newPubs.includes(b.penerbit)) {
        newPubs.push(b.penerbit);
      }
      if (b.pengarang) {
        const splitAuthors = String(b.pengarang)
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean);
        for (const a of splitAuthors) {
          if (!dbAuthors.includes(a) && !newAuthors.includes(a)) {
            newAuthors.push(a);
          }
        }
      }
      const rakCandidates = [
        b.lokasi_rak,
        ...(Array.isArray(b.eksemplar) ? b.eksemplar.map((e) => e?.lokasi_rak) : []),
      ];
      for (const rawRak of rakCandidates) {
        const trimmedRak = typeof rawRak === 'string' ? rawRak.trim() : '';
        const lowerKey = trimmedRak.toLowerCase();
        if (trimmedRak && !existingRakKeys.has(lowerKey)) {
          existingRakKeys.add(lowerKey);
          newRaks.push(trimmedRak);
        }
      }
    }

    if (newCats.length > 0) setDbCategories((prev) => Array.from(new Set([...prev, ...newCats])));
    if (newAuthors.length > 0) setDbAuthors((prev) => Array.from(new Set([...prev, ...newAuthors])));
    if (newPubs.length > 0) setDbPublishers((prev) => Array.from(new Set([...prev, ...newPubs])));
    if (newRaks.length > 0) {
      setDbRaks((prev) => {
        const seen = new Set(prev.map((r) => r.trim().toLowerCase()));
        const merged = [...prev];
        for (const rak of newRaks) {
          const key = rak.trim().toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(rak);
          }
        }
        return merged;
      });
    }
  };

  // Setiap kali user berubah (login / logout), reset menu ke default perannya
  useEffect(() => {
    if (user) {
      setActiveMenu(getDefaultMenuForRole(user.role));
    }
    setIsSidebarOpen(false);
  }, [user]);

  // Login Handler: segarkan sinyal katalog setelah berhasil masuk
  const handleLogin = async (pengenal, kataSandi) => {
    const akun = await login(pengenal, kataSandi);
    gantiSesi();
    bumpCatalog();
    return akun;
  };

  // Logout Handler
  const handleLogout = async () => {
    setLogoutError('');
    gantiSesi();
    try {
      await logout();
      aturPengenalSementara(null);
      setIsSidebarOpen(false);
      setPublicView('login');
    } catch {
      aturPengenalSementara(currentUser?.pengenal);
      setLogoutError('Gagal keluar. Kamu masih login, periksa koneksi lalu coba lagi.');
    }
  };

  // Admin mengubah nama/pengenal akunnya sendiri: identitas sesi ikut diperbarui,
  // tetapi hanya jika sesi yang memulai penyimpanan masih aktif.
  const handleAkunSendiriBerubah = useCallback(
    (akun) => {
      if (sesiAktifRef.current !== idSesi) return;
      aturPengenalSementara(akun.pengenal);
      setPerubahanAkun({
        id_pengguna: akun.id_pengguna,
        nama: akun.nama || akun.pengenal,
        pengenal: akun.pengenal,
      });
    },
    [idSesi],
  );

  // Hanya satu penyimpanan akun sendiri per sesi pada satu waktu, sehingga balasan yang datang
  // terlambat tidak bisa menimpa identitas dari penyimpanan yang lebih baru.
  const jalankanSimpanAkunSendiri = useCallback(
    async (simpan) => {
      if (simpanSendiriRef.current) {
        throw new Error('Perubahan akunmu sebelumnya masih diproses. Tunggu sebentar lalu coba lagi.');
      }
      const giliran = {};
      simpanSendiriRef.current = giliran;
      try {
        const akun = await simpan();
        if (akun && simpanSendiriRef.current === giliran) handleAkunSendiriBerubah(akun);
        return akun;
      } finally {
        if (simpanSendiriRef.current === giliran) simpanSendiriRef.current = null;
      }
    },
    [handleAkunSendiriBerubah],
  );

  // Collection Handlers (Terhubung ke Database via REST API)
  const handleAddCollection = async (newBookPayload) => {
    const res = await fetch('/api/koleksi', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-pengenal': currentUser?.pengenal ?? '',
      },
      body: JSON.stringify(newBookPayload),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || json?.message || 'Gagal menyimpan koleksi ke database');
    }

    const createdBook = json.data;
    if (createdBook?.id_koleksi) {
      setDbNextBookId((prev) => Math.max(prev, Number(createdBook.id_koleksi) + 1));
    }
    syncOptionsWithBooks([createdBook]);
    bumpCatalog();
    return createdBook;
  };

  const handleImportCollections = async (itemsArray) => {
    const res = await fetch('/api/koleksi/import', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-pengenal': currentUser?.pengenal ?? '',
      },
      body: JSON.stringify({ items: itemsArray }),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || json?.message || 'Gagal mengimport koleksi ke database');
    }

    const importedBooks = Array.isArray(json.data) ? json.data : [];
    const maxImportedId = importedBooks.reduce(
      (max, b) => Math.max(max, Number(b.id_koleksi) || 0),
      0
    );
    if (maxImportedId > 0) {
      setDbNextBookId((prev) => Math.max(prev, maxImportedId + 1));
    }
    syncOptionsWithBooks(importedBooks);
    bumpCatalog();
    return importedBooks;
  };

  const handleUpdateCollection = async (updatedBookPayload) => {
    const res = await fetch(`/api/koleksi/${updatedBookPayload.id_koleksi}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-pengenal': currentUser?.pengenal ?? '',
      },
      body: JSON.stringify(updatedBookPayload),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || json?.message || 'Gagal memperbarui koleksi di database');
    }

    const updatedBook = json.data;
    syncOptionsWithBooks([updatedBook]);
    bumpCatalog();
    return updatedBook;
  };

  const handleToggleCollectionStatus = async (bookOrId, nextStatus) => {
    const id_koleksi =
      typeof bookOrId === 'object' && bookOrId !== null ? bookOrId.id_koleksi : bookOrId;

    const res = await fetch(`/api/koleksi/${id_koleksi}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-pengenal': currentUser?.pengenal ?? '',
      },
      body: JSON.stringify({ status_aktif: Boolean(nextStatus) }),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(
        json?.error?.message || json?.message || 'Gagal mengubah status aktif koleksi'
      );
    }

    bumpCatalog();
    return json.data;
  };

  const handleDeleteCollection = async (id_koleksi) => {
    const res = await fetch(`/api/koleksi/${id_koleksi}`, {
      method: 'DELETE',
      headers: {
        'x-pengenal': currentUser?.pengenal ?? '',
      },
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || json?.message || 'Gagal menghapus koleksi dari database');
    }

    bumpCatalog();
    return json.data;
  };

  // Sedang mengecek sesi ke backend
  if (loading) {
    return (
      <div className="auth-wrapper">
        <p>Memuat…</p>
      </div>
    );
  }

  // Gagal mengecek sesi (jaringan/server): jangan dianggap belum login
  if (sessionError && !user) {
    return (
      <div className="auth-wrapper">
        <div className="auth-card">
          <div className="alert-error" role="alert">{sessionError}</div>
          <button type="button" className="btn-primary btn-block" onClick={retrySession}>
            Coba lagi
          </button>
        </div>
      </div>
    );
  }

  // Belum login: tampilkan landing page publik, katalog buku umum, atau halaman login
  if (!user) {
    if (publicView === 'katalog') {
      return (
        <KatalogPublik
          serverPagination
          refreshKey={catalogRefreshTick}
          dbCategories={dbCategories}
          onRefreshCollections={fetchCatalogOptions}
          onBackToLanding={() => setPublicView('landing')}
        />
      );
    }

    if (publicView === 'login') {
      return (
        <LoginPage
          onLogin={handleLogin}
          onBackToLanding={() => setPublicView('landing')}
        />
      );
    }

    return (
      <LandingPage
        onGoToLogin={() => setPublicView('login')}
        onGoToCatalog={() => setPublicView('katalog')}
      />
    );
  }

  return (
    <div className="app-root-layout">
      {/* Navbar Atas */}
      <Navbar
        currentUser={currentUser}
        sidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        onLogout={handleLogout}
      />

      <div className="app-main-layout">
        {/* Sidebar Navigasi Berdasarkan Peran */}
        <Sidebar
          role={user.role}
          activeMenu={activeMenu}
          onSelectMenu={(menuId) => setActiveMenu(menuId)}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
        />

        {/* Konten Halaman Berdasarkan Peran */}
        <main className={`app-content-body${user.role === 'Anggota' ? ' member-content' : ''}`}>
          {logoutError && (
            <div className="alert-error" role="alert">
              {logoutError}{' '}
              <button type="button" className="btn-outline-sm" onClick={handleLogout}>
                Coba keluar lagi
              </button>
            </div>
          )}

          {/* Profil saya: satu halaman untuk semua peran */}
          {activeMenu === MENU_PROFIL && <ProfilSaya onSimpanAkunSendiri={jalankanSimpanAkunSendiri} />}

          {user.role === 'Anggota' && activeMenu !== MENU_PROFIL && (
            <AnggotaPage
              activeMenu={activeMenu}
              currentUser={currentUser}
              serverPagination
              refreshKey={catalogRefreshTick}
              dbCategories={dbCategories}
              onRefreshCollections={fetchCatalogOptions}
              onOpenCatalog={() => setActiveMenu('beranda')}
              loans={loans}
            />
          )}

          {user.role === 'Pustakawan' && activeMenu !== 'permintaan-layanan' && activeMenu !== MENU_PROFIL && (
            <PustakawanPage
              activeMenu={activeMenu}
              currentUser={currentUser}
              serverPagination
              refreshKey={catalogRefreshTick}
              dbCategories={dbCategories}
              dbAuthors={dbAuthors}
              dbPublishers={dbPublishers}
              dbRaks={dbRaks}
              nextBookId={dbNextBookId}
              onRefreshCollections={fetchCatalogOptions}
              onAddCollection={handleAddCollection}
              onImportCollections={handleImportCollections}
              onUpdateCollection={handleUpdateCollection}
              onToggleCollectionStatus={handleToggleCollectionStatus}
              onDeleteCollection={handleDeleteCollection}
              loans={loans}
            />
          )}

          {user.role === 'Pustakawan' && activeMenu === 'permintaan-layanan' && (
            <PermintaanLayanan />
          )}

          {user.role === 'Pengelola' && activeMenu !== MENU_PROFIL && <PengelolaPage activeMenu={activeMenu} />}

          {user.role === 'Admin' && activeMenu !== MENU_PROFIL && (
            <AdminPage
              activeMenu={activeMenu}
              currentUser={currentUser}
              onSelectMenu={setActiveMenu}
              onSimpanAkunSendiri={jalankanSimpanAkunSendiri}
            />
          )}
        </main>
      </div>

      {/* Chatbot hanya untuk Anggota */}
      {user.role === 'Anggota' && <ChatbotWidget />}
    </div>
  );
}
