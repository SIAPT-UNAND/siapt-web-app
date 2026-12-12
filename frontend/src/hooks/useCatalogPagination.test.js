import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import useCatalogPagination from './useCatalogPagination.js';

const responsKatalog = (filtered_eksemplar) => ({
  ok: true,
  json: async () => ({
    success: true,
    data: [{ id_koleksi: 1, judul: 'Clean Code', total_stok: 2, stok_tersedia: 1 }],
    meta: {
      total: 1,
      totalPages: 1,
      stats: { total_judul: 10, total_eksemplar: 30, stok_tersedia: 20, filtered_eksemplar },
    },
  }),
});

const paramsPanggilanTerakhir = () => new URL(fetch.mock.lastCall[0], 'http://x').searchParams;

describe('useCatalogPagination: withEksemplarCount', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('bawaan (katalog publik/anggota): tidak meminta hitungan eksemplar; null -> jumlah per halaman', async () => {
    fetch.mockResolvedValue(responsKatalog(null));
    const { result } = renderHook(() =>
      useCatalogPagination({ serverPagination: true, selectedCategory: 'Ilmu Komputer' })
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(paramsPanggilanTerakhir().has('withEksemplarCount')).toBe(false);
    expect(paramsPanggilanTerakhir().get('kategori')).toBe('Ilmu Komputer');
    expect(result.current.stats.filteredEksemplar).toBe(2);
  });

  it('withEksemplarCount: true (halaman pustakawan) mengirim withEksemplarCount=1 dan memakai nilai server', async () => {
    fetch.mockResolvedValue(responsKatalog(1234));
    const { result } = renderHook(() =>
      useCatalogPagination({ serverPagination: true, searchQuery: '', withEksemplarCount: true })
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(paramsPanggilanTerakhir().get('withEksemplarCount')).toBe('1');
    expect(result.current.stats.filteredEksemplar).toBe(1234);
  });
});
