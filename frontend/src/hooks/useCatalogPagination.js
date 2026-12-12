import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

function filterLocalBooks(
  collections,
  {
    searchQuery,
    searchBy,
    selectedCategory,
    onlyAvailable,
    coverFilter,
    statusFilter = 'semua',
    eksemplarStatusFilter = 'semua',
    includeInactive = false,
  }
) {
  const query = (searchQuery || '').trim().toLowerCase();

  return collections
    .filter((item) => {
      const isBookActive = item.status_aktif !== false;
      const matchActiveStatus = includeInactive || isBookActive;
      const matchStatusFilter =
        !statusFilter ||
        statusFilter === 'semua' ||
        (statusFilter === 'aktif' && isBookActive) ||
        (statusFilter === 'nonaktif' && !isBookActive);
      const normalizedEksFilter = String(eksemplarStatusFilter || 'semua')
        .trim()
        .toUpperCase();
      const eksemplarList = Array.isArray(item.eksemplar) ? item.eksemplar : [];
      const matchEksemplarStatus =
        normalizedEksFilter === 'SEMUA' ||
        (eksemplarList.length > 0
          ? eksemplarList.some(
              (eks) =>
                String(eks?.status || 'TERSEDIA').trim().toUpperCase() === normalizedEksFilter
            )
          : normalizedEksFilter === 'TERSEDIA' && item.stok_tersedia > 0);
      const matchCategory =
        !selectedCategory || selectedCategory === 'Semua' || item.kategori === selectedCategory;
      const matchAvailability = !onlyAvailable || item.stok_tersedia > 0;
      const hasCover = Boolean(String(item.sampul || '').trim());
      const matchCover =
        !coverFilter ||
        coverFilter === 'semua' ||
        (coverFilter === 'belum' && !hasCover) ||
        (coverFilter === 'sudah' && hasCover);

      if (!query) {
        return (
          matchActiveStatus &&
          matchStatusFilter &&
          matchEksemplarStatus &&
          matchCategory &&
          matchAvailability &&
          matchCover
        );
      }

      let matchQuery = false;
      if (searchBy === 'judul') {
        matchQuery = Boolean(item.judul && item.judul.toLowerCase().includes(query));
      } else if (searchBy === 'penulis') {
        matchQuery = Boolean(item.pengarang && item.pengarang.toLowerCase().includes(query));
      } else if (searchBy === 'isbn') {
        matchQuery = Boolean(item.isbn && item.isbn.toLowerCase().includes(query));
      } else if (searchBy === 'penerbit') {
        matchQuery = Boolean(item.penerbit && item.penerbit.toLowerCase().includes(query));
      } else if (searchBy === 'kategori') {
        matchQuery = Boolean(item.kategori && item.kategori.toLowerCase().includes(query));
      } else {
        matchQuery = Boolean(
          (item.judul && item.judul.toLowerCase().includes(query)) ||
            (item.pengarang && item.pengarang.toLowerCase().includes(query)) ||
            (item.isbn && item.isbn.toLowerCase().includes(query)) ||
            (item.penerbit && item.penerbit.toLowerCase().includes(query)) ||
            (item.kategori && item.kategori.toLowerCase().includes(query)) ||
            (item.kode_koleksi && item.kode_koleksi.toLowerCase().includes(query)) ||
            (item.nomor_panggil && item.nomor_panggil.toLowerCase().includes(query))
        );
      }

      return (
        matchActiveStatus &&
        matchStatusFilter &&
        matchEksemplarStatus &&
        matchQuery &&
        matchCategory &&
        matchAvailability &&
        matchCover
      );
    })
    .sort((a, b) => (b.id_koleksi || 0) - (a.id_koleksi || 0));
}

/**
 * Hook pagination & pencarian katalog untuk halaman Publik, Anggota, dan Pustakawan.
 * - Saat `serverPagination = true`, data diambil per halaman dari `GET /api/koleksi`
 *   sehingga aman untuk ribuan hingga ratusan ribu koleksi tanpa memuat semua baris sekaligus.
 * - Saat `serverPagination = false`, memfilter prop `collections` secara lokal (kompatibel untuk unit test komponen terisolasi).
 */
