# SIAPT UNAND

Sistem Informasi Perpustakaan Terpadu Universitas Andalas untuk mendukung
pengelolaan layanan perpustakaan, koleksi, sirkulasi, repositori, dan
integrasi data antar sistem.

## Struktur Proyek

```text
siapt-web-app/
├── frontend/              # Aplikasi web SIAPT berbasis React
├── backend/
│   ├── app/               # REST API dan logika bisnis aplikasi
│   └── slims-sync/        # Integrasi sinkronisasi data dengan SLiMS
├── .github/               # Konfigurasi repository
├── CONTRIBUTING.md        # Panduan kontribusi dan standar pengembangan
├── package.json           # Konfigurasi monorepo dan script utama
└── README.md              # Dokumentasi proyek
```

## Teknologi

### Frontend

- React 19
- Vite
- Vitest
- React Testing Library

### Backend (App)

- Node.js
- Express 4
- Vitest
- Supertest

## Prasyarat

Pastikan perangkat berikut sudah terpasang sebelum melakukan instalasi:

- Node.js 22.12.0 atau versi yang lebih baru pada major version 22.
- npm 10 atau versi yang lebih baru.
- Git.
- MySQL 8.4 atau versi yang kompatibel.

Node.js 22 LTS digunakan karena versi Vite yang dipakai membutuhkan
Node.js 20.19.0 atau versi 22.12.0 ke atas. npm 10 sudah disertakan pada
Node.js 22. Periksa versi yang terpasang:

```bash
node --version
npm --version
git --version
```

## Instalasi

Unduh repository dan pasang seluruh dependensi dari root proyek:

```bash
git clone https://github.com/SIAPT-UNAND/siapt-web-app.git
cd siapt-web-app
npm install
```

Salin file environment contoh ke file environment lokal:

```bash
cp backend/app/.env.example backend/app/.env
```

Sesuaikan nilai database pada `backend/app/.env`:

| Variabel | Contoh | Keterangan |
|---|---|---|
| `DB_HOST` | `localhost` | Host MySQL lokal |
| `DB_PORT` | `3306` | Port MySQL |
| `DB_NAME` | `siapt` | Nama database |
| `DB_USER` | `siapt` | Pengguna MySQL |
| `DB_PASSWORD` | `<password>` | Password pengguna MySQL |

Database tidak dibuat atau dimigrasikan secara otomatis saat menjalankan
aplikasi secara lokal. Buat database terlebih dahulu, lalu jalankan migrasi:

