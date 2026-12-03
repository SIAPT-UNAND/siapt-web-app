import { useEffect, useState } from 'react';
import { PageHeader } from '../../components/ui/Display.jsx';
import { ErrorKolom, KeadaanData, Notifikasi } from '../admin/AdminUI.jsx';
import { formatTanggal, pesanDari } from '../admin/adminUtils.js';
import { ambilProfil, gantiKataSandi, ubahNamaProfil } from '../../services/profilService.js';
import './profil.css';

const PANJANG_MIN_SANDI = 8;

function inisial(nama) {
  const bagian = String(nama ?? '').trim().split(/\s+/).filter(Boolean);
  return ((bagian[0]?.[0] ?? '?') + (bagian[1]?.[0] ?? '')).toUpperCase();
}

function labelPengenal(role) {
  if (role === 'Anggota') return 'NIM';
  return 'NIP / pengenal';
}

function KartuDataAkun({ profil, onSimpanNama }) {
  const [nama, setNama] = useState(profil.nama ?? '');
  const [error, setError] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);
  const berubah = nama.trim() !== (profil.nama ?? '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const rapi = nama.trim();
    if (rapi.length < 2 || rapi.length > 255) {
      setError('Nama wajib diisi (2–255 karakter).');
      return;
    }
    setError('');
    setMenyimpan(true);
    try {
      await onSimpanNama(rapi);
    } catch (err) {
      setError(pesanDari(err));
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <section className="chart-card" aria-labelledby="judul-data-akun">
      <h3 id="judul-data-akun" className="card-heading">Data akun</h3>
      <div className="profil-identitas">
        <span className="profil-avatar" aria-hidden="true">{inisial(profil.nama || profil.pengenal)}</span>
        <div>
          <p className="profil-nama">{profil.nama || profil.pengenal}</p>
          <span className="adm-muted">{profil.role}</span>
        </div>
      </div>
      <dl className="profil-data">
        <dt>{labelPengenal(profil.role)}</dt>
        <dd>{profil.pengenal}</dd>
        <dt>Peran</dt>
        <dd>{profil.role ?? '-'}</dd>
        <dt>Status</dt>
        <dd>
          <span className={`status-pill ${profil.status_aktif ? 'status-returned' : 'status-danger'}`}>
            {profil.status_aktif ? 'Aktif' : 'Nonaktif'}
          </span>
        </dd>
        <dt>Terdaftar sejak</dt>
        <dd>{formatTanggal(profil.dibuat_pada)}</dd>
      </dl>

      <form className="profil-form" onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label className="form-label" htmlFor="profil-nama">Nama lengkap</label>
          <input
            id="profil-nama"
            className="form-control"
            value={nama}
            maxLength={255}
            autoComplete="name"
            onChange={(e) => {
              setNama(e.target.value);
              setError('');
            }}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'profil-nama-error profil-nama-bantuan' : 'profil-nama-bantuan'}
          />
          <span id="profil-nama-bantuan" className="form-hint">
            {labelPengenal(profil.role)}, peran, dan status hanya dapat diubah oleh Admin.
          </span>
          <ErrorKolom id="profil-nama-error" pesan={error} />
        </div>
        <div className="modal-actions-row">
          <button type="submit" className="btn-primary" disabled={menyimpan || !berubah}>
            {menyimpan ? 'Menyimpan...' : 'Simpan nama'}
          </button>
        </div>
      </form>
    </section>
  );
}

const SANDI_KOSONG = { lama: '', baru: '', ulangi: '' };

