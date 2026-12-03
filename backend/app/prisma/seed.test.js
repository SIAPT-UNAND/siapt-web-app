import { describe, expect, it, vi } from 'vitest';
import { createSeedRecordIfMissing, upsertSeedRecord } from './seed.js';

describe('seed record helpers', () => {
  it('uses an empty upsert update to preserve existing values', async () => {
    const record = { key: 'example', value: 'user value' };
    const model = { upsert: vi.fn().mockResolvedValue(record) };

    await expect(
      upsertSeedRecord(model, { key: 'example' }, { key: 'example', value: 'seed value' }, ['key'])
    ).resolves.toBe(record);

    expect(model.upsert).toHaveBeenCalledWith({
      where: { key: 'example' },
      create: { key: 'example', value: 'seed value' },
      update: {},
    });
  });

  it('does not create a duplicate when a matching record already exists', async () => {
    const record = { name: 'Existing author' };
    const model = {
      findFirst: vi.fn().mockResolvedValue(record),
      create: vi.fn(),
    };

    await expect(
      createSeedRecordIfMissing(model, { name: 'Existing author' }, { name: 'Existing author' }, ['name'])
    ).resolves.toBe(record);
    expect(model.create).not.toHaveBeenCalled();
  });

  it('creates a missing record and rejects seed-key collisions', async () => {
    const data = { code: 'SEED-001', title: 'Seed book' };
    const model = {
      findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ ...data, title: 'Other book' }),
      create: vi.fn().mockResolvedValue(data),
    };

    await expect(
      createSeedRecordIfMissing(model, { code: data.code }, data, ['title'])
    ).resolves.toBe(data);
    await expect(
      createSeedRecordIfMissing(model, { code: data.code }, data, ['title'])
    ).rejects.toThrow('Seed data conflicts with existing "title"');
    expect(model.create).toHaveBeenCalledTimes(1);
  });
});
