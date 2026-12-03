/**
 * Utilitas untuk membaca file Excel (.xlsx, .xls, .csv) dan mengunduh
 * file Template Excel (.xlsx) untuk impor koleksi SIAPT UNAND.
 *
 * Aturan Validasi Kolom:
 * - Boleh Kosong (Opsional): Kode Eksemplar, Edisi / Cetakan, Lokasi Rak
 * - Wajib Diisi (*): Judul Buku, Penulis / Pengarang, Kategori, Penerbit, Tahun Terbit,
 *                    ISBN, Nomor Panggil, Bahasa, Deskripsi / Sinopsis Buku
 */

export const EXCEL_TEMPLATE_COLUMNS = [
  'Judul Buku',
  'Penulis / Pengarang',
  'Kategori',
  'Penerbit',
  'Tahun Terbit',
  'ISBN',
  'Nomor Panggil',
  'Edisi / Cetakan',
  'Bahasa',
  'Lokasi Rak',
  'Kode Eksemplar',
  'Deskripsi / Sinopsis Buku',
];

export const OPTIONAL_EXCEL_COLUMNS = [
  'Edisi / Cetakan',
  'Lokasi Rak',
  'Kode Eksemplar',
];

function colLettersToIndex(letters) {
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

async function inflateRawBytes(compressedBytes) {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(compressedBytes);
  writer.close();

  const reader = ds.readable.getReader();
  const chunks = [];
  let totalLen = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    totalLen += value.length;
  }

  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function extractZipEntries(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const decoder = new TextDecoder('utf-8');

  let eocdOffset = -1;
  const minEocdOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minEocdOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Format file .xlsx (ZIP) tidak valid');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const entries = {};

  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;

    const compressionMethod = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const fileNameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const fileName = decoder.decode(
      bytes.subarray(cdOffset + 46, cdOffset + 46 + fileNameLen)
    );

    const localFileNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localFileNameLen + localExtraLen;
    const rawData = bytes.subarray(dataStart, dataStart + compressedSize);

    if (
      fileName === 'xl/sharedStrings.xml' ||
      fileName.startsWith('xl/worksheets/sheet')
    ) {
      let contentBytes = rawData;
      if (compressionMethod === 8) {
        contentBytes = await inflateRawBytes(rawData);
      }
      entries[fileName] = decoder.decode(contentBytes);
    }

    cdOffset += 46 + fileNameLen + extraLen + commentLen;
  }

  return entries;
}

/**
 * @param {ArrayBuffer} arrayBuffer
 * @param {{ simpanBarisKosong?: boolean }} [opsi] true: baris kosong dipertahankan sebagai [] sehingga
 *   indeks array + 1 = nomor baris di Excel (dipakai untuk laporan per baris). Default: baris kosong dibuang.
 */
export async function parseXlsxBuffer(arrayBuffer, { simpanBarisKosong = false } = {}) {
  const entries = await extractZipEntries(arrayBuffer);
  const parser = new DOMParser();

  const sharedStrings = [];
  if (entries['xl/sharedStrings.xml']) {
    const sstDoc = parser.parseFromString(
      entries['xl/sharedStrings.xml'],
      'application/xml'
    );
    const siNodes = sstDoc.getElementsByTagName('si');
    for (let i = 0; i < siNodes.length; i++) {
      const tNodes = siNodes[i].getElementsByTagName('t');
      let text = '';
      for (let j = 0; j < tNodes.length; j++) {
        text += tNodes[j].textContent || '';
      }
      sharedStrings.push(text);
    }
  }

  const sheetKey =
    entries['xl/worksheets/sheet1.xml']
      ? 'xl/worksheets/sheet1.xml'
      : Object.keys(entries)
          .filter((k) => k.startsWith('xl/worksheets/sheet'))
          .sort()[0];

  if (!sheetKey) {
    throw new Error('Tidak ditemukan lembar kerja (worksheet) di dalam file Excel.');
  }

  const sheetDoc = parser.parseFromString(entries[sheetKey], 'application/xml');
  const rowNodes = sheetDoc.getElementsByTagName('row');
  const rows2D = [];

  for (let i = 0; i < rowNodes.length; i++) {
    const rowEl = rowNodes[i];
    const cellNodes = rowEl.getElementsByTagName('c');
    const rowValues = [];

    for (let j = 0; j < cellNodes.length; j++) {
      const cell = cellNodes[j];
      const ref = cell.getAttribute('r') || '';
      const colMatch = ref.match(/^[A-Z]+/i);
      const colIdx = colMatch ? colLettersToIndex(colMatch[0].toUpperCase()) : j;

      const cellType = cell.getAttribute('t');
      let val = '';

      if (cellType === 'inlineStr') {
        const tNodes = cell.getElementsByTagName('t');
        for (let k = 0; k < tNodes.length; k++) {
          val += tNodes[k].textContent || '';
        }
      } else {
        const vNode = cell.getElementsByTagName('v')[0];
        const rawVal = vNode ? vNode.textContent || '' : '';
        if (cellType === 's') {
          const sIdx = parseInt(rawVal, 10);
          val = sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : rawVal;
        } else {
          val = rawVal;
        }
      }

      rowValues[colIdx] = String(val).trim();
    }

    for (let c = 0; c < rowValues.length; c++) {
      if (rowValues[c] === undefined) rowValues[c] = '';
    }

    const adaIsi = rowValues.some((v) => v !== '');
    if (simpanBarisKosong) {
      // Nomor baris dari atribut r (baris kosong sering tidak ditulis di XML sama sekali)
      const nomor = Number.parseInt(rowEl.getAttribute('r'), 10);
      const indeks = Number.isInteger(nomor) && nomor > 0 ? nomor - 1 : rows2D.length;
      while (rows2D.length < indeks) rows2D.push([]);
      rows2D[indeks] = adaIsi ? rowValues : [];
    } else if (adaIsi) {
      rows2D.push(rowValues);
    }
  }

  return rows2D;
}