function KartuKataSandi({ profil, onBerhasil }) {
  const [form, setForm] = useState(SANDI_KOSONG);
  const [errorKolom, setErrorKolom] = useState({});
  const [errorServer, setErrorServer] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);
  const ubah = (kunci) => (e) => {
    setForm({ ...form, [kunci]: e.target.value });
    setErrorServer('');
    // Hapus error kolom yang diubah; error "ulangi" juga bergantung pada kata sandi baru
    setErrorKolom((lama) => {
      const baru = { ...lama, [kunci]: undefined };
      if (kunci === 'baru') baru.ulangi = undefined;
      if (kunci === 'lama') baru.baru = undefined; // aturan "harus berbeda dari kata sandi lama"
      return baru;
    });
  };

  const periksa = () => {
    const galat = {};
    if (!form.lama) galat.lama = 'Kata sandi lama wajib diisi.';
    if (form.baru.length < PANJANG_MIN_SANDI) galat.baru = `Kata sandi baru minimal ${PANJANG_MIN_SANDI} karakter.`;
    else if (form.baru === form.lama) galat.baru = 'Kata sandi baru harus berbeda dari kata sandi lama.';
    else if (form.baru === profil.pengenal) galat.baru = `Kata sandi baru tidak boleh sama dengan ${labelPengenal(profil.role)}.`;
    if (!galat.baru && form.ulangi !== form.baru) galat.ulangi = 'Ulangi kata sandi tidak sama.';
    return galat;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const galat = periksa();
    setErrorKolom(galat);
    setErrorServer('');
    if (Object.keys(galat).length > 0) return;
    setMenyimpan(true);
    try {
      await gantiKataSandi(form.lama, form.baru);
      setForm(SANDI_KOSONG);
      onBerhasil('Kata sandi berhasil diganti. Gunakan kata sandi baru saat login berikutnya.');
    } catch (err) {
      setErrorServer(pesanDari(err));
    } finally {
      setMenyimpan(false);
    }
  };

  const kolom = (kunci, id, label, autoComplete) => (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        type="password"
        className="form-control"
        autoComplete={autoComplete}
        value={form[kunci]}
        onChange={ubah(kunci)}
        aria-invalid={errorKolom[kunci] ? 'true' : undefined}
        aria-describedby={errorKolom[kunci] ? `${id}-error` : undefined}
      />
      <ErrorKolom id={`${id}-error`} pesan={errorKolom[kunci]} />
    </div>
  );

  return (
    <section className="chart-card" aria-labelledby="judul-kata-sandi">
      <h3 id="judul-kata-sandi" className="card-heading">Ganti kata sandi</h3>
      <form className="profil-form" onSubmit={handleSubmit} noValidate>
        {/* Untuk pengelola kata sandi browser: kata sandi milik akun ini */}
        <input type="text" name="username" autoComplete="username" value={profil.pengenal} readOnly hidden />
        {errorServer && <div className="alert-error" role="alert">{errorServer}</div>}
        {kolom('lama', 'sandi-lama', 'Kata sandi lama', 'current-password')}
        {kolom('baru', 'sandi-baru', 'Kata sandi baru', 'new-password')}
        <span className="form-hint">
          Minimal {PANJANG_MIN_SANDI} karakter dan berbeda dari {labelPengenal(profil.role)}. Akun hasil impor memakai{' '}
          {labelPengenal(profil.role)} sebagai kata sandi awal, jadi segera ganti.
        </span>
        {kolom('ulangi', 'sandi-ulangi', 'Ulangi kata sandi baru', 'new-password')}
        <div className="modal-actions-row">
          <button type="submit" className="btn-primary" disabled={menyimpan}>
            {menyimpan ? 'Menyimpan...' : 'Ganti kata sandi'}
          </button>
        </div>
      </form>
    </section>
  );
}

/**
 * Halaman Profil saya untuk semua peran.
 * onSimpanAkunSendiri(simpan): milik App, agar nama di navbar ikut diperbarui setelah disimpan.
 */
export default function ProfilSaya({ onSimpanAkunSendiri }) {
  const [versi, setVersi] = useState(0);
  const [hasil, setHasil] = useState({ versi: -1, profil: null, error: '' });
  const [notifikasi, setNotifikasi] = useState('');

  useEffect(() => {
    let batal = false;
    ambilProfil().then(
      (profil) => !batal && setHasil({ versi, profil, error: '' }),
      (err) => !batal && setHasil({ versi, profil: null, error: pesanDari(err) }),
    );
    return () => {
      batal = true;
    };
  }, [versi]);

  let keadaan = 'memuat';
  if (hasil.versi === versi) keadaan = hasil.error ? 'error' : 'siap';
  const profil = hasil.profil;

  const simpanNama = async (nama) => {
    const simpan = () => ubahNamaProfil(nama);
    const akun = onSimpanAkunSendiri ? await onSimpanAkunSendiri(simpan) : await simpan();
    setHasil((lama) => ({ ...lama, profil: akun }));
    setNotifikasi('Nama berhasil diperbarui.');
  };

  return (
    <section className="profil-page">
      <PageHeader>
        <div>
          <h2 className="page-title">Profil saya</h2>
          <p className="page-subtitle">Lihat data akun, ubah nama, dan ganti kata sandi.</p>
        </div>
      </PageHeader>

      {keadaan !== 'siap' || !profil ? (
        <KeadaanData
          keadaan={keadaan}
          pesanMemuat="Memuat profil..."
          pesanError={hasil.error}
          pesanKosong="Profil tidak ditemukan."
          onCobaLagi={() => setVersi((v) => v + 1)}
        />
      ) : (
        <div className="profil-grid">
          <KartuDataAkun key={profil.nama} profil={profil} onSimpanNama={simpanNama} />
          <KartuKataSandi profil={profil} onBerhasil={setNotifikasi} />
        </div>
      )}

      <Notifikasi pesan={notifikasi} onTutup={setNotifikasi} />
    </section>
  );
}
