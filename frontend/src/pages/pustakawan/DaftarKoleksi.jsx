import { PageHeader, SearchGroup, StatCard, Button, DataTable, Pagination, StatGrid } from '../../components/ui/Display.jsx';
import { useState, useRef } from 'react';
import Modal from '../../components/Modal.jsx';
import BookCover from '../../components/BookCover.jsx';
import RakAutocompleteInput, { mergeUniqueRaks } from './RakAutocompleteInput.jsx';
import { compressImageToWebp } from '../../utils/imageCompressor.js';
import useCatalogPagination from '../../hooks/useCatalogPagination.js';
import {
  EKSEMPLAR_STATUS_OPTIONS,
  formatEksemplarStatusLabel,
  getEksemplarStatusPillClass,
} from '../../utils/eksemplarStatus.js';
import {
  EXCEL_TEMPLATE_COLUMNS,
  OPTIONAL_EXCEL_COLUMNS,
  parseExcelFile,
  downloadExcelTemplate,
} from '../../utils/excelHelper.js';

const ITEMS_PER_PAGE = 10; // Maksimal 10 buku per halaman untuk Katalog Pustakawan
const MAX_EKSEMPLAR_SEQUENCE = 99; // Batas nomor urut eksemplar 2 digit (01-99)

const LANGUAGE_OPTIONS = [
  'Indonesia',
  'Inggris',
  'Arab',
  'Jepang',
  'Mandarin',
  'Korea',
  'Jerman',
  'Prancis',
  'Belanda',
  'Melayu',
  'Bahasa Daerah',
  'Multibahasa',
  'Lainnya',
];