/**
 * Membaca CSV dengan memperhatikan tanda kutip: koma/titik koma dan baris baru di dalam "..."
 * tetap menjadi bagian satu kolom (mis. deskripsi atau nama yang memuat baris baru).
 * @param {string} text
 * @param {{ simpanBarisKosong?: boolean }} [opsi] true: baris kosong dipertahankan sebagai []
 *   sehingga indeks array + 1 = nomor baris di file. Default: baris kosong dibuang.
 */
export function parseCsvText(text, { simpanBarisKosong = false } = {}) {
  const cleanText = text.replace(/^\uFEFF/, '');
  if (cleanText.trim() === '') return [];

  // Pemisah ditebak dari baris pertama yang berisi (file bisa diawali baris kosong)
  const firstLine = cleanText.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semicolonCount > commaCount ? ';' : ',';

  const records = [];
  let row = [];
  let current = '';
  let inQuotes = false;
  let mentah = ''; // teks asli satu record, untuk mengenali baris kosong

  const tutupRecord = () => {
    row.push(current.trim());
    if (mentah.trim() !== '') records.push(row);
    else if (simpanBarisKosong) records.push([]);
    row = [];
    current = '';
    mentah = '';
  };

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    if (ch === '"') {
      if (inQuotes && cleanText[i + 1] === '"') {
        current += '"';
        mentah += '""';
        i++;
        continue;
      }
      inQuotes = !inQuotes;
      mentah += ch;
    } else if (!inQuotes && ch === delimiter) {
      row.push(current.trim());
      current = '';
      mentah += ch;
    } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && cleanText[i + 1] === '\n') i++;
      tutupRecord();
    } else {
      current += ch;
      mentah += ch;
    }
  }
  if (mentah !== '' || current !== '' || row.length > 0) tutupRecord();

  // Baris kosong di akhir file (mis. baris baru penutup) tidak dihitung sebagai baris data
  if (simpanBarisKosong) {
    while (records.length > 0 && records[records.length - 1].length === 0) records.pop();
  }
  return records;
}

