import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import '../src/config/database.js';
import { FAQ_AWAL } from '../src/modules/auth-chatbot/faq.data.mjs';

const prisma = new PrismaClient();

const ROLES = ['Anggota', 'Pustakawan', 'Admin', 'Pengelola'];

// Akun Admin pertama diambil dari variabel lingkungan, tidak ditulis di kode
const ADMIN_PENGENAL = String(process.env.ADMIN_PENGENAL ?? '').trim();
const ADMIN_NAMA = String(process.env.ADMIN_NAMA ?? '').trim();
const ADMIN_KATA_SANDI = String(process.env.ADMIN_KATA_SANDI ?? '');

const KONFIGURASI = [
  {
    kunci_parameter: 'chatbot_aktif',
    nilai: 'true',
    tipe_data: 'boolean',
    satuan: null,
    nilai_min: null,
    nilai_maks: null,
    wajib: true,
  },
  {
    kunci_parameter: 'chatbot_panjang_maks',
    nilai: '300',
    tipe_data: 'integer',
    satuan: 'karakter',
    nilai_min: '20',
    nilai_maks: '2000',
    wajib: true,
  },
];

async function main() {
  for (const nama_role of ROLES) {
    await prisma.role.upsert({ where: { nama_role }, update: {}, create: { nama_role } });
  }

  if (ADMIN_PENGENAL && ADMIN_KATA_SANDI) {
    if (ADMIN_KATA_SANDI.length < 8) {
      throw new Error('ADMIN_KATA_SANDI minimal 8 karakter.');
    }
    const role = await prisma.role.findUnique({ where: { nama_role: 'Admin' } });
    const hash = await bcrypt.hash(ADMIN_KATA_SANDI, 10);
    await prisma.pengguna.upsert({
      where: { pengenal: ADMIN_PENGENAL },
      update: {}, // akun yang sudah ada tidak diubah atau direset
      create: {
        id_role: role.id_role,
        pengenal: ADMIN_PENGENAL,
        nama: ADMIN_NAMA || ADMIN_PENGENAL,
        kata_sandi_hash: hash,
        status_aktif: true,
        dibuat_pada: new Date(),
      },
    });
    console.log(`Akun Admin siap: ${ADMIN_PENGENAL}`);
  } else {
    console.log('ADMIN_PENGENAL / ADMIN_KATA_SANDI kosong, akun Admin tidak dibuat.');
  }

  for (const k of KONFIGURASI) {
    await prisma.konfigurasiSistem.upsert({
      where: { kunci_parameter: k.kunci_parameter },
      update: {},
      create: k,
    });
  }

  // Tambahkan FAQ yang belum ada. FAQ yang sudah ada (termasuk hasil ubahan Pustakawan) tidak disentuh.
  const sudahAda = new Set(
    (await prisma.faq.findMany({ select: { pertanyaan: true } })).map((f) =>
      String(f.pertanyaan ?? '').trim().toLowerCase(),
    ),
  );
  const faqBaru = FAQ_AWAL.filter((f) => !sudahAda.has(f.pertanyaan.toLowerCase()));
  if (faqBaru.length) {
    await prisma.faq.createMany({ data: faqBaru.map((f) => ({ ...f, status_aktif: true })) });
  }
  console.log(`FAQ baru ditambahkan: ${faqBaru.length}`);

  console.log('Seed selesai.');
}

main()
  .catch((err) => {
    console.error('Seed gagal:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());