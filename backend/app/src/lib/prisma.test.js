import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// PrismaClient ditiru supaya test tidak membutuhkan database.
const dibuat = vi.hoisted(() => []);
vi.mock('@prisma/client', () => ({
  PrismaClient: class PrismaClient {
    constructor(options) {
      this.options = options;
      dibuat.push(this);
    }

    siapa() {
      return this;
    }
  },
}));

const muatPrisma = async () => {
  vi.resetModules();
  return import('./prisma.js');
};

describe('prisma client', () => {
  beforeEach(() => {
    delete globalThis.prisma;
    dibuat.length = 0;
  });

  afterEach(() => {
    delete globalThis.prisma;
    vi.unstubAllEnvs();
  });

  it('tidak membuat PrismaClient hanya karena modul diimpor', async () => {
    const { prisma, default: bawaan } = await muatPrisma();

    expect(bawaan).toBe(prisma);
    expect(dibuat).toHaveLength(0);
    expect(globalThis.prisma).toBeUndefined();
  });

  it('development: mencatat query, error, dan warn lalu menyimpan instance di globalThis', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const { prisma } = await muatPrisma();

    expect(prisma.options.log).toEqual(['query', 'error', 'warn']);
    expect(globalThis.prisma).toBe(dibuat[0]);
  });

  it('selain development: hanya mencatat error', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { prisma } = await muatPrisma();

    expect(prisma.options.log).toEqual(['error']);
  });

  it('hanya membuat satu instance walaupun diakses berkali-kali', async () => {
    const { prisma } = await muatPrisma();

    expect(prisma.options).toBe(prisma.options);
    expect(dibuat).toHaveLength(1);
  });

  it('method dipanggil dengan instance asli sebagai this', async () => {
    const { prisma } = await muatPrisma();

    expect(prisma.siapa()).toBe(dibuat[0]);
  });

  it('memakai instance yang sudah ada di globalThis', async () => {
    globalThis.prisma = { nama: 'instance-lama' };
    const { prisma } = await muatPrisma();

    expect(prisma.nama).toBe('instance-lama');
    expect(dibuat).toHaveLength(0);
  });
});