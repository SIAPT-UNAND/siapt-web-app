import { Button, PageHeader, SearchGroup, ActionMenu, DataTable } from '../../components/ui/Display.jsx';
import { useEffect, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import Paginasi from './Paginasi.jsx';
import ImporAkun from './ImporAkun.jsx';
import {
  ErrorKolom,
  IkonCari,
  IkonDaya,
  IkonKunci,
  IkonTambah,
  IkonUbah,
  KeadaanData,
  Notifikasi,
  SelPengguna,
} from './AdminUI.jsx';
import { formatTanggal, hitungTotalHalaman, keadaanMuat, kelasPeran, pesanDari } from './adminUtils.js';
import {
  PERAN_RESMI,
  daftarAkun,
  imporAkun,
  resetKataSandi,
  tambahAkun,
  ubahAkun,
  ubahStatusAkun,
} from '../../services/akunService.js';

const PER_HALAMAN = 10;

function IkonImpor() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

// Pembungkus form modal: menangani status menyimpan dan pesan error dari server.
function useKirimForm(onSimpan) {
  const [menyimpan, setMenyimpan] = useState(false);
  const [error, setError] = useState('');

  const kirim = async (data) => {
    setMenyimpan(true);
    setError('');
    try {
      await onSimpan(data);
    } catch (err) {
      setError(pesanDari(err));
      setMenyimpan(false);
    }
  };

  return { menyimpan, error, setError, kirim };
}

function PesanErrorForm({ pesan }) {
  if (!pesan) return null;
  return (
    <div className="alert-error adm-form-error" role="alert">
      {pesan}
    </div>
  );
}

function RingkasanAkun({ akun }) {
  return (
    <div className="adm-modal-summary">
      <SelPengguna akun={akun} milikSendiri={false} />
      <span className={kelasPeran(akun.role)}>{akun.role}</span>
    </div>
  );
}

function TombolModal({ onBatal, menyimpan, labelSimpan, kelas = 'btn-primary', disabled = false }) {
  return (
    <div className="modal-actions-row">
      <button type="button" className="btn-outline-sm" onClick={onBatal}>
        Batal
      </button>
      <button type="submit" className={kelas} disabled={menyimpan || disabled}>
        {menyimpan ? 'Menyimpan...' : labelSimpan}
      </button>
    </div>
  );
}

const PESAN_SANDI_BEDA = 'Ulangi kata sandi tidak sama.';

// Sama dengan impor Excel: kata sandi awal = NIM/pengenal (minimal 8 karakter, aturan kata sandi).
const PANJANG_MIN_SANDI = 8;
const PERAN_ANGGOTA = 'Anggota';

function FormTambah({ onSimpan, onBatal }) {
  const [form, setForm] = useState({ role: 'Anggota', pengenal: '', nama: '', kata_sandi: '', ulangi: '' });
  const [sandiDariPengenal, setSandiDariPengenal] = useState(true);
  const [errorUlangi, setErrorUlangi] = useState('');
  const [errorPengenal, setErrorPengenal] = useState('');
  const { menyimpan, error, kirim } = useKirimForm(onSimpan);
  const ubah = (kunci) => (e) => setForm({ ...form, [kunci]: e.target.value });

  const handleSubmit = (e) => {
    e.preventDefault();
    const pengenal = form.pengenal.trim();
    if (sandiDariPengenal) {
      setErrorUlangi('');
      if (pengenal.length < PANJANG_MIN_SANDI) {
        setErrorPengenal(
          `Pengenal minimal ${PANJANG_MIN_SANDI} karakter agar bisa dipakai sebagai kata sandi awal. Pengenal lebih pendek? Hilangkan centang lalu isi kata sandi manual.`,
        );
        return;
      }
      setErrorPengenal('');
      kirim({ pengenal: form.pengenal, nama: form.nama, role: form.role, kata_sandi: pengenal });
      return;
    }
    setErrorPengenal('');
    if (form.kata_sandi !== form.ulangi) {
      setErrorUlangi(PESAN_SANDI_BEDA);
      return;
    }
    setErrorUlangi('');
    kirim({ pengenal: form.pengenal, nama: form.nama, role: form.role, kata_sandi: form.kata_sandi });
  };

  return (
    <form onSubmit={handleSubmit} className="modal-form adm-modal-form" noValidate>
      <PesanErrorForm pesan={error} />
      <div className="form-group">
        <label className="form-label" htmlFor="tambah-nama">Nama lengkap *</label>
        <input id="tambah-nama" className="form-control" placeholder="Contoh: Siti Rahmawati" value={form.nama} onChange={ubah('nama')} />
      </div>
      <div className="form-row-2">
        <div className="form-group">
          <label className="form-label" htmlFor="tambah-pengenal">Pengenal (NIM / NIP / username) *</label>
          <input
            id="tambah-pengenal"
            className="form-control"
            placeholder="Contoh: 2211521001"
            value={form.pengenal}
            onChange={ubah('pengenal')}
            aria-invalid={errorPengenal ? 'true' : undefined}
            aria-describedby={errorPengenal ? 'tambah-pengenal-error' : undefined}
          />
          <span className="form-hint">3–50 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.</span>
          <ErrorKolom id="tambah-pengenal-error" pesan={errorPengenal} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="tambah-role">Peran *</label>
          <select
            id="tambah-role"
            className="form-control"
            value={form.role}
            onChange={(e) => {
              setForm({ ...form, role: e.target.value });
              // NIM sebagai kata sandi awal hanya otomatis untuk Anggota; akun staf (Pustakawan,
              // Pengelola, Admin) default memakai kata sandi manual karena hak aksesnya lebih besar.
              setSandiDariPengenal(e.target.value === PERAN_ANGGOTA);
              setErrorPengenal('');
              setErrorUlangi('');
            }}
          >
            {PERAN_RESMI.map((peran) => (
              <option key={peran} value={peran}>{peran}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="form-group">
        <label className="adm-check" htmlFor="tambah-sandi-pengenal">
          <input
            id="tambah-sandi-pengenal"
            type="checkbox"
            checked={sandiDariPengenal}
            onChange={(e) => {
              setSandiDariPengenal(e.target.checked);
              setErrorPengenal('');
              setErrorUlangi('');
            }}
          />
          <span className="checkbox-label">Gunakan NIM / pengenal sebagai kata sandi awal</span>
        </label>
        <span className="form-hint">
          {sandiDariPengenal
            ? 'Pengguna dapat mengganti kata sandi setelah login.'
            : 'Isi kata sandi awal secara manual.'}
        </span>
      </div>
      {!sandiDariPengenal && (
        <div className="form-row-2">
          <div className="form-group">
            <label className="form-label" htmlFor="tambah-sandi">Kata sandi awal *</label>
            <input id="tambah-sandi" type="password" className="form-control" autoComplete="new-password" value={form.kata_sandi} onChange={ubah('kata_sandi')} />
            <span className="form-hint">Minimal 8 karakter.</span>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="tambah-ulangi">Ulangi kata sandi *</label>
            <input
              id="tambah-ulangi"
              type="password"
              className="form-control"
              autoComplete="new-password"
              value={form.ulangi}
              onChange={ubah('ulangi')}
              aria-invalid={errorUlangi ? 'true' : undefined}
              aria-describedby={errorUlangi ? 'tambah-ulangi-error' : undefined}
            />
            <ErrorKolom id="tambah-ulangi-error" pesan={errorUlangi} />
          </div>
        </div>
      )}
      <TombolModal onBatal={onBatal} menyimpan={menyimpan} labelSimpan="Simpan pengguna" />
    </form>
  );
}

function FormUbah({ akun, onSimpan, onBatal }) {
  const [form, setForm] = useState({ nama: akun.nama ?? '', pengenal: akun.pengenal });
  const { menyimpan, error, kirim } = useKirimForm(onSimpan);

  const handleSubmit = (e) => {
    e.preventDefault();
    kirim(form);
  };

  return (
    <form onSubmit={handleSubmit} className="modal-form" noValidate>
      <PesanErrorForm pesan={error} />
      <div className="form-group">
        <label className="form-label" htmlFor="ubah-nama">Nama lengkap *</label>
        <input id="ubah-nama" className="form-control" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="ubah-pengenal">Pengenal *</label>
        <input id="ubah-pengenal" className="form-control" value={form.pengenal} onChange={(e) => setForm({ ...form, pengenal: e.target.value })} />
        <span className="form-hint">Pengenal dipakai untuk masuk dan harus unik.</span>
      </div>
      <TombolModal onBatal={onBatal} menyimpan={menyimpan} labelSimpan="Simpan perubahan" />
    </form>
  );
}

function FormKataSandi({ akun, onSimpan, onBatal }) {
  const [sandi, setSandi] = useState('');
  const [ulangi, setUlangi] = useState('');
  const [errorUlangi, setErrorUlangi] = useState('');
  const { menyimpan, error, kirim } = useKirimForm(onSimpan);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (sandi !== ulangi) {
      setErrorUlangi(PESAN_SANDI_BEDA);
      return;
    }
    setErrorUlangi('');
    kirim(sandi);
  };

  return (
    <form onSubmit={handleSubmit} className="modal-form adm-modal-form" noValidate>
      <RingkasanAkun akun={akun} />
      <PesanErrorForm pesan={error} />
      <div className="form-row-2">
        <div className="form-group">
          <label className="form-label" htmlFor="sandi-baru">Kata sandi baru *</label>
          <input id="sandi-baru" type="password" className="form-control" autoComplete="new-password" value={sandi} onChange={(e) => setSandi(e.target.value)} />
          <span className="form-hint">Minimal 8 karakter.</span>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="sandi-ulangi">Ulangi kata sandi baru *</label>
          <input
            id="sandi-ulangi"
            type="password"
            className="form-control"
            autoComplete="new-password"
            value={ulangi}
            onChange={(e) => setUlangi(e.target.value)}
            aria-invalid={errorUlangi ? 'true' : undefined}
            aria-describedby={errorUlangi ? 'sandi-ulangi-error' : undefined}
          />
          <ErrorKolom id="sandi-ulangi-error" pesan={errorUlangi} />
        </div>
      </div>
      <p className="form-hint">Sampaikan kata sandi baru kepada pemilik akun secara langsung.</p>
      <TombolModal onBatal={onBatal} menyimpan={menyimpan} labelSimpan="Simpan kata sandi" />
    </form>
  );
}

function FormStatus({ akun, onSimpan, onBatal }) {
  const [alasan, setAlasan] = useState('');
  const { menyimpan, error, kirim } = useKirimForm(onSimpan);
  const akanNonaktif = akun.status_aktif;
  const alasanCukup = alasan.trim().length >= 3;

  const handleSubmit = (e) => {
    e.preventDefault();
    kirim(akanNonaktif ? alasan.trim() : null);
  };

  return (
    <form onSubmit={handleSubmit} className="modal-form" noValidate>
      <RingkasanAkun akun={akun} />
      <PesanErrorForm pesan={error} />
      {akanNonaktif ? (
        <div className="form-group">
          <label className="form-label" htmlFor="alasan-nonaktif">Alasan penonaktifan *</label>
          <textarea
            id="alasan-nonaktif"
            className="form-control"
            rows={3}
            placeholder="Contoh: Lulus, keanggotaan berakhir"
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
          />
          <span className="form-hint">Ditampilkan saat pemilik akun mencoba masuk. Minimal 3 karakter.</span>
        </div>
      ) : (
        <p className="form-hint">Setelah diaktifkan, pemilik akun dapat masuk kembali dan alasan penonaktifan dihapus.</p>
      )}
      <TombolModal
        onBatal={onBatal}
        menyimpan={menyimpan}
        labelSimpan={akanNonaktif ? 'Nonaktifkan' : 'Aktifkan'}
        kelas={akanNonaktif ? 'btn-danger' : 'btn-primary'}
        disabled={akanNonaktif && !alasanCukup}
      />
    </form>
  );
}

const JUDUL_MODAL = {
  tambah: 'Tambah Akun Pengguna',
  impor: 'Impor akun Anggota dari Excel',
  ubah: 'Ubah data akun',
  sandi: 'Reset kata sandi',
  status: 'Ubah Status Akun',
};

/**
 * onSimpanAkunSendiri(simpan): dimiliki App (sepanjang sesi). Menjalankan `simpan` untuk akun yang
 * sedang dipakai, menolak penyimpanan yang tumpang tindih, lalu memperbarui identitas sesi.
 */
export default function KelolaAkun({ currentUser, onSimpanAkunSendiri }) {
  const [inputCari, setInputCari] = useState('');
  const [filter, setFilter] = useState({ q: '', role: '', status: '' });
  const [halaman, setHalaman] = useState(1);
  const [versi, setVersi] = useState(0);
  const [hasil, setHasil] = useState({ kunci: null, data: { items: [], total: 0 }, error: '' });
  const [notifikasi, setNotifikasi] = useState('');
  const [modal, setModal] = useState(null);

  const kunci = JSON.stringify({ filter, halaman, versi });
  const keadaan = keadaanMuat(hasil, kunci);
  const data = hasil.data;

  useEffect(() => {
    const kunciIni = JSON.stringify({ filter, halaman, versi });
    let batal = false;
    daftarAkun({ ...filter, halaman, per_halaman: PER_HALAMAN }).then(
      (dataBaru) => {
        if (batal) return;
        // Halaman jadi kosong (mis. akun terakhir di halaman ini keluar dari filter setelah diubah):
        // pindah ke halaman terakhir yang masih berisi data, bukan terjebak di halaman kosong.
        const halamanTerakhir = hitungTotalHalaman(dataBaru.total, PER_HALAMAN);
        if (dataBaru.items.length === 0 && halaman > halamanTerakhir) {
          setHalaman(halamanTerakhir);
          return;
        }
        setHasil({ kunci: kunciIni, data: dataBaru, error: '' });
      },
      (err) => {
        if (!batal) setHasil({ kunci: kunciIni, data: { items: [], total: 0 }, error: pesanDari(err) });
      },
    );
    return () => {
      batal = true;
    };
  }, [filter, halaman, versi]);

  /**
   * Setelah simpan: muat ulang daftar dan tampilkan notifikasi. Modal hanya ditutup jika masih
   * modal asal penyimpanan, agar form lain yang sempat dibuka (beserta isiannya) tidak hilang.
   */
  const muatUlang = (pesan, modalAsal, keHalamanPertama = false) => {
    setModal((sekarang) => (sekarang === modalAsal ? null : sekarang));
    setNotifikasi(pesan);
    if (keHalamanPertama) setHalaman(1);
    setVersi((v) => v + 1);
  };

  const gantiFilter = (perubahan) => {
    setFilter((lama) => ({ ...lama, ...perubahan }));
    setHalaman(1);
  };

  const handleCari = (e) => {
    e.preventDefault();
    gantiFilter({ q: inputCari.trim() });
  };

  const adaFilter = Boolean(filter.q || filter.role || filter.status);
  const hapusFilter = () => {
    setInputCari('');
    gantiFilter({ q: '', role: '', status: '' });
  };

  // Akun yang sedang dipakai dikenali dari id_pengguna (tetap walau pengenal diganti), bukan dari
  // salinan pengenal di modal yang bisa basi. Pengenal hanya dipakai jika ID belum diketahui.
  const idSendiri =
    currentUser?.id_pengguna ?? data.items.find((a) => a.pengenal === currentUser?.pengenal)?.id_pengguna ?? null;
  const akunSendiri = (akun) =>
    Boolean(currentUser) && (idSendiri !== null ? akun.id_pengguna === idSendiri : akun.pengenal === currentUser.pengenal);
  const tutupModal = () => setModal(null);
  const adaData = keadaan === 'siap' && data.items.length > 0;

  return (
    <section className="adm-page">
      <PageHeader className="adm-header">
        <div>
          <h2 className="page-title">Kelola akun</h2>
          <p className="page-subtitle">Tambah dan kelola akun pengguna.</p>
        </div>
        <div className="adm-header-actions">
          <Button type="button" onClick={() => setModal({ jenis: 'impor' })}>
            <IkonImpor />
            <span>Impor Excel</span>
          </Button>
          <Button type="button" variant="primary" onClick={() => setModal({ jenis: 'tambah' })}>
            <IkonTambah />
            <span>Tambah pengguna</span>
          </Button>
        </div>
      </PageHeader>

      <form className="adm-toolbar" onSubmit={handleCari} role="search">
        <SearchGroup inputId="cari-akun" label="Cari pengenal atau nama" className="adm-search">
          <IkonCari />
          <input
            id="cari-akun"
            type="search"
            className="search-input"
            placeholder="Cari pengenal atau nama..."
            value={inputCari}
            maxLength={100}
            onChange={(e) => setInputCari(e.target.value)}
          />
        </SearchGroup>
        <div className="adm-filters">
          <label className="adm-sr-only" htmlFor="filter-peran">Peran</label>
          <select id="filter-peran" className="adm-select" value={filter.role} onChange={(e) => gantiFilter({ role: e.target.value })}>
            <option value="">Semua peran</option>
            {PERAN_RESMI.map((peran) => (
              <option key={peran} value={peran}>{peran}</option>
            ))}
          </select>
          <label className="adm-sr-only" htmlFor="filter-status">Status</label>
          <select id="filter-status" className="adm-select" value={filter.status} onChange={(e) => gantiFilter({ status: e.target.value })}>
            <option value="">Semua status</option>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>
        <Button type="submit">Cari</Button>
      </form>

      {keadaan === 'siap' && data.items.length > 0 && (
        <p className="adm-meta">{data.total} akun{adaFilter ? ' sesuai filter' : ''}</p>
      )}

      <div className="table-responsive-wrapper adm-table-wrap">
        {!adaData && (
          <KeadaanData
            keadaan={keadaan}
            pesanError={hasil.error}
            pesanKosong={adaFilter ? 'Tidak ada akun yang cocok dengan pencarian atau filter.' : 'Belum ada akun.'}
            onCobaLagi={() => setVersi((v) => v + 1)}
            aksiKosong={adaFilter ? { label: 'Hapus filter', onClick: hapusFilter } : null}
          />
        )}

        {adaData && (
          <DataTable stack className="custom-table adm-table">
            <thead>
              <tr>
                <th>Pengguna</th>
                <th>Peran</th>
                <th>Status</th>
                <th>Dibuat</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((akun) => {
                const milikSendiri = akunSendiri(akun);
                return (
                  <tr key={akun.id_pengguna}>
                    <td className="adm-cell-user">
                      <SelPengguna akun={akun} milikSendiri={milikSendiri} />
                    </td>
                    <td data-label="Peran">
                      <span className={kelasPeran(akun.role)}>{akun.role ?? '-'}</span>
                    </td>
                    <td data-label="Status">
                      <span>
                        <span className={`status-pill ${akun.status_aktif ? 'status-returned' : 'status-danger'}`}>
                          {akun.status_aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                        {!akun.status_aktif && akun.alasan_nonaktif && (
                          <span className="adm-reason" title="Alasan penonaktifan">{akun.alasan_nonaktif}</span>
                        )}
                      </span>
                    </td>
                    <td data-label="Dibuat" className="adm-muted">{formatTanggal(akun.dibuat_pada)}</td>
                    <td className="adm-cell-actions">
                      <div className="adm-actions">
                        <button type="button" className="btn-action-edit" onClick={() => setModal({ jenis: 'ubah', akun })} aria-label={`Ubah ${akun.pengenal}`}>
                          <IkonUbah />
                          <span>Ubah</span>
                        </button>
                        <ActionMenu label={`Aksi lain untuk ${akun.pengenal}`} name="aksi-akun">
                          <button type="button" className="btn-action-edit" onClick={() => setModal({ jenis: 'sandi', akun })} aria-label={`Reset kata sandi ${akun.pengenal}`}>
                            <IkonKunci />
                            <span>Reset kata sandi</span>
                          </button>
                          <button
                            type="button"
                            className={`btn-action-edit${akun.status_aktif ? ' is-danger' : ''}`}
                            onClick={() => setModal({ jenis: 'status', akun })}
                            disabled={milikSendiri && akun.status_aktif}
                            title={milikSendiri ? 'Akun yang sedang dipakai tidak dapat dinonaktifkan.' : undefined}
                            aria-label={`${akun.status_aktif ? 'Nonaktifkan' : 'Aktifkan'} ${akun.pengenal}`}
                          >
                            <IkonDaya />
                            <span>{akun.status_aktif ? 'Nonaktifkan' : 'Aktifkan'}</span>
                          </button>
                        </ActionMenu>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </div>

      {adaData && (
        <Paginasi halaman={halaman} totalHalaman={hitungTotalHalaman(data.total, PER_HALAMAN)} onGanti={setHalaman} />
      )}

      <Notifikasi pesan={notifikasi} onTutup={setNotifikasi} />

      <Modal
        isOpen={modal !== null}
        title={modal ? JUDUL_MODAL[modal.jenis] : ''}
        size={modal?.jenis === 'impor' ? 'lg' : 'md'}
        onClose={tutupModal}
      >
        {modal?.jenis === 'impor' && (
          <ImporAkun
            onBatal={tutupModal}
            onImpor={imporAkun}
            onSelesai={(hasilImpor) => {
              // Modal tetap terbuka untuk menampilkan ringkasan; daftar dimuat ulang di belakang.
              if (hasilImpor.dibuat > 0) {
                setNotifikasi(`${hasilImpor.dibuat} akun Anggota berhasil diimpor.`);
                setHalaman(1);
                setVersi((v) => v + 1);
              }
            }}
          />
        )}
        {modal?.jenis === 'tambah' && (
          <FormTambah
            onBatal={tutupModal}
            onSimpan={async (form) => {
              const asal = modal;
              await tambahAkun(form);
              muatUlang('Akun berhasil ditambahkan.', asal, true);
            }}
          />
        )}
        {modal?.jenis === 'ubah' && (
          <FormUbah
            akun={modal.akun}
            onBatal={tutupModal}
            onSimpan={async (form) => {
              const asal = modal;
              const simpan = () => ubahAkun(asal.akun.id_pengguna, form);
              // Akun yang sedang dipakai: lewat App agar urutan dan identitas sesi terjaga
              if (akunSendiri(asal.akun) && onSimpanAkunSendiri) await onSimpanAkunSendiri(simpan);
              else await simpan();
              muatUlang('Data akun berhasil diperbarui.', asal);
            }}
          />
        )}
        {modal?.jenis === 'sandi' && (
          <FormKataSandi
            akun={modal.akun}
            onBatal={tutupModal}
            onSimpan={async (sandi) => {
              const asal = modal;
              await resetKataSandi(asal.akun.id_pengguna, sandi);
              muatUlang('Kata sandi berhasil diubah.', asal);
            }}
          />
        )}
        {modal?.jenis === 'status' && (
          <FormStatus
            akun={modal.akun}
            onBatal={tutupModal}
            onSimpan={async (alasan) => {
              const asal = modal;
              const aktifkan = !asal.akun.status_aktif;
              await ubahStatusAkun(asal.akun.id_pengguna, aktifkan, alasan);
              muatUlang(aktifkan ? 'Akun berhasil diaktifkan.' : 'Akun berhasil dinonaktifkan.', asal);
            }}
          />
        )}
      </Modal>
    </section>
  );
}
