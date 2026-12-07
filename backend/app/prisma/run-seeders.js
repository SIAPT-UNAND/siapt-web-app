import '../src/config/database.js';
import { readdir } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { pathToFileURL } from 'node:url';

const prisma = new PrismaClient();

export async function runSeeders(directory = new URL('./seeders/', import.meta.url), database = prisma) {
  const files = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => entry.name)
    .sort();

  for (const file of files) {
    const { default: seed } = await import(new URL(file, directory));
    if (typeof seed !== 'function') {
      throw new TypeError(`Seeder ${file} must default-export a function`);
    }
    await database.$transaction((transaction) => seed(transaction));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSeeders()
    .catch((error) => {
      console.error('❌ Terjadi kesalahan saat menjalankan seeder tambahan:', error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
