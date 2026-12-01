# Data dan Akun Uji (#183)

Data uji untuk black-box testing (#184) dan UAT. Semua akun, nama, dan transaksi **fiktif**.
Koleksi diambil dari katalog Perpustakaan Unand (data bibliografis, bukan data pribadi).

## Isi folder

| File | Isi |
|---|---|
| `../seed-uji.js` | Script seed (`npm run seed:uji`) |
| `rencana.js` | Isi data uji: akun, transaksi, denda, pembayaran, FAQ, chatbot, permintaan, usulan |
| `rencana.test.js` | Test isi data uji (tanpa database) |
| `koleksi-uji.json` | 40 judul, 80 eksemplar |
| `bukti/` | Gambar bukti pembayaran contoh (WebP, fiktif) untuk pembayaran B1–B3; disalin ke `backend/app/public/denda` saat seed |

## Cara menjalankan (di laptop)

1. Isi `SEED_UJI_PASSWORD` di `backend/app/.env` (minimal 8 karakter). Semua akun uji memakai
   kata sandi ini. **Jangan** ditulis di dokumen, issue, atau grup.
2. Pastikan `JWT_SECRET` juga terisi (wajib untuk login).
3. Jalankan dari folder `siapt-web-app`:

```bash
npm run db:reset -w @siapt/backend-app          # opsional: MENGOSONGKAN SEMUA DATA (lihat di bawah)
npm run seed -w @siapt/backend-app              # seed bawaan (tidak menghapus data yang sudah ada)
npm run seed:auth-chatbot -w @siapt/backend-app # role Pengelola, parameter chatbot, FAQ
npm run seed:uji -w @siapt/backend-app          # data uji
```

Di akhir, script mencetak angka indikator dashboard yang dihitung dari database, untuk
dibandingkan dengan tampilan dashboard.

### Kapan perlu `npm run db:reset`

`npm run seed` tidak lagi menghapus data, jadi `db:reset` adalah satu-satunya langkah yang
mengosongkan database (menghapus semua tabel lalu membuat ulang dari migrasi, tanpa seed).
**Hanya untuk database di laptop.** Script menolak berjalan bila `NODE_ENV=production` atau host
database bukan `localhost`/`127.0.0.1`/`::1` (pengaman yang sama dipakai `seed:uji`, karena seed uji
membuat akun Admin dengan kata sandi bersama). Flag `--izinkan-server` melewati pengaman ini; pakai
hanya bila database tujuan memang boleh dikosongkan atau diisi data uji.

Pakai `db:reset` bila butuh kondisi bersih:
- sebelum UAT atau putaran black-box dari awal;
- bila ingin angka dashboard sama persis dengan hitungan manual dokumen pengujian
  (data bawaan dibuat relatif terhadap hari pertama kali di-seed, lalu "menua");
- bila `npm run seed:uji` berhenti karena akun uji sempat memproses data bawaan
  (mis. Pustakawan uji mengembalikan pinjaman Anggota bawaan).

Tanpa `db:reset`, `npm run seed:uji` tetap boleh dijalankan ulang kapan saja untuk mengembalikan
data uji ke kondisi awal. Untuk uji dashboard, bandingkan layar dengan angka total yang dicetak
`seed:uji` pada hari yang sama. Akun lain yang dibuat saat pengujian (mis. lewat Kelola Akun)
tidak ikut dihapus oleh `seed:uji`.

Script menolak berjalan bila `NODE_ENV=production` kecuali dengan `--izinkan-server`
(hanya dengan persetujuan pengelola server).

## Akun uji

Login lewat halaman login atau `POST /api/auth/login` dengan pengenal di bawah.

| Pengenal | Peran | Kondisi awal |
|---|---|---|
| `UJI-ADM-01` | Admin | Akun utama pengujian Admin |
| `UJI-ADM-02` | Admin | Objek ubah/nonaktif sesama Admin |
| `UJI-PST-01` | Pustakawan | Pencatat transaksi, verifikator, penanggap |
| `UJI-PST-02` | Pustakawan | Uji akses dan transaksi paralel |
| `UJI-PGL-01` | Pengelola | Akses dashboard |
| `9900000001` | Anggota | Bersih, boleh pinjam |
| `9900000002` | Anggota | 2 pinjaman aktif (batas 3) |
| `9900000003` | Anggota | 3 pinjaman aktif (batas penuh) |
| `9900000004` | Anggota | 2 pinjaman terlambat (3 dan 28 hari) dengan denda berjalan |
| `9900000005` | Anggota | 2 denda belum lunas (satu pernah dikoreksi) |
| `9900000006` | Anggota | 1 denda dengan pembayaran menunggu verifikasi |
| `9900000007` | Anggota | **Nonaktif** ("Masa keanggotaan berakhir") |
| `9900000008` | Anggota | Calon diubah perannya |
| `9900000009` | Anggota | Jatuh tempo hari ini, denda lunas setelah 1 bukti ditolak, riwayat chatbot & permintaan |

Koleksi khusus: `KOL-UJI-035` dan `KOL-UJI-039` nonaktif, kedua eksemplar `KOL-UJI-021` sedang
dipinjam (stok habis), `KOL-UJI-006` untuk uji ISBN/kode ganda.

## Catatan

- Tanggal relatif terhadap hari script dijalankan (WIB), jadi status terlambat selalu benar.
- Hari terlambat tidak menghitung hari Minggu (aturan modul denda), jadi nominal denda bergantung
  pada hari seed dijalankan. Angka yang benar dicetak di akhir `npm run seed:uji`.
- Denda pinjaman yang masih terlambat dihitung ulang saat backend dinyalakan dan setiap 00:00.
  Bandingkan angka dashboard pada hari yang sama dengan saat seed dijalankan.
- Seed uji menambah satu riwayat tarif (500 -> 1000, oleh `UJI-ADM-01`, 120 hari lalu) agar tarif
  Rp1.000 berlaku di seluruh rentang data uji.
- `seed:uji` mengembalikan konfigurasi ke nilai acuan (batas 3, durasi 7, tarif 1.000, chatbot aktif) dan
  mencetak nilai lama yang ditimpa (mis. `durasi_pinjam_hari: 14 -> 7`) agar bisa dikembalikan manual.
- `seed:uji` berjalan dalam satu transaksi: bila gagal di tengah, database kembali seperti sebelum dijalankan.
  Berkas bukti disalin sebelum database diubah.
  Bila data uji sudah terkait dengan data lain (mis. ditanggapi staf non-uji), script berhenti tanpa
  mengubah apa pun dan meminta `db:reset`.
- Nilai status mengikuti yang ditulis aplikasi saat ini. Beberapa memicu bug antar modul yang
  memang ingin dimunculkan saat black-box (mis. Anggota yang punya denda masih bisa meminjam).
