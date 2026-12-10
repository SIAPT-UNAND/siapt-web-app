-- CreateIndex
CREATE FULLTEXT INDEX `pengarang_nama_pengarang_ft` ON `pengarang`(`nama_pengarang`);

-- CreateIndex
CREATE INDEX `koleksi_judul_idx` ON `koleksi`(`judul`);

-- CreateIndex
CREATE INDEX `koleksi_isbn_idx` ON `koleksi`(`isbn`);

-- CreateIndex
CREATE INDEX `koleksi_nomor_panggil_idx` ON `koleksi`(`nomor_panggil`);

-- CreateIndex
CREATE FULLTEXT INDEX `koleksi_judul_ft` ON `koleksi`(`judul`);

-- CreateIndex
CREATE FULLTEXT INDEX `koleksi_penerbit_ft` ON `koleksi`(`penerbit`);

-- CreateIndex
CREATE INDEX `detail_peminjaman_status_id_peminjaman_idx` ON `detail_peminjaman`(`status`, `id_peminjaman`);