export default function DaftarKoleksi({
  serverPagination = false,
  refreshKey = 0,
  collections = [],
  dbCategories = [],
  dbAuthors = [],
  dbPublishers = [],
  dbRaks = [],
  nextBookId = 0,
  isLoadingCollections = false,
  collectionError = null,
  onRefreshCollections,
  onAddCollection,
  onImportCollections,
  onUpdateCollection,
  onToggleCollectionStatus,
  onDeleteCollection,
}) {
  // State Pencarian & Filter Katalog
  const [searchQuery, setSearchQuery] = useState('');
  const [searchBy, setSearchBy] = useState('all'); // 'all' | 'judul' | 'penulis' | 'isbn' | 'penerbit' | 'kategori'
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [coverFilter, setCoverFilter] = useState('semua'); // 'semua' | 'belum' | 'sudah'
  const [statusFilter, setStatusFilter] = useState('semua'); // 'semua' | 'aktif' | 'nonaktif'
  const [eksemplarStatusFilter, setEksemplarStatusFilter] = useState('semua'); // 'semua' | 'TERSEDIA' | 'BACA_DITEMPAT' | 'DIPINJAM' | 'RUSAK' | 'HILANG'
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const resetAllFilters = () => {
    setSearchQuery('');
    setSearchBy('all');
    setSelectedCategory('Semua');
    setCoverFilter('semua');
    setStatusFilter('semua');
    setEksemplarStatusFilter('semua');
    setCurrentPage(1);
  };

  // State Pagination (Maksimal 10 buku per halaman)
  const [currentPage, setCurrentPage] = useState(1);

  // State Modal Aksi
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);

  // State Autocomplete Search Penulis & Penerbit di Form Tambah/Edit
  const [showAuthorDropdown, setShowAuthorDropdown] = useState(false);
  const [showPublisherDropdown, setShowPublisherDropdown] = useState(false);

  // State Proses Simpan / Kompresi Gambar
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [coverMeta, setCoverMeta] = useState(null);

  // State Import Excel
  const [importFileName, setImportFileName] = useState('');
  const [importPreviewRows, setImportPreviewRows] = useState([]);
  const [importConflicts, setImportConflicts] = useState([]);
  const [importError, setImportError] = useState('');
  const [isParsingExcel, setIsParsingExcel] = useState(false);

  // State Pesan Error di dalam Modal Tambah/Edit & Pop-up Notifikasi Berhasil/Gagal
  const [formModalError, setFormModalError] = useState('');
  const [feedbackModal, setFeedbackModal] = useState({
    isOpen: false,
    type: 'success', // 'success' | 'error'
    title: '',
    message: '',
  });
  const [togglingStatusId, setTogglingStatusId] = useState(null);

  // State Generator Kode Eksemplar Berdasarkan Jumlah Buku Baru
  const [generateBookCount, setGenerateBookCount] = useState(1);
  const [generateDefaultRak, setGenerateDefaultRak] = useState('');

  // Refs input file
  const addFileInputRef = useRef(null);
  const editFileInputRef = useRef(null);
  const excelFileInputRef = useRef(null);

  const {
    items: paginatedCollections,
    totalFiltered,
    totalPages,
    safeCurrentPage,
    startIndex,
    isLoading,
    error: activeError,
    stats,
    refresh: handleRefreshCatalog,
  } = useCatalogPagination({
    serverPagination,
    collections,
    itemsPerPage: ITEMS_PER_PAGE,
    currentPage,
    onPageChange: setCurrentPage,
    searchQuery,
    searchBy,
    selectedCategory,
    onlyAvailable: false,
    coverFilter,
    statusFilter,
    eksemplarStatusFilter,
    includeInactive: true,
    withEksemplarCount: true,
    isLoadingExternal: isLoadingCollections,
    externalError: collectionError,
    onRefreshExternal: onRefreshCollections,
    refreshKey,
  });

  const canRefresh = serverPagination || Boolean(onRefreshCollections);
  const knownBooks = serverPagination ? paginatedCollections : collections;

  // Daftar kategori murni diambil dari Database (tabel kategori & koleksi di database)
  const allCategoryNames = Array.from(
    new Set([
      ...dbCategories,
      ...knownBooks.map((item) => item.kategori).filter(Boolean),
    ])
  );
  const categories = ['Semua', ...allCategoryNames];

  // Gabungkan daftar seluruh Penulis yang ada di Database & Koleksi
  const allKnownAuthors = Array.from(
    new Set([
      ...dbAuthors,
      ...knownBooks.flatMap((item) =>
        (item.pengarang || '')
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
      ),
    ])
  ).sort((a, b) => a.localeCompare(b));

  // Gabungkan daftar seluruh Penerbit yang ada di Database & Koleksi
  const allKnownPublishers = Array.from(
    new Set([
      ...dbPublishers,
      ...knownBooks
        .map((item) => (item.penerbit || '').trim())
        .filter(Boolean),
    ])
  ).sort((a, b) => a.localeCompare(b));

  // Form State (Eksemplar dihitung berdasarkan daftar kode_eksemplar yang dimasukkan)
  const initialFormState = {
    judul: '',
    pengarang: '',
    kategori: allCategoryNames[0] || 'Ilmu Komputer & Sistem Informasi',
    penerbit: '',
    tahun_terbit: new Date().getFullYear(),
    isbn: '',
    nomor_panggil: '',
    edisi: '',
    bahasa: 'Indonesia',
    deskripsi: '',
    sampul: '',
    eksemplar: [
      {
        kode_eksemplar: '',
        lokasi_rak: '',
        status: 'TERSEDIA',
      },
    ],
  };

  const [bookForm, setBookForm] = useState(initialFormState);
  const [sessionAddedRaks, setSessionAddedRaks] = useState([]);

  // Gabungkan daftar seluruh Lokasi Rak yang sudah ada di tabel eksemplar DB, koleksi termuat, dan lokasi baru di sesi ini
  const allKnownRaks = mergeUniqueRaks(
    dbRaks,
    sessionAddedRaks,
    knownBooks.flatMap((item) => [
      item.lokasi_rak,
      ...(Array.isArray(item.eksemplar) ? item.eksemplar.map((e) => e?.lokasi_rak) : []),
    ])
  );

  const handleRegisterNewRak = (newRakName) => {
    const trimmed = typeof newRakName === 'string' ? newRakName.trim() : '';
    if (!trimmed) return;
    setSessionAddedRaks((prev) => mergeUniqueRaks(prev, [trimmed]));
  };

  // =========================================================================
  // LOGIKA MANAJEMEN BARIS TABEL KODE EKSEMPLAR DI MODAL TAMBAH & EDIT
  // =========================================================================
  const handleAddEksemplarRow = () => {
    setBookForm((prev) => {
      const currentList = Array.isArray(prev.eksemplar) ? prev.eksemplar : [];
      const lastRak =
        currentList.length > 0
          ? currentList[currentList.length - 1].lokasi_rak || ''
          : '';
      return {
        ...prev,
        eksemplar: [
          ...currentList,
          {
            kode_eksemplar: '',
            lokasi_rak: lastRak,
            status: 'TERSEDIA',
          },
        ],
      };
    });
  };

  const handleUpdateEksemplarRow = (index, field, value) => {
    setBookForm((prev) => {
      const currentList = Array.isArray(prev.eksemplar) ? [...prev.eksemplar] : [];
      currentList[index] = {
        ...currentList[index],
        [field]: value,
        isAutoGenerated: field === 'kode_eksemplar' ? false : currentList[index]?.isAutoGenerated,
      };
      return {
        ...prev,
        eksemplar: currentList,
      };
    });
  };

  const handleRemoveEksemplarRow = (index) => {
    setBookForm((prev) => {
      const currentList = Array.isArray(prev.eksemplar) ? prev.eksemplar : [];
      if (currentList.length <= 1) {
        // Jika hanya 1 baris, kosongkan isinya karena kode eksemplar dan lokasi rak bersifat opsional
        return {
          ...prev,
          eksemplar: [
            {
              kode_eksemplar: '',
              lokasi_rak: '',
              status: 'TERSEDIA',
            },
          ],
        };
      }
      return {
        ...prev,
        eksemplar: currentList.filter((_, idx) => idx !== index),
      };
    });
  };

  // Generate Kode Eksemplar Otomatis Berdasarkan Input Jumlah Buku (Untuk Buku Baru yang Belum Memiliki Kode Eksemplar)
  // Memastikan setiap kode yang di-generate unik, tetap dalam format 2 digit (01-99),
  // dan menolak secara eksplisit bila ruang nomor urut habis tanpa membuang salinan yang diminta
  const handleGenerateEksemplarByCount = () => {
    const requestedCount = parseInt(generateBookCount, 10);
    if (!Number.isInteger(requestedCount) || requestedCount < 1) {
      const msg = 'Jumlah buku untuk generate kode eksemplar minimal 1.';
      setFormModalError(msg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Jumlah Generate Tidak Valid',
        message: msg,
      });
      return;
    }

    const rakTarget = (generateDefaultRak || '').trim();

    // Kumpulkan kode_eksemplar yang sudah diketahui pada daftar saat ini
    const existingDbCodes = new Set(
      knownBooks.flatMap((book) =>
        (Array.isArray(book.eksemplar) ? book.eksemplar : [])
          .map((e) => (e.kode_eksemplar || '').trim().toLowerCase())
          .filter(Boolean)
      )
    );

    const currentList = Array.isArray(bookForm.eksemplar) ? bookForm.eksemplar : [];
    // Pertahankan baris yang sudah memiliki id_eksemplar (dari DB) atau yang diketik manual (bukan kosong & bukan auto-generated)
    const preservedManualRows = currentList.filter(
      (row) =>
        row.id_eksemplar ||
        (row.kode_eksemplar && row.kode_eksemplar.trim() !== '' && !row.isAutoGenerated)
    );

    // Masukkan juga kode yang sedang ada di form ke daftar pengecekan agar tidak bentrok
    const usedCodes = new Set(existingDbCodes);
    for (const r of preservedManualRows) {
      if (r.kode_eksemplar) {
        usedCodes.add(r.kode_eksemplar.trim().toLowerCase());
      }
    }

    const maxExistingBookId = knownBooks.reduce(
      (max, b) => Math.max(max, Number(b.id_koleksi) || 0),
      0
    );
    const targetBookId =
      isEditModalOpen && selectedBook?.id_koleksi
        ? selectedBook.id_koleksi
        : Math.max(Number(nextBookId) || 0, maxExistingBookId + 1);
    const currentYear = String(new Date().getFullYear());
    const paddedBookId = String(targetBookId).padStart(6, '0');
    let seqCounter = preservedManualRows.length + 1;

    const generatedRows = [];
    for (let i = 1; i <= requestedCount; i++) {
      let candidateCode = '';
      // Pastikan kode kandidat tetap 2 digit (01-99) dan belum pernah ada di DB maupun form
      while (seqCounter <= MAX_EKSEMPLAR_SEQUENCE) {
        const seq = String(seqCounter).padStart(2, '0');
        const nextCode = `${seq}${currentYear}${paddedBookId}`;
        seqCounter++;
        if (!usedCodes.has(nextCode.toLowerCase())) {
          candidateCode = nextCode;
          break;
        }
      }

      if (!candidateCode) {
        const availableSlots = generatedRows.length;
        const msg =
          `Tidak dapat men-generate ${requestedCount} kode eksemplar karena batas nomor urut 2 digit (01–${MAX_EKSEMPLAR_SEQUENCE}) untuk buku ini sudah habis` +
          (availableSlots > 0
            ? ` (sisa slot yang tersedia hanya ${availableSlots}).`
            : ' (tidak ada slot nomor urut yang tersisa).');
        setFormModalError(msg);
        setFeedbackModal({
          isOpen: true,
          type: 'error',
          title: 'Batas Nomor Urut Eksemplar Tercapai',
          message: msg,
        });
        return;
      }

      usedCodes.add(candidateCode.toLowerCase());
      generatedRows.push({
        kode_eksemplar: candidateCode,
        lokasi_rak: rakTarget,
        status: 'TERSEDIA',
        isAutoGenerated: true,
      });
    }

    setFormModalError('');
    setBookForm((prev) => ({
      ...prev,
      eksemplar: [...preservedManualRows, ...generatedRows],
    }));
  };

  // =========================================================================
  // LOGIKA AUTOCOMPLETE SEARCH PENULIS (MULTI-PENULIS DIPISAHKAN KOMA) & PENERBIT
  // =========================================================================
  const rawAuthorSegments = (bookForm.pengarang || '').split(',');
  const endsWithComma = /,\s*$/.test(bookForm.pengarang || '');
  const currentAuthorSearchToken = endsWithComma
    ? ''
    : (rawAuthorSegments[rawAuthorSegments.length - 1] || '').trim();

  const parsedAuthorsList = rawAuthorSegments
    .map((s) => s.trim())
    .filter(Boolean);

  const filteredAuthorSuggestions = allKnownAuthors.filter((authorName) => {
    const lowerName = authorName.toLowerCase();
    const prevSelected = (endsWithComma ? parsedAuthorsList : parsedAuthorsList.slice(0, -1)).map(
      (a) => a.toLowerCase()
    );
    if (prevSelected.includes(lowerName)) return false;

    if (!currentAuthorSearchToken) return true;
    return lowerName.includes(currentAuthorSearchToken.toLowerCase());
  });

  const handleSelectAuthorSuggestion = (selectedAuthor) => {
    const segments = (bookForm.pengarang || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length === 0) {
      setBookForm((prev) => ({ ...prev, pengarang: `${selectedAuthor}, ` }));
    } else if (endsWithComma) {
      setBookForm((prev) => ({
        ...prev,
        pengarang: `${[...segments, selectedAuthor].join(', ')}, `,
      }));
    } else {
      const lastSeg = segments[segments.length - 1];
      const isLastSegExactKnown = allKnownAuthors.some(
        (a) =>
          a.toLowerCase() === lastSeg.toLowerCase() &&
          a.toLowerCase() !== selectedAuthor.toLowerCase()
      );
      if (isLastSegExactKnown) {
        setBookForm((prev) => ({
          ...prev,
          pengarang: `${[...segments, selectedAuthor].join(', ')}, `,
        }));
      } else {
        const updated = [...segments.slice(0, -1), selectedAuthor];
        setBookForm((prev) => ({
          ...prev,
          pengarang: `${updated.join(', ')}, `,
        }));
      }
    }
    setShowAuthorDropdown(false);
  };

  const handleRemoveAuthorTag = (authorToRemove) => {
    const remaining = parsedAuthorsList.filter(
      (a) => a.toLowerCase() !== authorToRemove.toLowerCase()
    );
    setBookForm((prev) => ({
      ...prev,
      pengarang: remaining.join(', '),
    }));
  };

  const publisherSearchToken = (bookForm.penerbit || '').trim();
  const filteredPublisherSuggestions = allKnownPublishers.filter((pub) => {
    if (!publisherSearchToken) return true;
    return pub.toLowerCase().includes(publisherSearchToken.toLowerCase());
  });

  const handleSelectPublisherSuggestion = (selectedPub) => {
    setBookForm((prev) => ({
      ...prev,
      penerbit: selectedPub,
    }));
    setShowPublisherDropdown(false);
  };

  // Handler Upload & Kompresi Sampul Buku menjadi WebP <= 100 KB
  const handleCoverFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsCompressing(true);
    try {
      const compressed = await compressImageToWebp(file, 100);
      setBookForm((prev) => ({
        ...prev,
        sampul: compressed.dataUrl,
      }));
      setCoverMeta({
        sizeKB: compressed.sizeKB,
      });
    } catch (err) {
      alert(err.message || 'Gagal mengompresi gambar sampul.');
    } finally {
      setIsCompressing(false);
    }
  };

  // Handler Hapus Sampul
  const handleRemoveCover = (isEdit = false) => {
    setBookForm((prev) => ({
      ...prev,
      sampul: '',
    }));
    setCoverMeta(null);
    if (isEdit && editFileInputRef.current) {
      editFileInputRef.current.value = '';
    }
    if (!isEdit && addFileInputRef.current) {
      addFileInputRef.current.value = '';
    }
  };

  const normalizeAuthorInput = (str) =>
    String(str || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');

  // Validasi 9 field wajib pada form Tambah & Edit Buku
  // (Kode Eksemplar, Edisi, Lokasi Rak, dan Sampul Buku bersifat opsional / boleh kosong)
  const validateBookFormRequired = (form, cleanedAuthors) => {
    const missing = [];
    if (!form.judul || !form.judul.trim()) missing.push('Judul buku');
    if (!cleanedAuthors) missing.push('Penulis / pengarang');
    if (!form.kategori || !form.kategori.trim()) missing.push('Kategori');
    if (!form.penerbit || !form.penerbit.trim()) missing.push('Penerbit');
    if (
      form.tahun_terbit === '' ||
      form.tahun_terbit === null ||
      form.tahun_terbit === undefined ||
      Number.isNaN(Number(form.tahun_terbit))
    ) {
      missing.push('Tahun Terbit');
    }
    if (!form.isbn || !form.isbn.trim()) missing.push('ISBN');
    if (!form.nomor_panggil || !form.nomor_panggil.trim()) missing.push('Nomor Panggil');
    if (!form.bahasa || !form.bahasa.trim()) missing.push('Bahasa');
    if (!form.deskripsi || !form.deskripsi.trim()) missing.push('Deskripsi / Sinopsis Buku');
    return missing;
  };

  // Helper pengecekan duplikat ISBN dan Kode Eksemplar terhadap buku yang sudah ada di Database (maupun di dalam form)
  const getFormDuplicateConflicts = (excludeKoleksiId = null) => {
    const conflicts = [];
    const cleanIsbn = (bookForm.isbn || '').trim();

    if (cleanIsbn) {
      const matchedIsbnBook = knownBooks.find(
        (b) =>
          b.id_koleksi !== excludeKoleksiId &&
          b.isbn &&
          String(b.isbn).trim().toLowerCase() === cleanIsbn.toLowerCase()
      );
      if (matchedIsbnBook) {
        conflicts.push(
          `ISBN "${cleanIsbn}" sudah terdaftar pada buku "${matchedIsbnBook.judul}" (${matchedIsbnBook.kode_koleksi}).`
        );
      }
    }

    const eksRows = Array.isArray(bookForm.eksemplar) ? bookForm.eksemplar : [];
    const seenInForm = new Set();

    for (let i = 0; i < eksRows.length; i++) {
      const code = String(eksRows[i]?.kode_eksemplar || '').trim();
      if (!code) continue;

      const lowerCode = code.toLowerCase();
      if (seenInForm.has(lowerCode)) {
        const dupMsg = `Kode Eksemplar "${code}" dimasukkan lebih dari satu kali di dalam tabel eksemplar form ini.`;
        if (!conflicts.includes(dupMsg)) conflicts.push(dupMsg);
      } else {
        seenInForm.add(lowerCode);
      }

      const matchedEksBook = knownBooks.find(
        (b) =>
          b.id_koleksi !== excludeKoleksiId &&
          Array.isArray(b.eksemplar) &&
          b.eksemplar.some(
            (e) =>
              e.kode_eksemplar &&
              String(e.kode_eksemplar).trim().toLowerCase() === lowerCode
          )
      );
      if (matchedEksBook) {
        const dbMsg = `Kode Eksemplar "${code}" sudah digunakan pada buku "${matchedEksBook.judul}" (${matchedEksBook.kode_koleksi}) di database.`;
        if (!conflicts.includes(dbMsg)) conflicts.push(dbMsg);
      }
    }

    return conflicts;
  };

  // Handler Modal Tambah
  const handleOpenAddModal = () => {
    setBookForm({
      ...initialFormState,
      kategori: allCategoryNames[0] || 'Ilmu Komputer & Sistem Informasi',
      eksemplar: [
        {
          kode_eksemplar: '',
          lokasi_rak: '',
          status: 'TERSEDIA',
        },
      ],
    });
    setGenerateBookCount(1);
    setGenerateDefaultRak('');
    setCoverMeta(null);
    setFormModalError('');
    setShowAuthorDropdown(false);
    setShowPublisherDropdown(false);
    if (addFileInputRef.current) addFileInputRef.current.value = '';
    setIsAddModalOpen(true);
  };

  const handleSubmitAdd = async (e) => {
    e.preventDefault();
    setFormModalError('');
    const cleanedAuthors = normalizeAuthorInput(bookForm.pengarang);
    const missing = validateBookFormRequired(bookForm, cleanedAuthors);
    if (missing.length > 0) {
      const msg = `Field berikut wajib diisi: ${missing.join(', ')}.`;
      setFormModalError(msg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Menambahkan Buku',
        message: msg,
      });
      return;
    }

    const dupConflicts = getFormDuplicateConflicts(null);
    if (dupConflicts.length > 0) {
      const msg = dupConflicts.join(' ');
      setFormModalError(msg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Menambahkan Buku (Data Duplikat)',
        message: msg,
      });
      return;
    }

    // Kode Eksemplar & Lokasi Rak boleh kosong
    const validEksemplar = (bookForm.eksemplar || [])
      .map((item) => ({
        kode_eksemplar: String(item.kode_eksemplar || '').trim(),
        lokasi_rak: String(item.lokasi_rak || '').trim(),
        status: item.status || 'TERSEDIA',
      }))
      .filter((item) => item.kode_eksemplar !== '');

    setIsSubmitting(true);
    try {
      const savedTitle = bookForm.judul.trim();
      await onAddCollection({
        ...bookForm,
        pengarang: cleanedAuthors,
        penerbit: bookForm.penerbit.trim(),
        tahun_terbit: Number(bookForm.tahun_terbit),
        eksemplar: validEksemplar,
      });
      setCurrentPage(1);
      if (serverPagination) handleRefreshCatalog();
      setIsAddModalOpen(false);
      setCoverMeta(null);
      setFeedbackModal({
        isOpen: true,
        type: 'success',
        title: 'Berhasil Menambahkan Buku',
        message: `Koleksi buku "${savedTitle}" berhasil ditambahkan ke dalam database.`,
      });
    } catch (err) {
      const errMsg = err.message || 'Gagal menambahkan koleksi ke database.';
      setFormModalError(errMsg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Menambahkan Buku',
        message: errMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler Modal Edit
  const handleOpenEditModal = (book) => {
    setSelectedBook(book);
    const existingEks =
      Array.isArray(book.eksemplar) && book.eksemplar.length > 0
        ? book.eksemplar.map((e) => ({
            id_eksemplar: e.id_eksemplar,
            kode_eksemplar: e.kode_eksemplar || '',
            lokasi_rak: e.lokasi_rak || '',
            status: e.status || 'TERSEDIA',
          }))
        : [
            {
              kode_eksemplar: '',
              lokasi_rak: '',
              status: 'TERSEDIA',
            },
          ];

    setBookForm({
      judul: book.judul || '',
      pengarang: book.pengarang || '',
      kategori: book.kategori || allCategoryNames[0] || 'Ilmu Komputer & Sistem Informasi',
      penerbit: book.penerbit || '',
      tahun_terbit: book.tahun_terbit || new Date().getFullYear(),
      isbn: book.isbn || '',
      nomor_panggil: book.nomor_panggil || '',
      edisi: book.edisi || '',
      bahasa: book.bahasa || 'Indonesia',
      deskripsi: book.deskripsi || '',
      sampul: book.sampul || '',
      eksemplar: existingEks,
    });
    setGenerateBookCount(1);
    setGenerateDefaultRak(existingEks[0]?.lokasi_rak || '');
    setCoverMeta(null);
    setFormModalError('');
    setShowAuthorDropdown(false);
    setShowPublisherDropdown(false);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
    setIsEditModalOpen(true);
  };

  const handleSubmitEdit = async (e) => {
    e.preventDefault();
    if (!selectedBook) return;
    setFormModalError('');
    const cleanedAuthors = normalizeAuthorInput(bookForm.pengarang);
    const missing = validateBookFormRequired(bookForm, cleanedAuthors);
    if (missing.length > 0) {
      const msg = `Field berikut wajib diisi: ${missing.join(', ')}.`;
      setFormModalError(msg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Memperbarui Buku',
        message: msg,
      });
      return;
    }

    const dupConflicts = getFormDuplicateConflicts(selectedBook.id_koleksi);
    if (dupConflicts.length > 0) {
      const msg = dupConflicts.join(' ');
      setFormModalError(msg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Memperbarui Buku (Data Duplikat)',
        message: msg,
      });
      return;
    }

    // Kode Eksemplar & Lokasi Rak boleh kosong
    const validEksemplar = (bookForm.eksemplar || [])
      .map((item) => ({
        id_eksemplar: item.id_eksemplar || null,
        kode_eksemplar: String(item.kode_eksemplar || '').trim(),
        lokasi_rak: String(item.lokasi_rak || '').trim(),
        status: item.status || 'TERSEDIA',
      }))
      .filter((item) => item.kode_eksemplar !== '');

    setIsSubmitting(true);
    try {
      const updatedTitle = bookForm.judul.trim();
      await onUpdateCollection({
        ...selectedBook,
        ...bookForm,
        pengarang: cleanedAuthors,
        penerbit: bookForm.penerbit.trim(),
        tahun_terbit: Number(bookForm.tahun_terbit),
        eksemplar: validEksemplar,
      });
      if (serverPagination) handleRefreshCatalog();
      setIsEditModalOpen(false);
      setCoverMeta(null);
      setFeedbackModal({
        isOpen: true,
        type: 'success',
        title: 'Berhasil Memperbarui Buku',
        message: `Perubahan data koleksi buku "${updatedTitle}" berhasil disimpan ke database.`,
      });
    } catch (err) {
      const errMsg = err.message || 'Gagal memperbarui koleksi di database.';
      setFormModalError(errMsg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Memperbarui Buku',
        message: errMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler Modal Import Excel
  const handleOpenImportModal = () => {
    setImportFileName('');
    setImportPreviewRows([]);
    setImportConflicts([]);
    setImportError('');
    if (excelFileInputRef.current) excelFileInputRef.current.value = '';
    setIsImportModalOpen(true);
  };

  const handleExcelFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFileName(file.name);
    setImportError('');
    setImportConflicts([]);
    setIsParsingExcel(true);
    try {
      const { items, conflicts } = await parseExcelFile(file, knownBooks);
      setImportPreviewRows(items);
      setImportConflicts(conflicts || []);
    } catch (err) {
      setImportPreviewRows([]);
      setImportConflicts([]);
      setImportError(err.message || 'Gagal membaca file Excel.');
    } finally {
      setIsParsingExcel(false);
    }
  };

  const handleConfirmImportExcel = async () => {
    if (importPreviewRows.length === 0) {
      const msg = 'Pilih file Excel yang memiliki data buku terlebih dahulu.';
      setImportError(msg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Import Buku dari Excel',
        message: msg,
      });
      return;
    }

    if (importConflicts.length > 0) {
      const msg =
        'Terdapat duplikat ISBN atau Kode Eksemplar pada file Excel. Mohon perbaiki terlebih dahulu sebelum mengimport.';
      setImportError(msg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Import Buku (Data Duplikat)',
        message: `${msg} (${importConflicts[0]})`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const countBooks = importPreviewRows.length;
      await onImportCollections(importPreviewRows);
      setCurrentPage(1);
      if (serverPagination) handleRefreshCatalog();
      setIsImportModalOpen(false);
      setImportPreviewRows([]);
      setImportConflicts([]);
      setImportFileName('');
      setFeedbackModal({
        isOpen: true,
        type: 'success',
        title: 'Berhasil Import Buku dari Excel',
        message: `${countBooks} judul koleksi buku dari file Excel berhasil diimport dan disimpan ke database.`,
      });
    } catch (err) {
      const errMsg = err.message || 'Gagal mengimport data buku ke database.';
      setImportError(errMsg);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Import Buku dari Excel',
        message: errMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler Modal Detail
  const handleOpenDetailModal = (book) => {
    setSelectedBook(book);
    setIsDetailModalOpen(true);
  };

  // Handler Nonaktifkan / Aktifkan Koleksi
  const handleToggleStatus = async (book) => {
    if (!book || togglingStatusId === book.id_koleksi) return;
    const nextStatus = book.status_aktif === false;
    setTogglingStatusId(book.id_koleksi);
    try {
      if (onToggleCollectionStatus) {
        await onToggleCollectionStatus(book, nextStatus);
      } else if (onUpdateCollection) {
        await onUpdateCollection({ ...book, status_aktif: nextStatus });
      }
      if (selectedBook && selectedBook.id_koleksi === book.id_koleksi) {
        setSelectedBook((prev) => (prev ? { ...prev, status_aktif: nextStatus } : prev));
      }
      if (serverPagination) handleRefreshCatalog();
    } catch (err) {
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: nextStatus ? 'Gagal Mengaktifkan Koleksi' : 'Gagal Menonaktifkan Koleksi',
        message:
          err.message ||
          `Gagal ${nextStatus ? 'mengaktifkan' : 'menonaktifkan'} koleksi "${book.judul}".`,
      });
    } finally {
      setTogglingStatusId(null);
    }
  };

  // Handler Modal Hapus
  const handleOpenDeleteModal = (book) => {
    setSelectedBook(book);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!selectedBook) return;
    setIsSubmitting(true);
    const deletedTitle = selectedBook.judul;
    try {
      await onDeleteCollection(selectedBook.id_koleksi);
      if (serverPagination) handleRefreshCatalog();
      setIsDeleteModalOpen(false);
      if (isDetailModalOpen) setIsDetailModalOpen(false);
      setFeedbackModal({
        isOpen: true,
        type: 'success',
        title: 'Berhasil Menghapus Buku',
        message: `Koleksi buku "${deletedTitle}" beserta data eksemplar dan sampulnya telah berhasil dihapus dari database.`,
      });
    } catch (err) {
      const errMsg = err.message || 'Gagal menghapus koleksi dari database.';
      setIsDeleteModalOpen(false);
      setFeedbackModal({
        isOpen: true,
        type: 'error',
        title: 'Gagal Menghapus Buku',
        message: errMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Hitung ringkasan statistik koleksi dari database
  const totalJudul = stats.totalJudul;
  const totalEksemplar = stats.totalEksemplar;
  const totalTersedia = stats.totalTersedia;

  // Deteksi konflik duplikat secara real-time saat modal Tambah atau Edit dibuka
  const activeExcludeId = isEditModalOpen && selectedBook ? selectedBook.id_koleksi : null;
  const activeFormConflicts =
    isAddModalOpen || isEditModalOpen ? getFormDuplicateConflicts(activeExcludeId) : [];

  const activeIsbnConflict = activeFormConflicts.find((msg) => msg.startsWith('ISBN '));
  const activeEksConflicts = activeFormConflicts.filter((msg) =>
    msg.startsWith('Kode Eksemplar ')
  );

  // Helper menampilkan pesan konflik / error di dalam popup Tambah Buku & Edit Buku
  const renderFormConflictBanner = () => {
    const messagesToShow = [...activeFormConflicts];
    if (formModalError && !messagesToShow.includes(formModalError)) {
      const joinedConflicts = activeFormConflicts.join(' ');
      if (formModalError !== joinedConflicts) {
        messagesToShow.push(formModalError);
      }
    }

    if (messagesToShow.length === 0) return null;

    return (
      <div className="modal-conflict-alert" role="alert">
        <div className="modal-conflict-header">
          <span>⚠️ Peringatan Data Duplikat / Validasi Buku:</span>
        </div>
        <ul className="modal-conflict-list">
          {messagesToShow.map((msg, idx) => (
            <li key={idx}>{msg}</li>
          ))}
        </ul>
      </div>
    );
  };

  // Komponen Reusable Field Input Penulis & Penerbit dengan Search Dropdown
  const renderAuthorAndPublisherFields = () => (
    <>
      <div className="form-row-2">
        <div className="form-group autocomplete-field-wrapper">
          <label className="form-label">
            Penulis / pengarang * <span className="label-hint">(Pisahkan dengan koma jika &gt; 1)</span>
          </label>
          <div className="autocomplete-input-container">
            <input
              type="text"
              className="form-control"
              placeholder="Cari atau ketik penulis (misal: Robert C. Martin, Kent Beck)"
              value={bookForm.pengarang}
              onFocus={() => {
                setShowAuthorDropdown(true);
                setShowPublisherDropdown(false);
              }}
              onBlur={() => {
                setTimeout(() => setShowAuthorDropdown(false), 180);
              }}
              onChange={(e) => {
                setBookForm({ ...bookForm, pengarang: e.target.value });
                setShowAuthorDropdown(true);
              }}
              required
            />

            {showAuthorDropdown && (
              <div className="autocomplete-dropdown">
                <div className="autocomplete-dropdown-header">
                  <span>Pilih penulis yang terdaftar atau ketik nama baru.</span>
                </div>

                {currentAuthorSearchToken &&
                  !allKnownAuthors.some(
                    (a) => a.toLowerCase() === currentAuthorSearchToken.toLowerCase()
                  ) && (
                    <button
                      type="button"
                      className="autocomplete-item autocomplete-item-new"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectAuthorSuggestion(currentAuthorSearchToken);
                      }}
                    >
                      <span>+ Tambahkan penulis baru: <strong>&quot;{currentAuthorSearchToken}&quot;</strong></span>
                    </button>
                  )}

                {filteredAuthorSuggestions.length === 0 ? (
                  <div className="autocomplete-empty">
                    Penulis belum terdaftar — akan otomatis ditambahkan saat disimpan.
                  </div>
                ) : (
                  filteredAuthorSuggestions.slice(0, 8).map((authorName) => (
                    <button
                      key={authorName}
                      type="button"
                      className="autocomplete-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectAuthorSuggestion(authorName);
                      }}
                    >
                      <span>{authorName}</span>
                      <span className="autocomplete-badge">Pilih</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {parsedAuthorsList.length > 0 && (
            <div className="author-tags-preview">
              {parsedAuthorsList.map((author, idx) => {
                const isExisting = allKnownAuthors.some(
                  (a) => a.toLowerCase() === author.toLowerCase()
                );
                return (
                  <span
                    key={`${author}-${idx}`}
                    className={`author-tag-chip ${isExisting ? 'existing' : 'new-author'}`}
                  >
                    <span>
                      {idx + 1}. {author} {!isExisting && <em>(Baru)</em>}
                    </span>
                    <button
                      type="button"
                      className="author-tag-remove"
                      onClick={() => handleRemoveAuthorTag(author)}
                      title="Hapus penulis ini"
                    >
                      &times;
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="form-group">
          <label className="form-label">Kategori *</label>
          <select
            className="form-control"
            value={bookForm.kategori}
            onChange={(e) => setBookForm({ ...bookForm, kategori: e.target.value })}
            required
          >
            {categories.filter((c) => c !== 'Semua').map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="form-row-2">
        <div className="form-group autocomplete-field-wrapper">
          <label className="form-label">Penerbit *</label>
          <div className="autocomplete-input-container">
            <input
              type="text"
              className="form-control"
              placeholder="Cari atau ketik nama penerbit..."
              value={bookForm.penerbit}
              onFocus={() => {
                setShowPublisherDropdown(true);
                setShowAuthorDropdown(false);
              }}
              onBlur={() => {
                setTimeout(() => setShowPublisherDropdown(false), 180);
              }}
              onChange={(e) => {
                setBookForm({ ...bookForm, penerbit: e.target.value });
                setShowPublisherDropdown(true);
              }}
              required
            />

            {showPublisherDropdown && (
              <div className="autocomplete-dropdown">
                <div className="autocomplete-dropdown-header">
                  <span>Pilih penerbit yang ada atau ketik penerbit baru:</span>
                </div>

                {publisherSearchToken &&
                  !allKnownPublishers.some(
                    (p) => p.toLowerCase() === publisherSearchToken.toLowerCase()
                  ) && (
                    <button
                      type="button"
                      className="autocomplete-item autocomplete-item-new"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectPublisherSuggestion(publisherSearchToken);
                      }}
                    >
                      <span>+ Tambahkan penerbit baru: <strong>&quot;{publisherSearchToken}&quot;</strong></span>
                    </button>
                  )}

                {filteredPublisherSuggestions.length === 0 ? (
                  <div className="autocomplete-empty">
                    Penerbit belum ada di daftar — akan otomatis ditambahkan saat disimpan.
                  </div>
                ) : (
                  filteredPublisherSuggestions.slice(0, 8).map((pub) => (
                    <button
                      key={pub}
                      type="button"
                      className="autocomplete-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectPublisherSuggestion(pub);
                      }}
                    >
                      <span>{pub}</span>
                      <span className="autocomplete-badge">Pilih</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Tahun Terbit *</label>
          <input
            type="number"
            min="1900"
            max={new Date().getFullYear() + 1}
            className="form-control"
            value={bookForm.tahun_terbit}
            onChange={(e) => setBookForm({ ...bookForm, tahun_terbit: e.target.value })}
            required
          />
        </div>
      </div>
    </>
  );

  // Komponen Reusable Tabel Input Kode Eksemplar Buku (Opsional)
  const renderEksemplarTableSection = () => {
    const eksList = Array.isArray(bookForm.eksemplar) ? bookForm.eksemplar : [];
    const filledCount = eksList.filter((e) => (e.kode_eksemplar || '').trim() !== '').length;
    const readyCount = eksList.filter(
      (e) => (e.kode_eksemplar || '').trim() !== '' && e.status === 'TERSEDIA'
    ).length;

    return (
      <div className="eksemplar-section-box">
        <div className="eksemplar-section-header">
          <div>
            <label className="form-label" style={{ marginBottom: '2px' }}>
              Daftar Kode Eksemplar Buku <span className="label-hint">(Opsional — Boleh Dikosongkan)</span>
            </label>
            <p className="form-help-text">
              Jumlah stok eksemplar dihitung otomatis berdasarkan berapa banyak kode eksemplar yang dimasukkan di bawah ini:
            </p>
          </div>
          <div className="eksemplar-header-actions">
            <span className="eksemplar-count-badge">
              Total: <strong>{filledCount}</strong> Eksemplar ({readyCount} Tersedia)
            </span>
            <button
              type="button"
              className="btn-add-eks-row"
              onClick={handleAddEksemplarRow}
            >
              + Tambah Baris Manual
            </button>
          </div>
        </div>

        <div className="eksemplar-generator-bar">
          <div className="generator-bar-info">
            <strong>Buat kode eksemplar</strong>
            <span>Untuk eksemplar baru yang belum memiliki kode.</span>
          </div>
          <div className="generator-bar-controls">
            <label className="generator-input-group">
              <span>Jumlah buku</span>
              <input
                type="number"
                min="1"
                max={MAX_EKSEMPLAR_SEQUENCE}
                className="form-control generator-count-input"
                value={generateBookCount}
                onChange={(e) => setGenerateBookCount(e.target.value)}
              />
            </label>
            <div className="generator-input-group">
              <span>Lokasi rak (opsional)</span>
              <RakAutocompleteInput
                ariaLabel="Lokasi rak generator kode eksemplar (opsional)"
                inputClassName="generator-rak-input"
                placeholder="RAK-CS-01"
                value={generateDefaultRak}
                onChange={setGenerateDefaultRak}
                knownRaks={allKnownRaks}
                onRegisterNewRak={handleRegisterNewRak}
                enableServerSearch={serverPagination}
              />
            </div>
            <button
              type="button"
              className="btn-generate-eks"
              onClick={handleGenerateEksemplarByCount}
            >
              Buat {Math.max(1, parseInt(generateBookCount, 10) || 1)} kode
            </button>
          </div>
        </div>

        <div className="eksemplar-table-wrapper">
          <DataTable stack className="eksemplar-input-table eksemplar-edit-table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col" style={{ width: '48px' }}>No</th>
                <th role="columnheader" scope="col">Kode eksemplar (opsional)</th>
                <th role="columnheader" scope="col" style={{ width: '180px' }}>Lokasi rak (opsional)</th>
                <th role="columnheader" scope="col" style={{ width: '150px' }}>Status</th>
                <th role="columnheader" scope="col" style={{ width: '80px', textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {eksList.map((eks, idx) => (
                <tr role="row" key={eks.id_eksemplar ? `id-${eks.id_eksemplar}` : `row-${idx}`}>
                  <td role="cell" data-label="No" className="font-semibold">{idx + 1}</td>
                  <td role="cell" data-label="Kode eksemplar (opsional)">
                    <input
                      type="text"
                      className="form-control"
                      aria-label={`Kode eksemplar ${idx + 1} (opsional)`}
                      placeholder={`Contoh: ${String(idx + 1).padStart(2, '0')}${new Date().getFullYear()}${String(
                        isEditModalOpen && selectedBook?.id_koleksi
                          ? selectedBook.id_koleksi
                          : Math.max(
                              Number(nextBookId) || 0,
                              knownBooks.reduce(
                                (max, b) => Math.max(max, Number(b.id_koleksi) || 0),
                                0
                              ) + 1
                            )
                      ).padStart(6, '0')}`}
                      value={eks.kode_eksemplar}
                      onChange={(e) =>
                        handleUpdateEksemplarRow(idx, 'kode_eksemplar', e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddEksemplarRow();
                        }
                      }}
                    />
                  </td>
                  <td role="cell" data-label="Lokasi rak (opsional)">
                    <RakAutocompleteInput
                      ariaLabel={`Lokasi rak eksemplar ${idx + 1} (opsional)`}
                      placeholder="Contoh: RAK-CS-01"
                      value={eks.lokasi_rak}
                      onChange={(val) =>
                        handleUpdateEksemplarRow(idx, 'lokasi_rak', val)
                      }
                      knownRaks={allKnownRaks}
                      onRegisterNewRak={handleRegisterNewRak}
                      enableServerSearch={serverPagination}
                    />
                  </td>
                  <td role="cell" data-label="Status">
                    <select
                      className="form-control"
                      aria-label={`Status eksemplar ${idx + 1}`}
                      value={eks.status || 'TERSEDIA'}
                      onChange={(e) =>
                        handleUpdateEksemplarRow(idx, 'status', e.target.value)
                      }
                    >
                      {EKSEMPLAR_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td role="cell" className="text-right">
                    <button
                      type="button"
                      className="btn-remove-eks-row"
                      onClick={() => handleRemoveEksemplarRow(idx)}
                      title={eksList.length <= 1 ? 'Kosongkan baris eksemplar' : 'Hapus baris eksemplar ini'}
                    >
                      {eksList.length <= 1 ? 'Reset' : 'Hapus'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>

        {activeEksConflicts.length > 0 && (
          <div className="modal-conflict-alert" style={{ marginTop: '10px' }} role="alert">
            <div className="modal-conflict-header">
              <span>⚠️ Konflik Kode Eksemplar Terdeteksi:</span>
            </div>
            <ul className="modal-conflict-list">
              {activeEksConflicts.map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="pustakawan-koleksi-section">
      {/* Header Halaman */}
      <PageHeader className="page-header-row">
        <div>
          <h2 className="page-title">Kelola koleksi</h2>
          <p className="page-subtitle">Kelola katalog, eksemplar, dan stok.</p>
        </div>
        <div className="header-actions-group ui-inventory-toolbar">
          <Button type="button" variant="primary" onClick={handleOpenAddModal}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Tambah koleksi
          </Button>
          {canRefresh && (
            <Button
              type="button"
              className="ui-icon-button"
              onClick={handleRefreshCatalog}
              disabled={isLoading}
              aria-label={isLoading ? 'Memuat koleksi' : 'Muat ulang'}
              title="Muat ulang"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M20 5v5h-5M20 10a8 8 0 1 0 0 4" />
              </svg>
            </Button>
          )}
          <Button type="button" onClick={handleOpenImportModal}>Impor Excel</Button>
        </div>
      </PageHeader>

      {/* Kartu Ringkasan Statistik */}
      <StatGrid className="collection-stats-grid">
        <StatCard className="stat-card-mini">
          <span className="stat-label">Total judul</span>
          <strong className="stat-value">{totalJudul}</strong>
        </StatCard>
        <StatCard className="stat-card-mini">
          <span className="stat-label">Total eksemplar</span>
          <strong className="stat-value">{totalEksemplar}</strong>
        </StatCard>
        <StatCard className="stat-card-mini">
          <span className="stat-label">Eksemplar tersedia</span>
          <strong className="stat-value">{totalTersedia}</strong>
        </StatCard>
        <StatCard className="stat-card-mini">
          <span className="stat-label">Buku dipinjam</span>
          <strong className="stat-value">{totalEksemplar - totalTersedia}</strong>
        </StatCard>
      </StatGrid>

      {/* Bar Pencarian Multi-Kriteria & Filter */}
      <div className="search-filter-bar">
        <div className="search-criteria-wrapper">
          <label htmlFor="search-criteria-select" className="search-criteria-label">
            Cari berdasarkan
          </label>
          <select
            id="search-criteria-select"
            className="search-criteria-select"
            value={searchBy}
            onChange={(e) => {
              setSearchBy(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Semua kriteria</option>
            <option value="judul">Judul buku</option>
            <option value="penulis">Penulis / pengarang</option>
            <option value="isbn">ISBN</option>
            <option value="penerbit">Penerbit</option>
            <option value="kategori">Kategori</option>
          </select>
        </div>

        <SearchGroup inputId="cari-koleksi-operasi" label="Kata kunci">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            id="cari-koleksi-operasi"
            type="text"
            className="search-input"
            placeholder={
              searchBy === 'judul'
                ? 'Ketik judul buku...'
                : searchBy === 'penulis'
                ? 'Ketik nama penulis / pengarang...'
                : searchBy === 'isbn'
                ? 'Ketik nomor ISBN...'
                : searchBy === 'penerbit'
                ? 'Ketik nama penerbit...'
                : searchBy === 'kategori'
                ? 'Ketik kategori koleksi...'
                : 'Cari judul, penulis, ISBN, penerbit, atau kategori...'
            }
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
          />
          {searchQuery && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={() => {
                setSearchQuery('');
                setCurrentPage(1);
              }}
              title="Bersihkan pencarian"
            >
              &times;
            </button>
          )}
        </SearchGroup>

        <button
          type="button"
          className={`btn-filter-trigger ${
            selectedCategory !== 'Semua' ? 'has-active-filter' : ''
          }`}
          onClick={() => setIsFilterModalOpen(true)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
          </svg>
          <span>Kategori: {selectedCategory}</span>
        </button>
      </div>

      {/* Info Status Filter Aktif */}
      {(searchQuery ||
        selectedCategory !== 'Semua' ||
        coverFilter !== 'semua' ||
        statusFilter !== 'semua' ||
        eksemplarStatusFilter !== 'semua' ||
        searchBy !== 'all') && (
        <div className="search-status-bar">
          <span>
            Menampilkan <strong>{totalFiltered}</strong> dari {totalJudul} koleksi
            {searchQuery && (
              <> untuk pencarian &quot;<em>{searchQuery}</em>&quot; (berdasarkan {
                searchBy === 'all'
                  ? 'semua kriteria'
                  : searchBy === 'judul'
                  ? 'judul'
                  : searchBy === 'penulis'
                  ? 'penulis'
                  : searchBy === 'isbn'
                  ? 'ISBN'
                  : searchBy === 'penerbit'
                  ? 'penerbit'
                  : 'kategori'
              })</>
            )}
            {selectedCategory !== 'Semua' && (
              <> pada kategori &quot;<strong>{selectedCategory}</strong>&quot;</>
            )}
            {statusFilter === 'aktif' && <> (status koleksi aktif)</>}
            {statusFilter === 'nonaktif' && <> (status koleksi nonaktif)</>}
            {eksemplarStatusFilter !== 'semua' && (
              <> (eksemplar: {formatEksemplarStatusLabel(eksemplarStatusFilter).toLowerCase()})</>
            )}
            {coverFilter === 'belum' && <> (belum ada sampul)</>}
            {coverFilter === 'sudah' && <> (sudah memiliki sampul)</>}
          </span>
          <button
            type="button"
            className="btn-reset-filters"
            onClick={resetAllFilters}
          >
            Reset Semua Filter
          </button>
        </div>
      )}

      {/* Pesan Error Koneksi Database jika ada */}
      {activeError && (
        <div className="search-status-bar search-status-bar--error">
          <span>⚠️ {activeError}</span>
          {canRefresh && (
            <button type="button" className="btn-reset-filters" onClick={handleRefreshCatalog}>
              Coba Lagi
            </button>
          )}
        </div>
      )}

      <div className="inventory-subbar">
        {!isLoading && totalFiltered > 0 ? (
          <p className="adm-meta">
            {totalFiltered} judul · {stats.filteredEksemplar.toLocaleString('id-ID')} eksemplar
          </p>
        ) : (
          <span aria-hidden="true" />
        )}

        <div className="inventory-subbar-filters">
          <div className="inventory-cover-filter">
            <label htmlFor="status-filter-select" className="inventory-cover-label">
              Status
            </label>
            <select
              id="status-filter-select"
              className={`search-criteria-select inventory-filter-select ${
                statusFilter !== 'semua' ? 'has-active-filter' : ''
              }`}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="semua">Semua</option>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </div>

          <div className="inventory-cover-filter">
            <label htmlFor="eksemplar-status-filter-select" className="inventory-cover-label">
              Eksemplar
            </label>
            <select
              id="eksemplar-status-filter-select"
              className={`search-criteria-select inventory-filter-select ${
                eksemplarStatusFilter !== 'semua' ? 'has-active-filter' : ''
              }`}
              value={eksemplarStatusFilter}
              onChange={(e) => {
                setEksemplarStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="semua">Semua</option>
              {EKSEMPLAR_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="inventory-cover-filter">
            <label htmlFor="cover-filter-select" className="inventory-cover-label">
              Sampul
            </label>
            <select
              id="cover-filter-select"
              className={`search-criteria-select inventory-cover-select ${
                coverFilter !== 'semua' ? 'has-active-filter' : ''
              }`}
              value={coverFilter}
              onChange={(e) => {
                setCoverFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="semua">Semua</option>
              <option value="belum">Belum ada sampul</option>
              <option value="sudah">Sudah memiliki sampul</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabel Manajemen Koleksi Buku (Maksimal 10 Buku per Halaman, Buku Terbaru di Paling Atas) */}
      <div className="table-responsive-wrapper">
        <DataTable stack role="table" className="custom-table operation-table ui-inventory-table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Kode &amp; judul koleksi</th>
              <th scope="col" role="columnheader">Penulis &amp; penerbit</th>
              <th scope="col" role="columnheader">Kategori</th>
              <th scope="col" role="columnheader">Lokasi rak</th>
              <th scope="col" role="columnheader">Ketersediaan stok</th>
              <th scope="col" role="columnheader" className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {isLoading ? (
              <tr role="row">
                <td role="cell" colSpan="6" className="text-center py-6">
                  <div className="empty-table-state">
                    <p>Memuat data koleksi…</p>
                  </div>
                </td>
              </tr>
            ) : totalFiltered === 0 ? (
              <tr role="row">
                <td role="cell" colSpan="6" className="text-center py-6">
                  <div className="empty-table-state">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                    </svg>
                    <p>Tidak ada koleksi buku yang cocok dengan kriteria pencarian.</p>
                    <button
                      type="button"
                      className="btn-outline-sm"
                      onClick={resetAllFilters}
                    >
                      Reset pencarian
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedCollections.map((item) => {
                const isCollectionActive = item.status_aktif !== false;
                const bacaDiTempatCount = Array.isArray(item.eksemplar)
                  ? item.eksemplar.filter(
                      (eks) => String(eks?.status || '').trim().toUpperCase() === 'BACA_DITEMPAT'
                    ).length
                  : 0;
                return (
                <tr role="row" key={item.id_koleksi} className={isCollectionActive ? undefined : 'is-inactive'}>
                  {/* Kolom Kode & Judul Koleksi (ISBN di atas, No Panggil di bawah) */}
                  <td role="cell" data-label="Kode & judul koleksi">
                    <div className="table-title-cell">
                      <div className="ui-inventory-title">
                        <strong
                          className="table-main-text hover-link"
                          title={item.judul}
                          tabIndex={0}
                          onClick={() => handleOpenDetailModal(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenDetailModal(item);
                            }
                          }}
                        >
                          {item.judul}
                        </strong>
                        <span className="code-pill">{item.kode_koleksi}</span>
                      </div>
                      <div className="table-sub-stack ui-inventory-meta">
                        <div className="table-sub-text">ISBN: {item.isbn || '-'}</div>
                        <div className="table-sub-text">No. panggil: {item.nomor_panggil || '-'}</div>
                        {!isCollectionActive && (
                          <span className="collection-inactive-pill">Nonaktif</span>
                        )}
                        {!String(item.sampul || '').trim() && (
                          <span className="cover-missing-pill">Belum ada sampul</span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Kolom Penulis & Penerbit (Nama Penulis di atas, Nama Penerbit di bawah) */}
                  <td role="cell" data-label="Penulis & penerbit">
                    <div className="table-author-cell">
                      <div className="table-author-name" title={item.pengarang}>{item.pengarang}</div>
                      <div className="table-sub-text" title={`${item.penerbit || 'Penerbit belum diatur'}${item.tahun_terbit ? ` (${item.tahun_terbit})` : ''}`}>
                        {item.penerbit ? item.penerbit : 'Penerbit belum diatur'}
                        {item.tahun_terbit ? ` (${item.tahun_terbit})` : ''}
                      </div>
                    </div>
                  </td>

                  <td role="cell" data-label="Kategori">
                    {item.kategori}
                  </td>

                  <td role="cell" data-label="Lokasi rak">
                    <span className="rak-badge">{item.lokasi_rak || '-'}</span>
                  </td>

                  <td role="cell" data-label="Ketersediaan stok">
                    <div className="stock-pill-stack">
                      <span
                        className={`stock-pill ${
                          item.stok_tersedia > 0 ? 'in-stock' : 'out-stock'
                        }`}
                      >
                        {item.stok_tersedia > 0 ? 'Tersedia' : 'Habis'} · {item.stok_tersedia}/{item.total_stok}
                      </span>
                      {bacaDiTempatCount > 0 && (
                        <span className="stock-pill read-only-stock">
                          Baca di tempat · {bacaDiTempatCount}
                        </span>
                      )}
                    </div>
                  </td>

                  <td role="cell" data-label="Aksi" className="text-right">
                    <div className="action-buttons-inline">
                      <Button
                        type="button"
                        size="small"
                        className={`ui-icon-button ${
                          isCollectionActive
                            ? 'btn-action-toggle-inactive'
                            : 'btn-action-toggle-active'
                        }`}
                        disabled={togglingStatusId === item.id_koleksi}
                        onClick={() => handleToggleStatus(item)}
                        title={isCollectionActive ? 'Nonaktifkan koleksi' : 'Aktifkan koleksi'}
                        aria-label={`${isCollectionActive ? 'Nonaktifkan' : 'Aktifkan'} ${item.judul}`}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M18.36 6.64a9 9 0 1 1-12.73 0"></path>
                          <line x1="12" y1="2" x2="12" y2="12"></line>
                        </svg>
                      </Button>

                      <Button
                        type="button"
                        size="small"
                        className="ui-icon-button"
                        onClick={() => handleOpenEditModal(item)}
                        title="Ubah koleksi"
                        aria-label={`Ubah ${item.judul}`}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                      </Button>

                      <Button
                        type="button"
                        size="small"
                        className="ui-icon-button btn-action-delete"
                        onClick={() => handleOpenDeleteModal(item)}
                        title="Hapus koleksi"
                        aria-label={`Hapus ${item.judul}`}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                      </Button>
                    </div>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </DataTable>
      </div>

      {!isLoading && totalFiltered > 0 && (
        <Pagination page={safeCurrentPage} pages={totalPages} onChange={setCurrentPage} numbered>
          Menampilkan {startIndex + 1}–{Math.min(startIndex + paginatedCollections.length, totalFiltered)} dari {totalFiltered} judul
        </Pagination>
      )}

      {/* ========================================================================= */}
      {/* 1. MODAL DETAIL KOLEKSI (DENGAN TABEL DAFTAR KODE EKSEMPLAR)              */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isDetailModalOpen}
        title="Detail Koleksi Pustaka"
        size="lg"
        onClose={() => setIsDetailModalOpen(false)}
      >
        {selectedBook && (
          <div className="book-detail-container">
            <div className="book-detail-header-row">
              <div className="book-detail-cover">
                <BookCover
                  src={selectedBook.sampul}
                  title={selectedBook.judul}
                  author={selectedBook.pengarang}
                  category={selectedBook.kategori}
                  size="lg"
                />
              </div>

              <div className="book-detail-meta-group">
                <div className="book-detail-badge-row">
                  <span className="code-pill">{selectedBook.kode_koleksi}</span>
                  <span className="category-badge">{selectedBook.kategori}</span>
                  {selectedBook.status_aktif === false && (
                    <span className="collection-inactive-pill">Nonaktif</span>
                  )}
                  <span
                    className={`stock-pill ${
                      selectedBook.stok_tersedia > 0 ? 'in-stock' : 'out-stock'
                    }`}
                  >
                    {selectedBook.stok_tersedia > 0
                      ? `${selectedBook.stok_tersedia} dari ${selectedBook.total_stok} Eksemplar Tersedia`
                      : 'Habis'}
                  </span>
                </div>

                <h3 className="book-detail-title">{selectedBook.judul}</h3>
                <p className="book-detail-author">
                  Penulis: <strong>{selectedBook.pengarang}</strong>
                </p>

                <div className="book-detail-grid">
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Penerbit</span>
                    <strong className="detail-meta-val">{selectedBook.penerbit || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Tahun Terbit</span>
                    <strong className="detail-meta-val">{selectedBook.tahun_terbit || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Nomor ISBN</span>
                    <strong className="detail-meta-val">{selectedBook.isbn || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Nomor Panggil</span>
                    <strong className="detail-meta-val">{selectedBook.nomor_panggil || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Lokasi Rak</span>
                    <strong className="detail-meta-val text-green-bold">{selectedBook.lokasi_rak || '-'}</strong>
                  </div>
                  <div className="detail-meta-cell">
                    <span className="detail-meta-label">Bahasa &amp; Edisi</span>
                    <strong className="detail-meta-val">
                      {selectedBook.bahasa || 'Indonesia'} {selectedBook.edisi ? `(${selectedBook.edisi})` : ''}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {selectedBook.deskripsi && (
              <div className="book-detail-desc-box">
                <h4 className="desc-heading">Sinopsis &amp; Deskripsi Koleksi</h4>
                <p className="desc-text">{selectedBook.deskripsi}</p>
              </div>
            )}

            {/* Tabel Daftar Kode Eksemplar Buku */}
            {Array.isArray(selectedBook.eksemplar) && selectedBook.eksemplar.length > 0 && (
              <div className="book-detail-desc-box">
                <h4 className="desc-heading">
                  Daftar Kode Eksemplar ({selectedBook.eksemplar.length} Eksemplar)
                </h4>
                <div className="eksemplar-table-wrapper">
                  <DataTable className="eksemplar-input-table">
                    <thead>
                      <tr>
                        <th style={{ width: '50px' }}>No</th>
                        <th>Kode Eksemplar</th>
                        <th>Lokasi Rak</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedBook.eksemplar.map((eks, idx) => (
                        <tr key={eks.id_eksemplar || idx}>
                          <td>{idx + 1}</td>
                          <td>
                            <strong className="code-pill">{eks.kode_eksemplar}</strong>
                          </td>
                          <td>
                            <span className="rak-badge">{eks.lokasi_rak || '-'}</span>
                          </td>
                          <td>
                            <span className={getEksemplarStatusPillClass(eks.status)}>
                              {formatEksemplarStatusLabel(eks.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                </div>
              </div>
            )}

            <div className="modal-actions-row">
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => setIsDetailModalOpen(false)}
              >
                Tutup
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setIsDetailModalOpen(false);
                  handleOpenEditModal(selectedBook);
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                </svg>
                <span>Ubah buku</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ========================================================================= */}
      {/* 2. MODAL TAMBAH KOLEKSI (LEBAR DITAMBAH + TABEL KODE EKSEMPLAR)           */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isAddModalOpen}
        title="Tambah koleksi"
        size="lg"
        onClose={() => !isSubmitting && setIsAddModalOpen(false)}
      >
        <form onSubmit={handleSubmitAdd} className="modal-form">
          <div className="cover-upload-section">
            <div className="cover-preview-box">
              <BookCover
                src={bookForm.sampul}
                title={bookForm.judul || 'Preview Sampul'}
                author={bookForm.pengarang || 'Penulis'}
                category={bookForm.kategori}
                size="lg"
              />
              <span className="cover-preview-caption">
                {isCompressing
                  ? 'Mengompresi ke WebP...'
                  : coverMeta
                  ? `✓ WebP (${coverMeta.sizeKB} KB / Maks 100 KB)`
                  : bookForm.sampul
                  ? '✓ Pratinjau Sampul Aktif'
                  : 'Pratinjau Sampul Default'}
              </span>
            </div>

            <div className="cover-upload-controls">
              <label className="form-label font-bold">
                Sampul Buku <span className="label-hint">(Opsional)</span>
              </label>

              <div className="cover-file-row">
                <input
                  type="file"
                  id="add-cover-file"
                  ref={addFileInputRef}
                  accept="image/*"
                  className="hidden-file-input"
                  onChange={handleCoverFileChange}
                />
                <label htmlFor="add-cover-file" className="btn-upload-file">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="17 8 12 3 7 8"></polyline>
                    <line x1="12" y1="3" x2="12" y2="15"></line>
                  </svg>
                  <span>{isCompressing ? 'Mengompresi...' : 'Pilih File Sampul'}</span>
                </label>

                {bookForm.sampul && (
                  <button
                    type="button"
                    className="btn-remove-cover"
                    onClick={() => handleRemoveCover(false)}
                    title="Hapus sampul yang dipilih"
                  >
                    Hapus Sampul
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Judul buku *</label>
            <input
              type="text"
              className="form-control"
              placeholder="Contoh: Pemrograman Web dengan React & Node.js"
              value={bookForm.judul}
              onChange={(e) => setBookForm({ ...bookForm, judul: e.target.value })}
              required
            />
          </div>

          {/* Search Penulis (Multi-Penulis Koma), Kategori, Search Penerbit, & Tahun Terbit */}
          {renderAuthorAndPublisherFields()}

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">ISBN *</label>
              <input
                type="text"
                className={`form-control ${activeIsbnConflict ? 'input-conflict' : ''}`}
                placeholder="Contoh: 9780132350884"
                value={bookForm.isbn}
                onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })}
                required
              />
              {activeIsbnConflict && (
                <div className="field-conflict-hint">⚠️ {activeIsbnConflict}</div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Nomor Panggil *</label>
              <input
                type="text"
                className="form-control"
                placeholder="Contoh: 005.1 MAR c"
                value={bookForm.nomor_panggil}
                onChange={(e) => setBookForm({ ...bookForm, nomor_panggil: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">
                Edisi / Cetakan <span className="label-hint">(Opsional)</span>
              </label>
              <input
                type="text"
                className="form-control"
                placeholder="Opsional (Contoh: Edisi 2 / Cetakan ke-3)"
                value={bookForm.edisi}
                onChange={(e) => setBookForm({ ...bookForm, edisi: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Bahasa *</label>
              <select
                className="form-control"
                value={bookForm.bahasa || 'Indonesia'}
                onChange={(e) => setBookForm({ ...bookForm, bahasa: e.target.value })}
                required
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
                {bookForm.bahasa && !LANGUAGE_OPTIONS.includes(bookForm.bahasa) && (
                  <option value={bookForm.bahasa}>{bookForm.bahasa}</option>
                )}
              </select>
            </div>
          </div>

          {/* Tabel Daftar Kode Eksemplar Buku (Opsional) */}
          {renderEksemplarTableSection()}

          <div className="form-group">
            <label className="form-label">Deskripsi / Sinopsis Buku *</label>
            <textarea
              className="form-control"
              rows="3"
              placeholder="Tuliskan ringkasan materi, pokok bahasan, atau sinopsis buku..."
              value={bookForm.deskripsi}
              onChange={(e) => setBookForm({ ...bookForm, deskripsi: e.target.value })}
              required
            ></textarea>
          </div>

          {/* Pesan Peringatan Duplikat ISBN / Kode Eksemplar di dalam Popup Tambah Buku */}
          {renderFormConflictBanner()}

          <div className="modal-actions-row">
            <button
              type="button"
              className="btn-outline-sm"
              disabled={isSubmitting || isCompressing}
              onClick={() => setIsAddModalOpen(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting || isCompressing}
            >
              {isSubmitting ? 'Menyimpan…' : 'Simpan koleksi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* 3. MODAL EDIT KOLEKSI (LEBAR DITAMBAH + TABEL KODE EKSEMPLAR)             */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isEditModalOpen}
        title="Ubah koleksi"
        size="lg"
        onClose={() => !isSubmitting && setIsEditModalOpen(false)}
      >
        <form onSubmit={handleSubmitEdit} className="modal-form">
          <div className="cover-upload-section">
            <div className="cover-preview-box">
              <BookCover
                src={bookForm.sampul}
                title={bookForm.judul}
                author={bookForm.pengarang}
                category={bookForm.kategori}
                size="lg"
              />
              <span className="cover-preview-caption">
                {isCompressing
                  ? 'Mengompresi ke WebP...'
                  : coverMeta
                  ? `✨ WebP Baru (${coverMeta.sizeKB} KB / Maks 100 KB)`
                  : bookForm.sampul !== selectedBook?.sampul
                  ? '✨ Sampul Diperbarui'
                  : bookForm.sampul
                  ? '✓ Sampul Saat Ini'
                  : 'Sampul Default Bertema'}
              </span>
            </div>

            <div className="cover-upload-controls">
              <label className="form-label font-bold">
                Ganti Sampul Buku <span className="label-hint">(Opsional — Otomatis WebP &le; 100 KB)</span>
              </label>
              <p className="form-help-text">
                Pilih gambar baru untuk mengganti sampul. Sampul baru dikompresi ke <strong>.webp (&le; 100 KB)</strong> di <code>public/upload</code> dan file sampul lama akan otomatis dihapus dari server:
              </p>

              <div className="cover-file-row">
                <input
                  type="file"
                  id="edit-cover-file"
                  ref={editFileInputRef}
                  accept="image/*"
                  className="hidden-file-input"
                  onChange={handleCoverFileChange}
                />
                <label htmlFor="edit-cover-file" className="btn-upload-file">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="17 8 12 3 7 8"></polyline>
                    <line x1="12" y1="3" x2="12" y2="15"></line>
                  </svg>
                  <span>{isCompressing ? 'Mengompresi...' : 'Pilih Sampul Baru'}</span>
                </label>

                {bookForm.sampul && (
                  <button
                    type="button"
                    className="btn-remove-cover"
                    onClick={() => handleRemoveCover(true)}
                    title="Kosongkan sampul"
                  >
                    Hapus Sampul
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Judul buku *</label>
            <input
              type="text"
              className="form-control"
              value={bookForm.judul}
              onChange={(e) => setBookForm({ ...bookForm, judul: e.target.value })}
              required
            />
          </div>

          {/* Search Penulis (Multi-Penulis Koma), Kategori, Search Penerbit, & Tahun Terbit */}
          {renderAuthorAndPublisherFields()}

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">ISBN *</label>
              <input
                type="text"
                className={`form-control ${activeIsbnConflict ? 'input-conflict' : ''}`}
                value={bookForm.isbn}
                onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })}
                required
              />
              {activeIsbnConflict && (
                <div className="field-conflict-hint">⚠️ {activeIsbnConflict}</div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Nomor Panggil *</label>
              <input
                type="text"
                className="form-control"
                value={bookForm.nomor_panggil}
                onChange={(e) => setBookForm({ ...bookForm, nomor_panggil: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">
                Edisi / Cetakan <span className="label-hint">(Opsional)</span>
              </label>
              <input
                type="text"
                className="form-control"
                placeholder="Opsional (Boleh dikosongkan)"
                value={bookForm.edisi}
                onChange={(e) => setBookForm({ ...bookForm, edisi: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Bahasa *</label>
              <select
                className="form-control"
                value={bookForm.bahasa || 'Indonesia'}
                onChange={(e) => setBookForm({ ...bookForm, bahasa: e.target.value })}
                required
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
                {bookForm.bahasa && !LANGUAGE_OPTIONS.includes(bookForm.bahasa) && (
                  <option value={bookForm.bahasa}>{bookForm.bahasa}</option>
                )}
              </select>
            </div>
          </div>

          {/* Tabel Daftar Kode Eksemplar Buku (Opsional) */}
          {renderEksemplarTableSection()}

          <div className="form-group">
            <label className="form-label">Deskripsi / Sinopsis Buku *</label>
            <textarea
              className="form-control"
              rows="3"
              value={bookForm.deskripsi}
              onChange={(e) => setBookForm({ ...bookForm, deskripsi: e.target.value })}
              required
            ></textarea>
          </div>

          {/* Pesan Peringatan Duplikat ISBN / Kode Eksemplar di dalam Popup Edit Buku */}
          {renderFormConflictBanner()}

          <div className="modal-actions-row">
            <button
              type="button"
              className="btn-outline-sm"
              disabled={isSubmitting || isCompressing}
              onClick={() => setIsEditModalOpen(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting || isCompressing}
            >
              {isSubmitting ? 'Menyimpan…' : 'Simpan perubahan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* 4. MODAL IMPORT KOLEKSI DENGAN EXCEL (PENGGABUNGAN BUKU & KODE EKSEMPLAR) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isImportModalOpen}
        title="Impor koleksi dari Excel"
        size="lg"
        onClose={() => !isSubmitting && setIsImportModalOpen(false)}
      >
        <div className="import-excel-container">
          <div className="import-info-box">
            <div className="import-info-top">
              <div>
                <strong>Format Kolom Excel (Tanpa Sampul):</strong>
                <p className="form-help-text">
                  Kolom <strong>Kode Eksemplar, Edisi / Cetakan, dan Lokasi Rak</strong> boleh dikosongkan (opsional), sedangkan kolom lainnya wajib diisi. Baris dengan <strong>Judul buku, Penulis, Penerbit, dan Tahun Terbit</strong> yang sama akan masuk ke dalam <strong>ID Buku yang sama</strong>.
                </p>
              </div>
              <button
                type="button"
                className="btn-download-template"
                onClick={downloadExcelTemplate}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
                <span>Unduh Template .xlsx</span>
              </button>
            </div>

            <div className="import-columns-badges">
              {EXCEL_TEMPLATE_COLUMNS.map((col, idx) => {
                const isOptional = OPTIONAL_EXCEL_COLUMNS.includes(col);
                return (
                  <span key={col} className="import-col-badge">
                    {idx + 1}. {col}
                    {isOptional ? ' (Opsional)' : ' *'}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="import-file-picker-box">
            <input
              type="file"
              id="excel-import-input"
              ref={excelFileInputRef}
              accept=".xlsx,.xls,.csv"
              className="hidden-file-input"
              onChange={handleExcelFileChange}
            />
            <label htmlFor="excel-import-input" className="btn-upload-file">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
              </svg>
              <span>{isParsingExcel ? 'Membaca File...' : 'Pilih File Excel (.xlsx / .csv)'}</span>
            </label>
            {importFileName && (
              <span className="import-filename-label">
                File: <strong>{importFileName}</strong>
              </span>
            )}
          </div>

          {importError && (
            <div className="import-error-alert" role="alert">
              ⚠️ {importError}
            </div>
          )}

          {/* Pesan Peringatan Duplikat Kode Eksemplar / ISBN Setelah Memasukkan File Excel */}
          {importConflicts.length > 0 && (
            <div className="modal-conflict-alert" role="alert">
              <div className="modal-conflict-header">
                <span>
                  ⚠️ Ditemukan {importConflicts.length} Konflik Duplikat ISBN / Kode Eksemplar pada File Excel:
                </span>
              </div>
              <p className="modal-conflict-subtitle">
                Ada kode eksemplar atau ISBN yang sudah terdaftar atau berulang di file ini. Perbaiki data Excel lalu unggah ulang.
              </p>
              <ul className="modal-conflict-list">
                {importConflicts.map((conflictMsg, idx) => (
                  <li key={idx}>{conflictMsg}</li>
                ))}
              </ul>
            </div>
          )}

          {importPreviewRows.length > 0 && (
            <div className="import-preview-section">
              <div className="import-preview-header">
                <strong>
                  {importConflicts.length > 0 ? '⚠️' : '✓'} Terdeteksi {importPreviewRows.length} Judul buku Unik (Total{' '}
                  {importPreviewRows.reduce((sum, r) => sum + (r.eksemplar?.length || 0), 0)} Kode Eksemplar){' '}
                  {importConflicts.length > 0 ? '— Perbaiki Duplikat Sebelum Import' : 'Siap Diimport'}
                </strong>
              </div>
              <div className="import-preview-table-wrapper">
                <DataTable className="import-preview-table">
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>Judul buku</th>
                      <th>Penulis</th>
                      <th>Penerbit (Tahun)</th>
                      <th>Daftar Kode Eksemplar</th>
                      <th>Jumlah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreviewRows.map((row, idx) => (
                      <tr key={idx}>
                        <td>{idx + 1}</td>
                        <td>
                          <strong>{row.judul}</strong>
                          <div className="table-sub-text">
                            ISBN: {row.isbn || '-'} • {row.kategori}
                          </div>
                        </td>
                        <td>{row.pengarang}</td>
                        <td>
                          {row.penerbit || '-'} ({row.tahun_terbit || '-'})
                        </td>
                        <td>
                          {(row.eksemplar || []).length === 0 ? (
                            <span className="table-sub-text">Belum ada kode eksemplar</span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                              {(row.eksemplar || []).map((eks, eIdx) => (
                                <span key={eIdx} className="rak-badge">
                                  {eks.kode_eksemplar}
                                  {eks.lokasi_rak ? ` (${eks.lokasi_rak})` : ''}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`stock-pill ${
                              (row.eksemplar?.length || 0) > 0 ? 'in-stock' : 'out-stock'
                            }`}
                          >
                            {row.eksemplar?.length || 0} Eks
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              </div>
            </div>
          )}

          <div className="modal-actions-row">
            <button
              type="button"
              className="btn-outline-sm"
              disabled={isSubmitting}
              onClick={() => setIsImportModalOpen(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={isSubmitting || importPreviewRows.length === 0 || importConflicts.length > 0}
              onClick={handleConfirmImportExcel}
            >
              {isSubmitting
                ? 'Mengimpor…'
                : importConflicts.length > 0
                ? 'Tidak Dapat Import (Ada Duplikat)'
                : `Impor ${importPreviewRows.length || ''} judul`}
            </button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 5. MODAL HAPUS KOLEKSI                                                   */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isDeleteModalOpen}
        title="Konfirmasi Hapus koleksi"
        onClose={() => !isSubmitting && setIsDeleteModalOpen(false)}
      >
        <div className="confirm-delete-box">
          <div className="delete-book-preview-card">
            <BookCover
              src={selectedBook?.sampul}
              title={selectedBook?.judul || ''}
              author={selectedBook?.pengarang || ''}
              category={selectedBook?.kategori}
              size="sm"
            />
            <div>
              <strong>{selectedBook?.judul}</strong>
              <div className="text-muted-xs">
                {selectedBook?.kode_koleksi} • {selectedBook?.pengarang} ({selectedBook?.penerbit || 'Penerbit'})
              </div>
            </div>
          </div>

          <p>
            Hapus <strong>&quot;{selectedBook?.judul}&quot;</strong> dari koleksi perpustakaan?
          </p>
          <p className="text-warning-sm">
            Tindakan ini tidak dapat dibatalkan. Data koleksi, eksemplar, serta file sampul buku di server akan ikut terhapus secara permanen.
          </p>

          <div className="modal-actions-row">
            <button
              type="button"
              className="btn-outline-sm"
              disabled={isSubmitting}
              onClick={() => setIsDeleteModalOpen(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn-danger"
              disabled={isSubmitting}
              onClick={handleConfirmDelete}
            >
              {isSubmitting ? 'Menghapus...' : 'Ya, Hapus koleksi'}
            </button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 6. MODAL FILTER KATEGORI                                                 */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isFilterModalOpen}
        title="Filter Kategori Koleksi"
        onClose={() => setIsFilterModalOpen(false)}
      >
        <div className="filter-modal-content">
          <div className="form-group">
            <label className="form-label">Pilih Kategori:</label>
            <select
              className="form-control"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
                setIsFilterModalOpen(false);
              }}
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="modal-actions-row">
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => {
                setSelectedCategory('Semua');
                setCurrentPage(1);
                setIsFilterModalOpen(false);
              }}
            >
              Reset Kategori
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setIsFilterModalOpen(false)}
            >
              Tutup
            </button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 7. MODAL POP-UP PESAN BERHASIL / GAGAL (TAMBAH, EDIT, HAPUS, IMPORT BUKU) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={feedbackModal.isOpen}
        title={feedbackModal.title || (feedbackModal.type === 'success' ? 'Berhasil' : 'Gagal')}
        onClose={() => setFeedbackModal({ ...feedbackModal, isOpen: false })}
      >
        <div className="feedback-popup-box">
          <div
            className={`feedback-icon-circle ${
              feedbackModal.type === 'success' ? 'success' : 'error'
            }`}
          >
            {feedbackModal.type === 'success' ? (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            )}
          </div>
          <h4 className="feedback-popup-title">{feedbackModal.title}</h4>
          <p className="feedback-popup-message">{feedbackModal.message}</p>
          <div className="modal-actions-row" style={{ justifyContent: 'center', width: '100%' }}>
            <button
              type="button"
              className={feedbackModal.type === 'success' ? 'btn-primary' : 'btn-danger'}
              onClick={() => setFeedbackModal({ ...feedbackModal, isOpen: false })}
            >
              Tutup
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