export default function useCatalogPagination({
  serverPagination = false,
  collections = [],
  itemsPerPage = 15,
  currentPage = 1,
  onPageChange,
  searchQuery = '',
  searchBy = 'all',
  selectedCategory = 'Semua',
  onlyAvailable = false,
  coverFilter = 'semua',
  statusFilter = 'semua',
  eksemplarStatusFilter = 'semua',
  includeInactive = false,
  // Minta server menghitung eksemplar hasil saringan (kueri mahal); hanya halaman pustakawan.
  withEksemplarCount = false,
  isLoadingExternal = false,
  externalError = null,
  onRefreshExternal,
  refreshKey = 0,
}) {
  const [debouncedQuery, setDebouncedQuery] = useState(() => searchQuery.trim());
  const [serverState, setServerState] = useState({
    items: [],
    totalFiltered: 0,
    totalPages: 1,
    stats: {
      totalJudul: 0,
      totalEksemplar: 0,
      totalTersedia: 0,
      filteredEksemplar: 0,
    },
    isLoading: Boolean(serverPagination),
    error: null,
  });
  const [internalRefreshTick, setInternalRefreshTick] = useState(0);
  const requestSeqRef = useRef(0);

  // Debounce kata kunci pencarian pada mode server-side (kosong langsung dieksekusi tanpa tunda)
  useEffect(() => {
    if (!serverPagination) return undefined;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [serverPagination, searchQuery]);

  // Fetch halaman aktif dari backend pada mode serverPagination
  useEffect(() => {
    if (!serverPagination) return undefined;

    const seq = ++requestSeqRef.current;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;

    setServerState((prev) => ({
      ...prev,
      isLoading: true,
      error: null,
    }));

    const params = new URLSearchParams({
      page: String(Math.max(1, currentPage)),
      limit: String(itemsPerPage),
    });
    if (debouncedQuery) {
      params.set('q', debouncedQuery);
      params.set('searchBy', searchBy || 'all');
    }
    if (selectedCategory && selectedCategory !== 'Semua') {
      params.set('kategori', selectedCategory);
    }
    if (onlyAvailable) {
      params.set('onlyAvailable', 'true');
    }
    if (coverFilter && coverFilter !== 'semua') {
      params.set('sampul', coverFilter);
    }
    if (statusFilter && statusFilter !== 'semua') {
      params.set('statusAktif', statusFilter);
    }
    if (eksemplarStatusFilter && eksemplarStatusFilter !== 'semua') {
      params.set('statusEksemplar', eksemplarStatusFilter);
    }
    if (includeInactive) {
      params.set('includeInactive', 'true');
    }
    if (withEksemplarCount) {
      params.set('withEksemplarCount', '1');
    }

    (async () => {
      try {
        const res = await fetch(
          `/api/koleksi?${params.toString()}`,
          controller ? { signal: controller.signal } : undefined
        );
        if (!res.ok) {
          throw new Error('Gagal memuat data koleksi dari database');
        }
        const json = await res.json();
        if (!json || !json.success || !Array.isArray(json.data)) {
          throw new Error(json?.message || 'Respons server katalog tidak valid');
        }
        if (seq !== requestSeqRef.current) return;

        const data = json.data;
        const meta = json.meta || {};
        const totalFiltered =
          typeof meta.total === 'number' ? meta.total : data.length;
        const totalPages = Math.max(
          1,
          typeof meta.totalPages === 'number'
            ? meta.totalPages
            : Math.ceil(totalFiltered / itemsPerPage)
        );

        // Jika halaman saat ini melebihi totalPages (mis. usai hapus item terakhir di halaman akhir), sesuaikan halaman
        if (currentPage > totalPages && onPageChange) {
          onPageChange(totalPages);
        }

        const pageEks = data.reduce((sum, b) => sum + (Number(b.total_stok) || 0), 0);
        const pageTersedia = data.reduce((sum, b) => sum + (Number(b.stok_tersedia) || 0), 0);
        const statsMeta = meta.stats || {};

        setServerState({
          items: data,
          totalFiltered,
          totalPages,
          stats: {
            totalJudul:
              typeof statsMeta.total_judul === 'number' ? statsMeta.total_judul : totalFiltered,
            totalEksemplar:
              typeof statsMeta.total_eksemplar === 'number' ? statsMeta.total_eksemplar : pageEks,
            totalTersedia:
              typeof statsMeta.stok_tersedia === 'number' ? statsMeta.stok_tersedia : pageTersedia,
            filteredEksemplar:
              typeof statsMeta.filtered_eksemplar === 'number'
                ? statsMeta.filtered_eksemplar
                : pageEks,
          },
          isLoading: false,
          error: null,
        });
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== requestSeqRef.current) return;
        setServerState((prev) => ({
          ...prev,
          isLoading: false,
          error: err.message || 'Gagal terhubung ke server database',
        }));
      }
    })();

    return () => {
      if (controller) controller.abort();
    };
  }, [
    serverPagination,
    currentPage,
    itemsPerPage,
    debouncedQuery,
    searchBy,
    selectedCategory,
    onlyAvailable,
    coverFilter,
    statusFilter,
    eksemplarStatusFilter,
    includeInactive,
    withEksemplarCount,
    refreshKey,
    internalRefreshTick,
    onPageChange,
  ]);

  const refresh = useCallback(() => {
    if (serverPagination) {
      setInternalRefreshTick((n) => n + 1);
    }
    if (onRefreshExternal) {
      onRefreshExternal();
    }
  }, [serverPagination, onRefreshExternal]);

  const localComputed = useMemo(() => {
    if (serverPagination) return null;
    const baseCollections = includeInactive
      ? collections
      : collections.filter((item) => item.status_aktif !== false);
    const filtered = filterLocalBooks(collections, {
      searchQuery,
      searchBy,
      selectedCategory,
      onlyAvailable,
      coverFilter,
      statusFilter,
      eksemplarStatusFilter,
      includeInactive,
    });
    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / itemsPerPage));
    const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
    const startIndex = (safeCurrentPage - 1) * itemsPerPage;
    const items = filtered.slice(startIndex, startIndex + itemsPerPage);

    const totalEksemplar = baseCollections.reduce((acc, c) => acc + (Number(c.total_stok) || 0), 0);
    const totalTersedia = baseCollections.reduce((acc, c) => acc + (Number(c.stok_tersedia) || 0), 0);
    const filteredEksemplar = filtered.reduce((acc, c) => acc + (Number(c.total_stok) || 0), 0);

    return {
      items,
      totalFiltered,
      totalPages,
      safeCurrentPage,
      startIndex,
      stats: {
        totalJudul: baseCollections.length,
        totalEksemplar,
        totalTersedia,
        filteredEksemplar,
      },
    };
  }, [
    serverPagination,
    collections,
    searchQuery,
    searchBy,
    selectedCategory,
    onlyAvailable,
    coverFilter,
    statusFilter,
    eksemplarStatusFilter,
    includeInactive,
    itemsPerPage,
    currentPage,
  ]);

  if (serverPagination) {
    const safeCurrentPage = Math.min(Math.max(1, currentPage), serverState.totalPages);
    const startIndex = (safeCurrentPage - 1) * itemsPerPage;
    const isTypingDebounce = searchQuery.trim() !== debouncedQuery;
    return {
      items: serverState.items,
      totalFiltered: serverState.totalFiltered,
      totalPages: serverState.totalPages,
      safeCurrentPage,
      startIndex,
      isLoading: serverState.isLoading || isTypingDebounce || isLoadingExternal,
      error: serverState.error || externalError,
      stats: serverState.stats,
      refresh,
    };
  }

  return {
    ...localComputed,
    isLoading: isLoadingExternal,
    error: externalError,
    refresh,
  };
}
