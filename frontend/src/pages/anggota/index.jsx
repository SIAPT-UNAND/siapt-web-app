import { useEffect, useState } from 'react';
import BerandaKoleksi from './BerandaKoleksi.jsx';
import PeminjamanMandiri from './PeminjamanMandiri.jsx';
import PeringatanPinjam from './PeringatanPinjam.jsx';
import InformasiPeminjaman from './InformasiPeminjaman.jsx';
import { Ikon } from './ikonPeminjaman.jsx';
import {
  ambilKetentuanPeminjaman,
  cekKelayakanPinjam,
  pinjamMandiri,
} from '../../api/peminjaman.js';

export default function AnggotaPage({
  activeMenu,
  currentUser,
  serverPagination = false,
  refreshKey = 0,
  collections,
  dbCategories,
  isLoadingCollections,
  collectionError,
  onRefreshCollections,
  onOpenCatalog,
  loans,
}) {
  const [cart, setCart] = useState([]);
  const [ketentuan, setKetentuan] = useState(null);
  const [hasilPinjam, setHasilPinjam] = useState([]);
  const [sedangMemproses, setSedangMemproses] = useState(false);
  const [sedangMengecek, setSedangMengecek] = useState(false);
  const [peringatan, setPeringatan] = useState(null);
  const [bukuDitambahkan, setBukuDitambahkan] = useState(null);
  const [checkoutTick, setCheckoutTick] = useState(0);

  // Ketentuan peminjaman diambil dari konfigurasi sistem (backend)
  useEffect(() => {
    let aktif = true;
    ambilKetentuanPeminjaman(currentUser?.pengenal)
      .then((data) => aktif && setKetentuan(data))
      .catch(() => aktif && setKetentuan(null));
    return () => {
      aktif = false;
    };
  }, [currentUser?.pengenal]);

  useEffect(() => {
    if (!bukuDitambahkan) return;
    const timer = setTimeout(() => setBukuDitambahkan(null), 3000);
    return () => clearTimeout(timer);
  }, [bukuDitambahkan]);

  /**
   * Memasukkan buku ke keranjang setelah dicek ke database
   * (akun, denda, stok, dan sisa kuota). Jika tidak bisa, tampilkan popup.
   * Mengembalikan judul buku jika berhasil, atau null jika gagal.
   */
  const tambahKeKeranjang = async (input, judulArg) => {
    const isOpsi = typeof input === 'object' && input !== null;
    const kodeEksemplar = isOpsi ? input.kodeEksemplar?.trim() : String(input || '').trim();
    const kodeKoleksi = isOpsi ? input.kodeKoleksi?.trim() : '';
    const judulDiketahui = isOpsi ? input.judulDiketahui : judulArg;
    const kode = kodeEksemplar || kodeKoleksi;
    if (!kode || sedangMengecek || sedangMemproses) return null;
    setBukuDitambahkan(null);

    const sudahDiKeranjang = cart.some((item) =>
      kodeEksemplar
        ? item.kode_eksemplar?.toLowerCase() === kodeEksemplar.toLowerCase()
        : item.kode_koleksi?.toLowerCase() === kodeKoleksi.toLowerCase(),
    );
    if (sudahDiKeranjang) {
      setPeringatan({ judul: judulDiketahui, pesan: 'Buku ini sudah ada di keranjang.' });
      return null;
    }

    setSedangMengecek(true);
    try {
      const data = await cekKelayakanPinjam(
        currentUser?.pengenal,
        kodeEksemplar ? { kodeEksemplar } : { kodeKoleksi },
      );

      const resolvedKodeEks = data.eksemplar?.kode_eksemplar || kodeEksemplar || null;
      const duplikatHasil = cart.some((item) =>
        resolvedKodeEks && item.kode_eksemplar
          ? item.kode_eksemplar.toLowerCase() === resolvedKodeEks.toLowerCase()
          : item.id_koleksi === data.koleksi.id_koleksi,
      );
      if (duplikatHasil) {
        setPeringatan({ judul: data.koleksi.judul, pesan: 'Buku ini sudah ada di keranjang.' });
        return null;
      }

      if (cart.length >= data.sisa_kuota) {
        const dipinjam = data.maks_pinjam - data.sisa_kuota;
        setPeringatan({
          judul: data.koleksi.judul,
          pesan:
            data.sisa_kuota > 0
              ? `Kuota peminjaman kamu tinggal ${data.sisa_kuota} buku (sedang meminjam ${dipinjam} dari maksimal ${data.maks_pinjam}), dan keranjang sudah terisi ${cart.length} buku.`
              : `Kuota peminjaman kamu sudah penuh (${dipinjam} dari maksimal ${data.maks_pinjam}).`,
        });
        return null;
      }

      setCart((sebelum) => [
        ...sebelum,
        {
          id_koleksi: data.koleksi.id_koleksi,
          kode_koleksi: data.koleksi.kode_koleksi,
          kode_eksemplar: resolvedKodeEks,
          via_kode_eksemplar: Boolean(kodeEksemplar),
          judul: data.koleksi.judul,
          sampul: data.koleksi.sampul,
          lokasi_rak: data.lokasi_rak,
          kunci_idempotensi: crypto.randomUUID(),
        },
      ]);
      setBukuDitambahkan({ judul: data.koleksi.judul });
      return data.koleksi.judul;
    } catch (err) {
      setPeringatan({ judul: judulDiketahui, pesan: err.message });
      return null;
    } finally {
      setSedangMengecek(false);
    }
  };

  // Tombol "Tambah ke keranjang" di katalog memakai kode eksemplar yang dipilih anggota (fallback kode koleksi jika data ringkas)
  const handleAddToCartDariKatalog = (koleksi, eksemplarDipilih = null) => {
    if (eksemplarDipilih?.kode_eksemplar) {
      tambahKeKeranjang({
        kodeEksemplar: eksemplarDipilih.kode_eksemplar,
        judulDiketahui: koleksi.judul,
      });
      return;
    }
    tambahKeKeranjang({
      kodeKoleksi: koleksi.kode_koleksi,
      judulDiketahui: koleksi.judul,
    });
  };

  const handleRemoveFromCart = (key) => {
    setCart(
      cart.filter((c) => (c.kode_eksemplar ? c.kode_eksemplar !== key : c.id_koleksi !== key)),
    );
  };

  // Setiap buku di keranjang dicatat sebagai satu transaksi (BR-02).
  // Backend tetap memeriksa ulang, misalnya jika stok keburu dipinjam orang lain.
  const handleConfirmCheckout = async () => {
    if (cart.length === 0 || sedangMemproses) return;
    setSedangMemproses(true);
    setHasilPinjam([]);

    const hasil = [];
    const hasilTidakDiketahui = [];
    for (const item of cart) {
      try {
        const data = await pinjamMandiri(currentUser?.pengenal, {
          kodeEksemplar: item.via_kode_eksemplar ? item.kode_eksemplar : undefined,
          kodeKoleksi: item.via_kode_eksemplar ? undefined : item.kode_koleksi,
          kunciIdempotensi: item.kunci_idempotensi,
        });
        hasil.push({ judul: item.judul, berhasil: true, data });
      } catch (err) {
        hasil.push({ judul: item.judul, berhasil: false, pesan: err.message });
        if (err.hasilPermintaanTidakDiketahui) {
          hasilTidakDiketahui.push(item);
        }
      }
    }

    setHasilPinjam(hasil);
    setCart(hasilTidakDiketahui);
    setSedangMemproses(false);
    if (hasil.some((h) => h.berhasil)) {
      setCheckoutTick((n) => n + 1);
    }
  };

  return (
    <div className="page-container">
      {activeMenu === 'beranda' && (
        <BerandaKoleksi
          serverPagination={serverPagination}
          refreshKey={refreshKey + checkoutTick}
          collections={collections}
          dbCategories={dbCategories}
          cart={cart}
          isLoadingCollections={isLoadingCollections}
          collectionError={collectionError}
          onRefreshCollections={onRefreshCollections}
          loans={loans}
          onAddToCart={handleAddToCartDariKatalog}
        />
      )}

      {activeMenu === 'peminjaman-mandiri' && (
        <PeminjamanMandiri
          cart={cart}
          ketentuan={ketentuan}
          hasilPinjam={hasilPinjam}
          sedangMemproses={sedangMemproses}
          sedangMengecek={sedangMengecek}
          onAddToCart={tambahKeKeranjang}
          onRemoveFromCart={handleRemoveFromCart}
          onConfirmCheckout={handleConfirmCheckout}
          onOpenCatalog={onOpenCatalog}
          onTutupHasil={() => setHasilPinjam([])}
        />
      )}

      {activeMenu === 'informasi-peminjaman' && (
        <InformasiPeminjaman currentUser={currentUser} />
      )}

      <div className="toast-floating-wrapper pm-cart-toast" role="status" aria-live="polite" aria-atomic="true">
        {bukuDitambahkan && (
          <div className="toast-floating-card toast-floating-success">
            <span className="toast-floating-icon" aria-hidden="true">
              <Ikon nama="check" ukuran={16} />
            </span>
            <span className="toast-floating-msg">{bukuDitambahkan.judul} berhasil ditambahkan ke keranjang.</span>
          </div>
        )}
      </div>
      <PeringatanPinjam peringatan={peringatan} onClose={() => setPeringatan(null)} />
    </div>
  );
}
