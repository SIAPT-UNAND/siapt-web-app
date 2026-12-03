import { useState } from 'react';
import { DataTable } from '../../components/ui/Display.jsx';
import { pesanDari } from './adminUtils.js';
import {
  BATAS_BARIS_IMPOR,
  KOLOM_TEMPLATE,
  bacaFileTabel,
  periksaBarisAkun,
  petakanBarisAkun,
  unduhTemplateAkun,
} from './imporAkunUtils.js';

function IkonUnduh() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function IkonFile() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function TabelBaris({ judul, baris, kolomKeterangan }) {
  return (
    <div className="import-preview-section">
      <div className="import-preview-header">
        <strong>{judul}</strong>
      </div>
      <div className="import-preview-table-wrapper">
        <DataTable className="import-preview-table">
          <thead>
            <tr>
              <th>Baris</th>
              <th>NIM</th>
              <th>Nama</th>
              <th>{kolomKeterangan}</th>
            </tr>
          </thead>
          <tbody>
            {baris.map((b) => (
              <tr key={`${b.baris}-${b.pengenal}`}>
                <td>{b.baris}</td>
                <td>{b.pengenal || '-'}</td>
                <td>{b.nama || '-'}</td>
                <td>
                  {b.masalah || b.alasan ? (
                    <span className="adm-impor-masalah">{b.masalah || b.alasan}</span>
                  ) : (
                    <span className="status-pill status-returned">Siap</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </div>
  );
}

/**
 * Modal impor akun Anggota dari Excel.
 * Tahap: pilih file -> pratinjau (pemeriksaan bantu di browser) -> kirim -> hasil dari server.
 * @param {{ onImpor: (baris) => Promise<{dibuat, akun, dilewati}>, onSelesai: (hasil) => void, onBatal: () => void }} props
 */
export default function ImporAkun({ onImpor, onSelesai, onBatal }) {
  const [namaFile, setNamaFile] = useState('');
  const [membaca, setMembaca] = useState(false);
  const [errorFile, setErrorFile] = useState('');
  const [baris, setBaris] = useState([]);
  const [mengirim, setMengirim] = useState(false);
  const [errorKirim, setErrorKirim] = useState('');
  const [hasil, setHasil] = useState(null);

  const siap = baris.filter((b) => !b.masalah);
  const bermasalah = baris.filter((b) => b.masalah);

  const handlePilihFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // agar file yang sama bisa dipilih ulang setelah diperbaiki
    if (!file) return;
    setNamaFile(file.name);
    setErrorFile('');
    setErrorKirim('');
    setBaris([]);
    setMembaca(true);
    try {
      const { baris: dataBaris, error } = petakanBarisAkun(await bacaFileTabel(file));
      if (error) setErrorFile(error);
      else setBaris(periksaBarisAkun(dataBaris));
    } catch (err) {
      setErrorFile(err?.message || 'File tidak dapat dibaca.');
    } finally {
      setMembaca(false);
    }
  };

  const handleImpor = async () => {
    setMengirim(true);
    setErrorKirim('');
    try {
      const respons = await onImpor(siap.map(({ baris: no, pengenal, nama }) => ({ baris: no, pengenal, nama })));
      // Baris yang sudah ditolak di browser tetap dilaporkan bersama hasil server
      const dilewati = [...bermasalah.map((b) => ({ ...b, alasan: b.masalah })), ...respons.dilewati].sort(
        (a, b) => a.baris - b.baris,
      );
      const ringkas = { ...respons, dilewati };
      setHasil(ringkas);
      onSelesai?.(ringkas);
    } catch (err) {
      setErrorKirim(pesanDari(err));
    } finally {
      setMengirim(false);
    }
  };

  if (hasil) {
    return (
      <div className="modal-form adm-modal-form">
        <div className={hasil.dibuat > 0 ? 'alert-success' : 'alert-error'} role="status">
          {hasil.dibuat > 0
            ? `${hasil.dibuat} akun Anggota berhasil dibuat. Kata sandi awal masing-masing adalah NIM-nya.`
            : 'Tidak ada akun yang dibuat.'}
          {hasil.dilewati.length > 0 && ` ${hasil.dilewati.length} baris dilewati.`}
        </div>
        {hasil.dilewati.length > 0 && (
          <TabelBaris judul={`Baris yang dilewati (${hasil.dilewati.length})`} baris={hasil.dilewati} kolomKeterangan="Alasan" />
        )}
        <p className="form-hint">Minta Anggota mengganti kata sandi awal lewat menu Profil saya setelah login pertama.</p>
        <div className="modal-actions-row">
          <button type="button" className="btn-primary" onClick={onBatal}>Selesai</button>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-form adm-modal-form">
      <div className="import-excel-container">
        <div className="import-info-box">
          <div className="import-info-top">
            <div>
              <strong>Format file</strong>
              <p className="form-help-text">
                Baris pertama berisi judul kolom <strong>{KOLOM_TEMPLATE.join(' dan ')}</strong>, satu mahasiswa per baris
                (maks. {BATAS_BARIS_IMPOR} baris). Semua akun dibuat dengan peran <strong>Anggota</strong> dan{' '}
                <strong>kata sandi awal = NIM</strong>. Atur kolom NIM sebagai Teks agar tidak berubah format.
              </p>
            </div>
            <button type="button" className="btn-download-template" onClick={unduhTemplateAkun}>
              <IkonUnduh />
              <span>Unduh template .xlsx</span>
            </button>
          </div>
          <div className="import-columns-badges">
            {KOLOM_TEMPLATE.map((kolom, i) => (
              <span key={kolom} className="import-col-badge">{i + 1}. {kolom} *</span>
            ))}
          </div>
        </div>

        <div className="import-file-picker-box">
          <input
            type="file"
            id="impor-akun-input"
            accept=".xlsx,.csv"
            className="hidden-file-input"
            onChange={handlePilihFile}
            disabled={membaca || mengirim}
          />
          <label htmlFor="impor-akun-input" className="btn-upload-file">
            <IkonFile />
            <span>{membaca ? 'Membaca file...' : 'Pilih file Excel (.xlsx / .csv)'}</span>
          </label>
          {namaFile && (
            <span className="import-filename-label">
              File: <strong>{namaFile}</strong>
            </span>
          )}
        </div>

        {errorFile && <div className="import-error-alert" role="alert">{errorFile}</div>}
        {errorKirim && <div className="alert-error" role="alert">{errorKirim}</div>}

        {baris.length > 0 && (
          <TabelBaris
            judul={`${baris.length} baris terbaca: ${siap.length} siap diimpor${bermasalah.length ? `, ${bermasalah.length} bermasalah (akan dilewati)` : ''}`}
            baris={baris}
            kolomKeterangan="Status"
          />
        )}
        {baris.length > 0 && siap.length > 0 && (
          <p className="form-hint">NIM yang ternyata sudah terdaftar akan dilewati dan dilaporkan setelah impor.</p>
        )}
      </div>

      <div className="modal-actions-row">
        <button type="button" className="btn-outline-sm" onClick={onBatal} disabled={mengirim}>Batal</button>
        <button type="button" className="btn-primary" onClick={handleImpor} disabled={mengirim || siap.length === 0}>
          {mengirim ? 'Memproses...' : `Impor ${siap.length} akun`}
        </button>
      </div>
    </div>
  );
}