```sql
CREATE DATABASE siapt CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

```bash
npm run migrate:deploy -w @siapt/backend-app
```

Untuk mengisi data awal yang dibutuhkan aplikasi, jalankan seed setelah
migrasi berhasil:

```bash
npm run seed -w @siapt/backend-app
```

Untuk lingkungan pengembangan yang perlu membuat atau memperbarui migrasi
Prisma berdasarkan perubahan schema:

```bash
npm run migrate -w @siapt/backend-app
```

Jangan commit file `.env` atau nilai konfigurasi yang bersifat rahasia.

## Menjalankan Aplikasi

Jalankan frontend dan backend secara bersamaan:

```bash
npm run dev
```

Atau jalankan salah satu service:

```bash
npm run dev:frontend
npm run dev:app
```

## Pengujian dan Validasi

Jalankan lint:

```bash
npm run lint
```

Jalankan seluruh test:

```bash
npm test
```

Stack pengujian:

- **Vitest** untuk unit test frontend dan backend.
- **React Testing Library** untuk menguji perilaku komponen React dari sudut
  pandang pengguna.
- **Supertest** untuk menguji endpoint dan integrasi HTTP Express.

Test frontend tidak boleh bergantung pada server backend atau database nyata.
Test backend menggunakan fixture atau test double untuk unit test, sedangkan
Supertest digunakan untuk memvalidasi kontrak HTTP aplikasi Express.

Jalankan build frontend:

```bash
npm run build
```

Jalankan seluruh pemeriksaan sebelum membuat Pull Request:

```bash
npm run check
```

## Kontrak API

Endpoint API utama tersedia di bawah namespace `/api`. Response sukses
menggunakan format:

```json
{
  "success": true,
  "data": {}
}
```

Response error menggunakan format:

```json
{
  "success": false,
  "message": "Penjelasan error"
}
```

Endpoint pemeriksaan kesehatan layanan tersedia di `/api/health`.

## Kontribusi

## CI/CD dan Deployment

Pipeline GitHub Actions menjalankan CI lint, test, coverage minimum 75%, build
frontend, dan build Docker untuk Pull Request ke `main` atau `staging` serta
push branch `feat/*`, `fix/*`, `chore/*`, `test/*`, dan `docs/*`.

Deployment dipisahkan berdasarkan branch:

- Push langsung atau merge ke `staging` langsung menjalankan deployment staging.
- Push langsung atau merge ke `main` menaikkan versi semver otomatis, push image
  ke GHCR (`ghcr.io/siapt-unand/siapt-web-app:vX.Y.Z`), membuat git tag, lalu
  deploy production dari image tersebut. Lihat
  [Rilis production](#rilis-production).
- Deployment branch utama tidak menjalankan ulang job coverage; gate coverage
  hanya diperlukan pada PR dan branch pengembangan.

Pasang satu GitHub Actions runner Linux pada setiap server:

```bash
# Jalankan perintah ini di server sebagai pengguna yang terdaftar sebagai
# runner dan memiliki akses Docker.
./config.sh --url https://github.com/SIAPT-UNAND/siapt-web-app --token <RUNNER_TOKEN>
```

Daftarkan runner staging dengan label `siapt-staging`, `linux`, dan
`self-hosted`. Daftarkan runner production dengan label `siapt-production`,
`linux`, dan `self-hosted`.

Buat GitHub Environments `staging` dan `production`. Konfigurasikan variabel
serta secret pada masing-masing Environment, sehingga password kedua server
tidak tercampur:

| Environment | Variables | Secrets |
|---|---|---|
| `staging` | `MYSQL_DATABASE`, `MYSQL_USER`, `APP_PORT`, `WA_NUMBER`, `GEMINI_MODEL` (opsional) | `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `JWT_SECRET`, `GEMINI_API_KEY` (opsional) |
| `production` | `MYSQL_DATABASE`, `MYSQL_USER`, `APP_PORT`, `WA_NUMBER`, `GEMINI_MODEL` (opsional) | `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `JWT_SECRET`, `GEMINI_API_KEY` (opsional) |

`WA_NUMBER` adalah nomor WhatsApp Pustakawan (kode negara, hanya angka). Jika kosong,
tombol WhatsApp pada chatbot tidak muncul, sehingga deployment gagal bila variabel ini belum diisi.

Docker Compose menjalankan tiga service:

- `app`: Express API sekaligus aset build frontend.
- `db`: MySQL yang hanya dapat diakses pada jaringan Compose.
- `caddy`: reverse proxy lokal yang meneruskan request ke `app`.
Backend dan database tidak dipublikasikan ke host. Caddy hanya bind ke loopback
pada port `APP_PORT` (default `8080`). Cloudflare Tunnel, jika dipasang,
menjadi service atau instalasi terpisah di luar repository dan harus mengarah
ke `http://127.0.0.1:8080`.

Salin `.env.deploy.example` menjadi `.env.deploy` di server lalu ubah nilai
password dan domain. Jalankan lokal untuk memverifikasi Compose:

```bash
docker compose --env-file .env.deploy up -d --build
curl --fail http://127.0.0.1:8080/api/health
docker compose --env-file .env.deploy ps
```

GitHub Actions runner otomatis membaca `Caddyfile`, build image, menjalankan
migrasi Prisma saat kontainer `app` start, lalu mengganti service dengan
Compose tanpa perlu mengubah atau mengekspos backend ke internet.

Saat kontainer `app` start, `prisma migrate deploy` dan `seed:auth-chatbot`
(role, pengaturan chatbot, FAQ awal) selalu dijalankan. Akun Admin pertama
dibuat jika secret `ADMIN_PENGENAL` dan `ADMIN_KATA_SANDI` (minimal 8 karakter)
diisi; variable `ADMIN_NAMA` opsional, dan akun yang sudah ada tidak diubah.
Seeding data contoh ikut berjalan jika `SEED_ON_START=true` (default di staging, mati di
produksi); kegagalan seed dicatat di log tanpa menghentikan aplikasi. Secret
`JWT_SECRET` (minimal 32 karakter) wajib ada di GitHub environment;
`GEMINI_API_KEY` (secret), `GEMINI_MODEL`, `WA_NUMBER`, dan `SEED_ON_START`
(variable) opsional. Untuk mengisi data secara manual, gunakan command di bawah.
Perintah `seed` menjalankan `seed.js` dan semua file
`.js` di [`backend/app/prisma/seeders/`](./backend/app/prisma/seeders/).
Seeder berjalan dalam transaksi dan harus idempotent: data yang sudah ada
tidak dihapus atau ditimpa, sedangkan data yang belum ada ditambahkan.

```bash
docker compose --env-file .env.deploy exec app npm run seed -w @siapt/backend-app
```

### Rilis production

Setiap push atau merge ke `main` (normalnya PR `staging` → `main`) menjalankan
job `release` lalu `deploy-production`:

1. `release` menghitung versi, build image, push ke GHCR sebagai `:vX.Y.Z`,
   `:latest`, dan `:sha-<commit>`, lalu membuat git tag `vX.Y.Z`.
2. `deploy-production` di runner `siapt-production` menjalankan
   `docker compose pull app` dan `up -d --no-build` dengan image versi itu.
   Server production tidak build image sendiri.

Versi dihitung dari commit sejak tag `v*` terakhir (Conventional Commits):
`feat!:` atau `BREAKING CHANGE:` menaikkan major, `feat:` menaikkan minor,
selain itu patch. Tanpa tag sama sekali hitungan mulai dari `v0.0.0`; untuk
memulai dari `v1.0.0`, buat tag itu di `main` sebelum merge berikutnya:

```bash
git fetch origin
git tag v1.0.0 origin/main
git push origin v1.0.0
```

Menyiapkan environment `production` (sekali saja):

1. **Settings** → **Environments** → **New environment** → nama `production`.
2. **Deployment branches and tags** → **Selected branches and tags** → tambah
   `main`, supaya secret production hanya terbaca dari `main`.
3. (Disarankan) aktifkan **Required reviewers**: image dan tag tetap dibuat,
   tetapi deploy menunggu persetujuan.
4. Isi secrets dan variables sesuai tabel di atas, ditambah secret
   `ADMIN_PENGENAL`/`ADMIN_KATA_SANDI` dan variable `ADMIN_NAMA` bila perlu.
   `JWT_SECRET` harus berbeda dari staging, dan `SEED_ON_START` biarkan kosong
   atau `false`. Bisa juga lewat CLI, misalnya
   `gh secret set JWT_SECRET --env production`.
5. Pastikan runner `siapt-production` berstatus **Idle** di **Settings** →
   **Actions** → **Runners**.

Image di-push dan di-pull memakai `GITHUB_TOKEN`, tanpa PAT. Jika push pertama
ditolak `permission_denied`, izinkan pembuatan package container di
**Organization settings** → **Packages**. Jika pull gagal, buka package →
**Package settings** → **Manage Actions access** → tambahkan repo ini dengan
role Read. Jika ada ruleset yang melindungi tag `v*`, tambahkan GitHub Actions
sebagai bypass.

Rollback: buka run rilis lama di tab **Actions** → **Re-run** job
`Deploy to production server`. Migrasi database tidak ikut di-rollback, jadi
pastikan skema masih cocok dengan versi lama.

Baca [`CONTRIBUTING.md`](./CONTRIBUTING.md) sebelum membuat perubahan.
Dokumen tersebut menjelaskan standar branch, Pull Request, Conventional
Commits, testing, database migration, dan keamanan.
