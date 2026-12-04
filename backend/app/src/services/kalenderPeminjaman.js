export const SATU_HARI_MS = 24 * 60 * 60 * 1000;

const formatTanggalWib = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Tanggal kalender WIB sebagai UTC tengah malam untuk kolom @db.Date. */
export function tanggalWib(sekarang = new Date()) {
  return new Date(`${formatTanggalWib.format(sekarang)}T00:00:00.000Z`);
}

export const hariOperasional = (tanggal) => new Date(tanggal).getUTCDay() !== 0;

/** Geser tanggal UTC dengan menghitung Senin sampai Sabtu. */
export function geserHariOperasional(tanggal, jumlahHari) {
  let hasil = tanggal.getTime();
  const langkah = Math.sign(jumlahHari) * SATU_HARI_MS;
  let tersisa = Math.abs(jumlahHari);
  while (tersisa > 0) {
    hasil += langkah;
    if (hariOperasional(hasil)) tersisa -= 1;
  }
  return new Date(hasil);
}

/** Selisih tanggal UTC, hari awal eksklusif dan hari akhir inklusif. */
export function hitungHariOperasional(awal, akhir) {
  const hariKalender = Math.floor(akhir / SATU_HARI_MS) - Math.floor(awal / SATU_HARI_MS);
  const hariMinggu = Math.floor((hariKalender + new Date(awal).getUTCDay()) / 7);
  return hariKalender - hariMinggu;
}

export function hariOperasionalTerakhir(tanggal) {
  return hariOperasional(tanggal) ? tanggal : geserHariOperasional(tanggal, -1);
}