function mapHeaderToKey(headerStr, colIndex) {
  const h = String(headerStr || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (h.includes('judul') || h === 'title') return 'judul';
  if (h.includes('penulis') || h.includes('pengarang') || h === 'author') return 'pengarang';
  if (h.includes('kategori') || h === 'category') return 'kategori';
  if (h.includes('penerbit') || h === 'publisher') return 'penerbit';
  if (h.includes('tahun') || h === 'year') return 'tahun_terbit';
  if (h.includes('isbn')) return 'isbn';
  if (h.includes('panggil') || h.includes('call')) return 'nomor_panggil';
  if (h.includes('edisi') || h.includes('cetakan') || h === 'edition') return 'edisi';
  if (h.includes('bahasa') || h === 'language') return 'bahasa';
  if (h.includes('rak') || h === 'shelf') return 'lokasi_rak';
  if (h.includes('eksemplar') || h.includes('kode eksemplar') || h.includes('stok')) {
    return 'kode_eksemplar';
  }
  if (h.includes('deskripsi') || h.includes('sinopsis') || h === 'description') return 'deskripsi';

  const defaultOrder = [
    'judul',
    'pengarang',
    'kategori',
    'penerbit',
    'tahun_terbit',
    'isbn',
    'nomor_panggil',
    'edisi',
    'bahasa',
    'lokasi_rak',
    'kode_eksemplar',
    'deskripsi',
  ];
  return defaultOrder[colIndex] || null;
}

function makeBookGroupKey(judul, pengarang, penerbit, tahunTerbit) {
  const j = String(judul || '').trim().toLowerCase();
  const a = String(pengarang || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join(', ');
  const p = String(penerbit || '').trim().toLowerCase();
  const t = tahunTerbit ? String(parseInt(tahunTerbit, 10) || '') : '';
  return `${j}||${a}||${p}||${t}`;
}

/**
 * Membaca file Excel (.xlsx, .csv) dan memvalidasi bahwa:
 * - Kolom Kode Eksemplar, Edisi, dan Lokasi Rak BOLEH KOSONG (opsional).
 * - Kolom lainnya (Judul, Penulis, Kategori, Penerbit, Tahun Terbit, ISBN, Nomor Panggil, Bahasa, Deskripsi) WAJIB DIISI.
 * - Mengecek duplikat Kode Eksemplar & ISBN baik antar baris di file Excel maupun terhadap koleksi yang sudah ada di database.
 */
export async function parseExcelFile(file, existingCollections = []) {
  if (!file) {
    throw new Error('Pilih file Excel terlebih dahulu.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  let rows2D = [];

  if (bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    rows2D = await parseXlsxBuffer(arrayBuffer);
  } else {
    const text = new TextDecoder('utf-8').decode(bytes);
    rows2D = parseCsvText(text);
  }

  if (rows2D.length < 2) {
    throw new Error(
      'File Excel harus memiliki baris judul kolom (header) dan minimal 1 baris data buku.'
    );
  }

  const headerRow = rows2D[0];
  const columnMap = headerRow.map((h, idx) => mapHeaderToKey(h, idx));

  // Siapkan peta ISBN dan Kode Eksemplar dari koleksi yang sudah ada di Database
  const dbIsbnMap = new Map();
  const dbEksemplarMap = new Map();

  for (const book of existingCollections || []) {
    const identityKey = makeBookGroupKey(
      book.judul,
      book.pengarang,
      book.penerbit,
      book.tahun_terbit
    );
    if (book.isbn && String(book.isbn).trim()) {
      dbIsbnMap.set(String(book.isbn).trim().toLowerCase(), {
        judul: book.judul,
        kode_koleksi: book.kode_koleksi,
        identityKey,
      });
    }
    for (const eks of book.eksemplar || []) {
      if (eks.kode_eksemplar && String(eks.kode_eksemplar).trim()) {
        dbEksemplarMap.set(String(eks.kode_eksemplar).trim().toLowerCase(), {
          kode_eksemplar: eks.kode_eksemplar,
          judul: book.judul,
        });
      }
    }
  }

  const groupedMap = new Map();
  const excelIsbnMap = new Map();
  const excelEksemplarMap = new Map();
  const conflicts = [];

  for (let r = 1; r < rows2D.length; r++) {
    const row = rows2D[r];
    if (!row || row.every((cell) => !String(cell || '').trim())) {
      continue;
    }

    const rawItem = {
      judul: '',
      pengarang: '',
      kategori: '',
      penerbit: '',
      tahun_terbit: '',
      isbn: '',
      nomor_panggil: '',
      edisi: '',
      bahasa: '',
      lokasi_rak: '',
      kode_eksemplar: '',
      deskripsi: '',
    };

    for (let c = 0; c < row.length; c++) {
      const key = columnMap[c];
      const val = row[c] !== undefined ? String(row[c]).trim() : '';
      if (!key || val === '') continue;

      if (key === 'tahun_terbit') {
        const parsedYear = parseInt(val, 10);
        if (!Number.isNaN(parsedYear)) rawItem.tahun_terbit = parsedYear;
      } else {
        rawItem[key] = val;
      }
    }

    // Validasi 9 kolom wajib (Edisi, Lokasi Rak, dan Kode Eksemplar boleh kosong)
    const missingCols = [];
    if (!rawItem.judul) missingCols.push('Judul Buku');
    if (!rawItem.pengarang) missingCols.push('Penulis / Pengarang');
    if (!rawItem.kategori) missingCols.push('Kategori');
    if (!rawItem.penerbit) missingCols.push('Penerbit');
    if (!rawItem.tahun_terbit) missingCols.push('Tahun Terbit');
    if (!rawItem.isbn) missingCols.push('ISBN');
    if (!rawItem.nomor_panggil) missingCols.push('Nomor Panggil');
    if (!rawItem.bahasa) missingCols.push('Bahasa');
    if (!rawItem.deskripsi) missingCols.push('Deskripsi / Sinopsis Buku');

    if (missingCols.length > 0) {
      throw new Error(
        `Baris ke-${r + 1} pada file Excel belum lengkap. Kolom wajib yang belum diisi: ${missingCols.join(', ')}. (Hanya kolom Edisi, Lokasi Rak, dan Kode Eksemplar yang boleh dikosongkan).`
      );
    }

    const groupKey = makeBookGroupKey(
      rawItem.judul,
      rawItem.pengarang,
      rawItem.penerbit,
      rawItem.tahun_terbit
    );

    const lowerIsbn = rawItem.isbn.toLowerCase();

    // 1. Cek apakah ISBN sudah ada pada buku lain di Database
    if (dbIsbnMap.has(lowerIsbn)) {
      const dbMatch = dbIsbnMap.get(lowerIsbn);
      if (dbMatch.identityKey !== groupKey) {
        const msg = `Baris ke-${r + 1}: ISBN "${rawItem.isbn}" pada buku "${rawItem.judul}" sudah terdaftar pada buku lain di database ("${dbMatch.judul}").`;
        if (!conflicts.includes(msg)) conflicts.push(msg);
      }
    }

    // 2. Cek apakah ISBN sama dengan buku berbeda yang akan diimport di file Excel ini
    if (excelIsbnMap.has(lowerIsbn)) {
      const prevBook = excelIsbnMap.get(lowerIsbn);
      if (prevBook.groupKey !== groupKey) {
        const msg = `Baris ke-${r + 1}: ISBN "${rawItem.isbn}" pada buku "${rawItem.judul}" sama dengan buku lain yang akan diimport pada baris ke-${prevBook.rowNum} ("${prevBook.judul}").`;
        if (!conflicts.includes(msg)) conflicts.push(msg);
      }
    } else {
      excelIsbnMap.set(lowerIsbn, {
        judul: rawItem.judul,
        groupKey,
        rowNum: r + 1,
      });
    }

    // Kode Eksemplar boleh kosong (opsional)
    const codesInRow = rawItem.kode_eksemplar
      ? rawItem.kode_eksemplar
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      : [];

    // 3. Cek apakah Kode Eksemplar sudah ada di Database atau duplikat di dalam file Excel
    for (const code of codesInRow) {
      const lowerCode = code.toLowerCase();
      if (dbEksemplarMap.has(lowerCode)) {
        const dbEks = dbEksemplarMap.get(lowerCode);
        const msg = `Baris ke-${r + 1}: Kode Eksemplar "${code}" sudah digunakan pada buku "${dbEks.judul}" di database.`;
        if (!conflicts.includes(msg)) conflicts.push(msg);
      }
      if (excelEksemplarMap.has(lowerCode)) {
        const prevEks = excelEksemplarMap.get(lowerCode);
        const msg = `Baris ke-${r + 1}: Kode Eksemplar "${code}" duplikat dengan baris ke-${prevEks.rowNum} ("${prevEks.judul}") di dalam file Excel yang akan diimport.`;
        if (!conflicts.includes(msg)) conflicts.push(msg);
      } else {
        excelEksemplarMap.set(lowerCode, {
          judul: rawItem.judul,
          rowNum: r + 1,
        });
      }
    }

    if (!groupedMap.has(groupKey)) {
      groupedMap.set(groupKey, {
        ...rawItem,
        eksemplar: codesInRow.map((code) => ({
          kode_eksemplar: code,
          lokasi_rak: rawItem.lokasi_rak || '',
          status: 'TERSEDIA',
        })),
      });
    } else {
      const existingBook = groupedMap.get(groupKey);
      for (const code of codesInRow) {
        const alreadyInBook = existingBook.eksemplar.some(
          (e) => e.kode_eksemplar.toLowerCase() === code.toLowerCase()
        );
        if (!alreadyInBook) {
          existingBook.eksemplar.push({
            kode_eksemplar: code,
            lokasi_rak: rawItem.lokasi_rak || existingBook.lokasi_rak || '',
            status: 'TERSEDIA',
          });
        }
      }
      if (!existingBook.edisi && rawItem.edisi) existingBook.edisi = rawItem.edisi;
      if (!existingBook.lokasi_rak && rawItem.lokasi_rak) {
        existingBook.lokasi_rak = rawItem.lokasi_rak;
      }
    }
  }

  const groupedItems = Array.from(groupedMap.values()).map((book) => ({
    ...book,
    total_stok: book.eksemplar.length,
    kode_eksemplar: book.eksemplar.map((e) => e.kode_eksemplar).join(', '),
  }));

  if (groupedItems.length === 0) {
    throw new Error('Tidak ditemukan baris data buku di dalam file Excel.');
  }

  return {
    items: groupedItems,
    conflicts,
  };
}

/**
 * Mengunduh langsung file template_import_buku.xlsx dari folder public/template di backend.
 */
export function downloadExcelTemplate() {
  const a = document.createElement('a');
  a.href = '/public/template/template_import_buku.xlsx';
  a.download = 'template_import_buku.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
