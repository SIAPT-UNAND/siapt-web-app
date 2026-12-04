import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/prisma.js', () => ({ default: {}, prisma: {} }));

const {
  ambilKonfigurasiBerlaku,
  awalHariWib,
  berlakuBesok,
  mulaiBerlaku,
  nilaiBerlakuDariLog,
  tanggalWib,
  tanggalWibMs,
} = await import('./konfigurasiBerlaku.js');
const { ambilKetentuan, ambilTarifDenda } = await import('./peminjaman.service.js');

// Waktu WIB ditulis eksplisit dengan offset +07:00 agar test tidak bergantung zona waktu mesin.
const wib = (teks) => new Date(`${teks}+07:00`);

const MAKS = { id_konfigurasi: 1, kunci_parameter: 'maks_pinjam_eksemplar', nilai: '3' };
const TARIF = { id_konfigurasi: 2, kunci_parameter: 'tarif_denda_per_hari', nilai: '1500' };
const DURASI = { id_konfigurasi: 3, kunci_parameter: 'durasi_pinjam_hari', nilai: '14' };

/** Mock db: findMany konfigurasi memfilter `in`, findMany log memfilter id dan `waktu >= gte`. */
function buatDb(konfigurasi, log = []) {
  return {
    konfigurasiSistem: {
      findMany: vi.fn(async ({ where } = {}) =>
        konfigurasi.filter((k) => !where?.kunci_parameter?.in || where.kunci_parameter.in.includes(k.kunci_parameter)),
      ),
    },
    logKonfigurasi: {
      findMany: vi.fn(async ({ where }) =>
        log.filter((l) => where.id_konfigurasi.in.includes(l.id_konfigurasi) && l.waktu >= where.waktu.gte),
      ),
    },
  };
}

describe('tanggal WIB', () => {
  it('perubahan pukul 22.57 WIB tercatat pada tanggal itu dan berlaku besok pukul 00.00 WIB', () => {
    const waktu = wib('2026-12-03T22:57:00');
    expect(tanggalWib(waktu).toISOString()).toBe('2026-12-03T00:00:00.000Z');
    expect(mulaiBerlaku(waktu).toISOString()).toBe('2026-12-03T17:00:00.000Z'); // 4 Des 00.00 WIB
  });

  it('perubahan pukul 01.00 WIB (masih tanggal kemarin di UTC) tetap dihitung tanggal WIB', () => {
    const waktu = wib('2026-12-04T01:00:00'); // = 2026-12-03T18:00Z
    expect(waktu.getUTCDate()).toBe(3);
    expect(tanggalWibMs(waktu)).toBe(Date.UTC(2026, 11, 4));
    expect(mulaiBerlaku(waktu).toISOString()).toBe('2026-12-04T17:00:00.000Z'); // 5 Des 00.00 WIB
  });

  it('awal hari WIB dan nilai tidak valid', () => {
    expect(awalHariWib(wib('2026-12-03T00:00:00')).toISOString()).toBe('2026-12-02T17:00:00.000Z');
    expect(awalHariWib(wib('2026-12-03T23:59:59')).toISOString()).toBe('2026-12-02T17:00:00.000Z');
    expect(tanggalWib('bukan tanggal')).toBeNull();
    expect(tanggalWibMs(undefined)).toBeNull();
  });

  it('hanya durasi dan tarif yang berlaku besok', () => {
    expect(berlakuBesok('durasi_pinjam_hari')).toBe(true);
    expect(berlakuBesok('tarif_denda_per_hari')).toBe(true);
    expect(berlakuBesok('maks_pinjam_eksemplar')).toBe(false);
    expect(berlakuBesok('chatbot_aktif')).toBe(false);
  });
});

describe('nilaiBerlakuDariLog', () => {
  it('tanpa log hari ini memakai nilai terbaru', () => {
    expect(nilaiBerlakuDariLog('7', [])).toBe('7');
  });

  it('beberapa perubahan hari ini: memakai nilai_lama dari perubahan PERTAMA', () => {
    const log = [
      { id_log: 9, waktu: wib('2026-12-03T15:00:00'), nilai_lama: '10', nilai_baru: '14' },
      { id_log: 8, waktu: wib('2026-12-03T09:00:00'), nilai_lama: '7', nilai_baru: '10' },
    ];
    expect(nilaiBerlakuDariLog('14', log)).toBe('7');
  });

  it('parameter yang baru pertama kali diisi (nilai_lama kosong) memakai isian pertama', () => {
    expect(nilaiBerlakuDariLog('7', [{ waktu: wib('2026-12-03T09:00:00'), nilai_lama: null, nilai_baru: '7' }])).toBe('7');
    expect(nilaiBerlakuDariLog('7', [{ waktu: wib('2026-12-03T09:00:00'), nilai_lama: ' ' }])).toBe('7');
  });

  it('diisi pertama kali lalu diubah lagi di hari yang sama: perubahan kedua menunggu besok', () => {
    const log = [
      { id_log: 1, waktu: wib('2026-12-03T09:00:00'), nilai_lama: null, nilai_baru: '7' },
      { id_log: 2, waktu: wib('2026-12-03T10:00:00'), nilai_lama: '7', nilai_baru: '14' },
    ];
    expect(nilaiBerlakuDariLog('14', log)).toBe('7');
  });
});

