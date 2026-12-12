import Modal from '../../components/Modal.jsx';
import { Ikon } from './ikonPeminjaman.jsx';
import './peminjaman.css';

/**
 * Popup saat buku atau anggota belum bisa meminjam (memakai komponen Modal bersama).
 * Dipakai halaman Peminjaman Mandiri dan Pelayanan Peminjaman Buku (pustakawan).
 */
export default function PeringatanPinjam({ peringatan, onClose }) {
  return (
    <Modal isOpen={Boolean(peringatan)} title="Buku belum bisa dipinjam" onClose={onClose}>
      {peringatan && (
        <div className="pm-alert">
          <div className="pm-alert-summary">
            <span className="pm-alert-icon" aria-hidden="true">
              <Ikon nama="alert" ukuran={22} />
            </span>
            <div className="pm-alert-copy">
              <p className="pm-alert-text">{peringatan.pesan}</p>
              {peringatan.judul && <p className="pm-alert-context">{peringatan.judul}</p>}
            </div>
          </div>
          <button type="button" className="btn-primary pm-btn pm-btn-block" onClick={onClose} autoFocus>
            Mengerti
          </button>
        </div>
      )}
    </Modal>
  );
}
