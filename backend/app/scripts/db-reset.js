/**
 * Mengosongkan database (prisma migrate reset --force --skip-seed) dengan pengaman target.
 * Hanya untuk database lokal di laptop: menolak bila NODE_ENV=production atau host database
 * bukan localhost/127.0.0.1/::1, kecuali flag --izinkan-server diberikan dengan sengaja.
 * Pemakaian: npm run db:reset -w @siapt/backend-app
 */
import '../src/config/database.js';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hostDatabase, periksaTarget } from '../prisma/data-uji/rencana.js';

const masalah = periksaTarget({
  nodeEnv: process.env.NODE_ENV,
  databaseUrl: process.env.DATABASE_URL,
  izinkanServer: process.argv.includes('--izinkan-server'),
});

if (masalah) {
  console.error(
    `\n[db:reset] Dibatalkan. ${masalah}\n` +
      'db:reset menghapus SEMUA data dan hanya untuk database lokal di laptop. ' +
      'Tambahkan --izinkan-server hanya bila database tujuan memang boleh dikosongkan.\n',
  );
  process.exit(1);
}

console.log(`[db:reset] Mengosongkan database di host ${hostDatabase(process.env.DATABASE_URL)}...`);
const prismaCli = fileURLToPath(new URL('./prisma-cli.js', import.meta.url));
const hasil = spawnSync(process.execPath, [prismaCli, 'migrate', 'reset', '--force', '--skip-seed'], {
  stdio: 'inherit',
  env: process.env,
});
if (hasil.error) throw hasil.error;
process.exit(hasil.status ?? 1);