describe('ambilKonfigurasiBerlaku', () => {
  const sekarang = wib('2026-12-03T22:58:00');

  it('durasi diubah hari ini pukul 22.57: hari ini masih nilai lama, berlaku mulai besok 00.00 WIB', async () => {
    const db = buatDb([DURASI, MAKS], [
      { id_log: 1, id_konfigurasi: 3, nilai_lama: '7', nilai_baru: '14', waktu: wib('2026-12-03T22:57:00') },
    ]);
    const hasil = await ambilKonfigurasiBerlaku(db, [], sekarang);
    const durasi = hasil.find((p) => p.kunci_parameter === 'durasi_pinjam_hari');
    expect(durasi).toMatchObject({ nilai: '7', nilai_terbaru: '14' });
    expect(durasi.berlaku_mulai.toISOString()).toBe('2026-12-03T17:00:00.000Z');
    // Log dicari sejak 00.00 WIB hari ini, hanya untuk parameter H+1
    expect(db.logKonfigurasi.findMany.mock.calls[0][0].where).toEqual({
      id_konfigurasi: { in: [3] },
      waktu: { gte: new Date('2026-12-02T17:00:00.000Z') },
    });
    expect(hasil.find((p) => p.kunci_parameter === 'maks_pinjam_eksemplar')).toMatchObject({ nilai: '3', berlaku_mulai: null });
  });

  it('perubahan kemarin sudah berlaku hari ini', async () => {
    const db = buatDb([DURASI], [
      { id_log: 1, id_konfigurasi: 3, nilai_lama: '7', nilai_baru: '14', waktu: wib('2026-12-02T23:59:00') },
    ]);
    const [durasi] = await ambilKonfigurasiBerlaku(db, ['durasi_pinjam_hari'], wib('2026-12-03T00:00:00'));
    expect(durasi).toMatchObject({ nilai: '14', berlaku_mulai: null });
  });

  it('perubahan pukul 01.00 WIB tidak langsung berlaku di hari yang sama', async () => {
    const db = buatDb([TARIF], [
      { id_log: 1, id_konfigurasi: 2, nilai_lama: '1000', nilai_baru: '1500', waktu: wib('2026-12-04T01:00:00') },
    ]);
    const [tarif] = await ambilKonfigurasiBerlaku(db, ['tarif_denda_per_hari'], wib('2026-12-04T08:00:00'));
    expect(tarif.nilai).toBe('1000');
  });

  it('diubah lalu dikembalikan ke nilai semula di hari yang sama: tidak ada perubahan tertunda', async () => {
    const db = buatDb([{ ...DURASI, nilai: '7' }], [
      { id_log: 1, id_konfigurasi: 3, nilai_lama: '7', nilai_baru: '14', waktu: wib('2026-12-03T09:00:00') },
      { id_log: 2, id_konfigurasi: 3, nilai_lama: '14', nilai_baru: '7', waktu: wib('2026-12-03T10:00:00') },
    ]);
    const [durasi] = await ambilKonfigurasiBerlaku(db, ['durasi_pinjam_hari'], sekarang);
    expect(durasi).toMatchObject({ nilai: '7', berlaku_mulai: null });
  });

  it('tanpa parameter H+1 tidak membaca log; hasil database bukan array dianggap kosong', async () => {
    const db = buatDb([MAKS]);
    await ambilKonfigurasiBerlaku(db, ['maks_pinjam_eksemplar'], sekarang);
    expect(db.logKonfigurasi.findMany).not.toHaveBeenCalled();
    const kosong = { konfigurasiSistem: { findMany: vi.fn(async () => undefined) } };
    expect(await ambilKonfigurasiBerlaku(kosong)).toEqual([]);
  });
});

describe('peminjaman memakai nilai yang berlaku hari ini', () => {
  it('ambilKetentuan: durasi dan tarif yang baru diubah hari ini belum dipakai; maks langsung dipakai', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(wib('2026-12-03T22:58:00'));
    try {
      const db = buatDb([{ ...MAKS, nilai: '5' }, DURASI, TARIF], [
        { id_log: 1, id_konfigurasi: 3, nilai_lama: '7', nilai_baru: '14', waktu: wib('2026-12-03T22:57:00') },
        { id_log: 2, id_konfigurasi: 2, nilai_lama: '1000', nilai_baru: '1500', waktu: wib('2026-12-03T22:57:30') },
      ]);
      expect(await ambilKetentuan(db)).toEqual({ maks_pinjam: 5, durasi_hari: 7, tarif_denda_per_hari: 1000 });
      expect(await ambilTarifDenda(db)).toBe(1000);

      // Besok pukul 00.00 WIB nilai baru berlaku
      vi.setSystemTime(wib('2026-12-04T00:00:00'));
      expect(await ambilKetentuan(db)).toEqual({ maks_pinjam: 5, durasi_hari: 14, tarif_denda_per_hari: 1500 });
      expect(await ambilTarifDenda(db)).toBe(1500);
    } finally {
      vi.useRealTimers();
    }
  });
});
