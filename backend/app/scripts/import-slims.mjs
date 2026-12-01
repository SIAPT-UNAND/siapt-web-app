// Memasukkan katalog SLiMS (file .sql, .sql.gz, atau CSV) ke database SIAPT.
// Cek isi file tanpa mengubah database:
//   npm run import:slims -w @siapt/backend-app -- "C:\lokasi\katalog.sql.gz" --cek
// Impor sebagian dulu (misalnya 500 judul): tambahkan --batas=500
// Impor sungguhan:
//   npm run import:slims -w @siapt/backend-app -- "C:\lokasi\katalog.sql.gz"
// Aman dijalankan berulang: data yang sudah ada dilewati, tidak ditimpa atau dihapus.
import { readFile } from 'node:fs/promises';
import '../src/config/database.js';
import { bacaEksporSlims } from '../src/modules/auth-chatbot/slims.mjs';
import { bacaDumpSlims } from '../src/modules/auth-chatbot/slims-sql.mjs';

const argumen = process.argv.slice(2);
const hanyaCek = argumen.includes('--cek');
const lokasi = argumen.find((a) => !a.startsWith('--'));
const batas = Number(argumen.find((a) => a.startsWith('--batas='))?.split('=')[1]) || Infinity;

async function impor(prisma, buku) {
  const hasil = { bukuBaru: 0, bukuSudahAda: 0, eksemplarBaru: 0, dilewati: 0 };

  for (const [urutan, b] of buku.entries()) {
    if (urutan > 0 && urutan % 500 === 0) console.log(`Diproses ${urutan} dari ${buku.length} judul...`);
    if (!b.judul) {
      hasil.dilewati += 1;
      continue;
    }
    try {
      let koleksi =
        (await prisma.koleksi.findUnique({ where: { kode_koleksi: b.kode_koleksi } })) ??
        (b.isbn ? await prisma.koleksi.findFirst({ where: { isbn: b.isbn, judul: b.judul } }) : null);

      if (koleksi) {
        hasil.bukuSudahAda += 1;
      } else {
        const kategori = await prisma.kategori.upsert({
          where: { nama_kategori: b.kategori },
          update: {},
          create: { nama_kategori: b.kategori, status_aktif: true },
        });

        const idPengarang = [];
        for (const nama of b.pengarang) {
          const orang =
            (await prisma.pengarang.findFirst({ where: { nama_pengarang: nama } })) ??
            (await prisma.pengarang.create({ data: { nama_pengarang: nama } }));
          if (!idPengarang.includes(orang.id_pengarang)) idPengarang.push(orang.id_pengarang);
        }

        koleksi = await prisma.koleksi.create({
          data: {
            kode_koleksi: b.kode_koleksi,
            id_kategori: kategori.id_kategori,
            judul: b.judul,
            isbn: b.isbn,
            penerbit: b.penerbit,
            tahun_terbit: b.tahun_terbit,
            edisi: b.edisi,
            nomor_panggil: b.nomor_panggil,
            bahasa: b.bahasa,
            deskripsi: b.deskripsi,
            status_aktif: true,
            koleksi_pengarang: {
              create: idPengarang.map((id, i) => ({ id_pengarang: id, urutan: i + 1 })),
            },
          },
        });
        hasil.bukuBaru += 1;
      }

      for (const kode of b.kode_eksemplar) {
        if (await prisma.eksemplar.findUnique({ where: { kode_eksemplar: kode } })) continue;
        // Ekspor bibliografi tidak memuat status pinjam, jadi eksemplar baru dianggap tersedia
        await prisma.eksemplar.create({
          data: {
            id_koleksi: koleksi.id_koleksi,
            kode_eksemplar: kode,
            status: 'TERSEDIA',
            dibuat_pada: new Date(),
          },
        });
        hasil.eksemplarBaru += 1;
      }
    } catch (err) {
      hasil.dilewati += 1;
      console.error(`Baris ${b.baris} ("${b.judul}") gagal: ${err.message}`);
    }
  }
  return hasil;
}

async function main() {
  if (!lokasi) {
    throw new Error(
      'Tulis lokasi file. Contoh: -- "C:\\Users\\Asus\\Downloads\\katalog.sql.gz" --cek',
    );
  }
  let semua;
  if (/\.(sql|gz)$/i.test(lokasi)) {
    console.log('Membaca file SQL, file besar bisa memakan beberapa menit...');
    semua = await bacaDumpSlims(lokasi);
  } else {
    semua = bacaEksporSlims(await readFile(lokasi, 'utf8'));
  }
  console.log(`Terbaca ${semua.length} judul.`);
  const buku = semua.slice(0, batas);
  if (buku.length < semua.length) console.log(`Hanya ${buku.length} judul pertama yang dipakai.`);

  if (hanyaCek) {
    for (const b of buku.slice(0, 5)) {
      console.log(
        `- ${b.judul} | ${b.pengarang.join('; ') || 'Anonim'} | ${b.tahun_terbit ?? '-'} | ${b.kategori} | ${b.kode_eksemplar.length} eksemplar`,
      );
    }
    console.log('Mode cek: database tidak diubah.');
    return;
  }

  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const h = await impor(prisma, buku);
    console.log(
      `Selesai. Buku baru: ${h.bukuBaru}, sudah ada: ${h.bukuSudahAda}, eksemplar baru: ${h.eksemplarBaru}, dilewati: ${h.dilewati}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Impor gagal:', err.message);
  process.exitCode = 1;
});
