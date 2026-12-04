export const EKSEMPLAR_STATUS_OPTIONS = [
  { value: 'TERSEDIA', label: 'Tersedia' },
  { value: 'BACA_DITEMPAT', label: 'Baca di tempat' },
  { value: 'DIPINJAM', label: 'Dipinjam' },
  { value: 'RUSAK', label: 'Rusak' },
  { value: 'HILANG', label: 'Hilang' },
];

const EKSEMPLAR_STATUS_LABEL_MAP = Object.fromEntries(
  EKSEMPLAR_STATUS_OPTIONS.map((opt) => [opt.value, opt.label])
);

/**
 * Mengembalikan label tampilan yang mudah dibaca untuk status eksemplar.
 * @param {string|null|undefined} status - Kode status eksemplar dari backend.
 * @returns {string}
 */
export function formatEksemplarStatusLabel(status) {
  const normalized = String(status || 'TERSEDIA').trim().toUpperCase();
  return EKSEMPLAR_STATUS_LABEL_MAP[normalized] || normalized || 'Tersedia';
}

/**
 * Mengembalikan kelas CSS badge status untuk baris detail eksemplar.
 * @param {string|null|undefined} status - Kode status eksemplar dari backend.
 * @returns {string}
 */
export function getEksemplarStatusPillClass(status) {
  const normalized = String(status || 'TERSEDIA').trim().toUpperCase();
  if (normalized === 'TERSEDIA' || !normalized) return 'stock-pill in-stock';
  if (normalized === 'BACA_DITEMPAT') return 'stock-pill read-only-stock';
  return 'stock-pill out-stock';
}
