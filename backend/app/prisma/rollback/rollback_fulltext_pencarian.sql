-- Rollback migrasi 20261210121547_fulltext_pencarian (hanya indeks, data tidak tersentuh).
DROP INDEX `pengarang_nama_pengarang_ft` ON `pengarang`;
DROP INDEX `koleksi_judul_idx` ON `koleksi`;
DROP INDEX `koleksi_isbn_idx` ON `koleksi`;
DROP INDEX `koleksi_nomor_panggil_idx` ON `koleksi`;
DROP INDEX `koleksi_judul_ft` ON `koleksi`;
DROP INDEX `koleksi_penerbit_ft` ON `koleksi`;
DROP INDEX `detail_peminjaman_status_id_peminjaman_idx` ON `detail_peminjaman`;
DELETE FROM `_prisma_migrations` WHERE `migration_name` = '20261210121547_fulltext_pencarian';
