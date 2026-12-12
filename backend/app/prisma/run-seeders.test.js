import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runSeeders } from './run-seeders.js';

let seederDirectory;

function createDatabase() {
  return {
    order: [],
    async $transaction(callback) {
      return callback({ order: this.order });
    },
  };
}

afterEach(async () => {
  if (seederDirectory) {
    await rm(seederDirectory, { recursive: true, force: true });
    seederDirectory = undefined;
  }
});

describe('runSeeders', () => {
  it('reruns JavaScript seeders in filename order and ignores other files', async () => {
    seederDirectory = await mkdtemp(join(tmpdir(), 'siapt-seeders-'));
    await writeFile(
      join(seederDirectory, '02-second.js'),
      'export default async (prisma) => { prisma.order.push("second"); };'
    );
    await writeFile(
      join(seederDirectory, '01-first.js'),
      'export default async (prisma) => { prisma.order.push("first"); };'
    );
    await writeFile(join(seederDirectory, 'notes.txt'), 'ignored');
    const database = createDatabase();

    await runSeeders(pathToFileURL(`${seederDirectory}${sep}`), database);
    await runSeeders(pathToFileURL(`${seederDirectory}${sep}`), database);

    expect(database.order).toEqual(['first', 'second', 'first', 'second']);
  });

  it('fails when a seeder does not export a function', async () => {
    seederDirectory = await mkdtemp(join(tmpdir(), 'siapt-seeders-'));
    await writeFile(join(seederDirectory, 'bad.js'), 'export default 42;');

    await expect(
      runSeeders(pathToFileURL(`${seederDirectory}${sep}`), {})
    ).rejects.toThrow('Seeder bad.js must default-export a function');
  });

  it('can retry a seeder after a failure', async () => {
    seederDirectory = await mkdtemp(join(tmpdir(), 'siapt-seeders-'));
    await writeFile(
      join(seederDirectory, 'retry.js'),
      `let attempts = 0;
export default async (prisma) => {
  attempts += 1;
  if (attempts === 1) throw new Error('seed failure');
  prisma.order.push('retried');
};`
    );
    const database = createDatabase();
    const directory = pathToFileURL(`${seederDirectory}${sep}`);

    await expect(runSeeders(directory, database)).rejects.toThrow('seed failure');
    await runSeeders(directory, database);

    expect(database.order).toEqual(['retried']);
  });
});
