import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Menggabungkan dan mendeduplikasi daftar lokasi rak secara case-insensitive serta mengurutkannya.
 * @param {string[]} items - Kumpulan nama lokasi rak.
 * @returns {string[]} Daftar lokasi rak unik yang terurut alfabetis.
 */
export function mergeUniqueRaks(...lists) {
  const seen = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const trimmed = typeof raw === 'string' ? raw.trim() : '';
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, trimmed);
      }
    }
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, 'id', { sensitivity: 'base' })
  );
}

/**
 * Input lokasi rak dengan pencarian autocomplete dari daftar lokasi rak yang sudah ada di tabel eksemplar,
 * serta opsi menambahkan lokasi baru ketika nilai yang diketik belum ada di database.
 */
export default function RakAutocompleteInput({
  value = '',
  onChange,
  knownRaks = [],
  onRegisterNewRak,
  enableServerSearch = false,
  id,
  placeholder = 'Contoh: RAK-CS-01',
  inputClassName = '',
  ariaLabel,
  disabled = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [remoteRaks, setRemoteRaks] = useState([]);
  const [dropdownStyle, setDropdownStyle] = useState(null);
  const inputRef = useRef(null);
  const blurTimerRef = useRef(null);

  const combinedRaks = useMemo(
    () => mergeUniqueRaks(knownRaks, remoteRaks),
    [knownRaks, remoteRaks]
  );

  const trimmedValue = typeof value === 'string' ? value.trim() : '';
  const queryLower = trimmedValue.toLowerCase();
  const activeSearchTerm = isFiltering ? trimmedValue : '';
  const activeSearchLower = isFiltering ? queryLower : '';

  const suggestions = useMemo(() => {
    if (!activeSearchLower) {
      return combinedRaks;
    }
    return combinedRaks.filter((rak) => rak.toLowerCase().includes(activeSearchLower));
  }, [combinedRaks, activeSearchLower]);

  const hasExactMatch = useMemo(() => {
    if (!queryLower) return false;
    return combinedRaks.some((rak) => rak.toLowerCase() === queryLower);
  }, [combinedRaks, queryLower]);

  // Hitung koordinat fixed agar dropdown tidak terpotong oleh overflow-x tabel eksemplar atau modal-body.
  const updatePosition = useCallback(() => {
    if (!inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight || 800;
    const viewportWidth = window.innerWidth || 1200;
    const width = Math.min(Math.max(rect.width, 280), Math.max(viewportWidth - 24, 220));
    const left = Math.max(12, Math.min(rect.left, viewportWidth - width - 12));
    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < 220 && rect.top > spaceBelow;

    if (openUpward) {
      setDropdownStyle({
        position: 'fixed',
        left: `${left}px`,
        bottom: `${Math.max(12, viewportHeight - rect.top + 6)}px`,
        top: 'auto',
        width: `${width}px`,
        zIndex: 120,
      });
    } else {
      setDropdownStyle({
        position: 'fixed',
        left: `${left}px`,
        top: `${rect.bottom + 6}px`,
        bottom: 'auto',
        width: `${width}px`,
        zIndex: 120,
      });
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    updatePosition();

    const handleWindowChange = () => updatePosition();
    window.addEventListener('resize', handleWindowChange);
    window.addEventListener('scroll', handleWindowChange, true);
    return () => {
      window.removeEventListener('resize', handleWindowChange);
      window.removeEventListener('scroll', handleWindowChange, true);
    };
  }, [isOpen, updatePosition]);

  // Sinkronkan pencarian live ke server hanya saat fitur server aktif agar tetap aman untuk database besar.
  useEffect(() => {
    if (!isOpen || !enableServerSearch || typeof fetch !== 'function') {
      return undefined;
    }

    const controller = new AbortController();
    const timerId = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (activeSearchTerm) params.set('q', activeSearchTerm);
        const queryString = params.toString();
        const res = await fetch(
          `/api/koleksi/lokasi-rak${queryString ? `?${queryString}` : ''}`,
          { signal: controller.signal }
        );
        if (!res || !res.ok) return;
        const json = await res.json();
        if (json && json.success && Array.isArray(json.data)) {
          setRemoteRaks(json.data);
        }
      } catch {
        // Kegagalan atau pembatalan fetch tidak menghalangi input manual lokasi rak.
      }
    }, 200);

    return () => {
      clearTimeout(timerId);
      controller.abort();
    };
  }, [isOpen, enableServerSearch, activeSearchTerm]);

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
      }
    };
  }, []);

  const handleSelectSuggestion = (rakName) => {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    onChange(rakName);
    setIsFiltering(false);
    setIsOpen(false);
  };

  const handleAddNewLocation = () => {
    if (!trimmedValue) return;
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    if (typeof onRegisterNewRak === 'function') {
      onRegisterNewRak(trimmedValue);
    }
    onChange(trimmedValue);
    setIsFiltering(false);
    setIsOpen(false);
  };

  return (
    <div className="autocomplete-input-container">
      <input
        ref={inputRef}
        id={id}
        type="text"
        className={`form-control${inputClassName ? ` ${inputClassName}` : ''}`}
        placeholder={placeholder}
        aria-label={ariaLabel}
        value={value}
        disabled={disabled}
        autoComplete="off"
        onFocus={() => {
          if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
          setIsFiltering(false);
          updatePosition();
          setIsOpen(true);
        }}
        onBlur={() => {
          blurTimerRef.current = setTimeout(() => {
            setIsFiltering(false);
            setIsOpen(false);
          }, 180);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setIsFiltering(false);
            setIsOpen(false);
          }
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setIsFiltering(true);
          updatePosition();
          setIsOpen(true);
        }}
      />

      {isOpen && !disabled && (
        <div
          className="autocomplete-dropdown autocomplete-dropdown--fixed"
          style={dropdownStyle || undefined}
          role="listbox"
          aria-label="Daftar lokasi rak"
        >
          <div className="autocomplete-dropdown-header">
            Pilih lokasi rak yang ada di database atau ketik lokasi baru:
          </div>

          {suggestions.length > 0 &&
            suggestions.map((rak) => (
              <button
                key={rak}
                type="button"
                className="autocomplete-item"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectSuggestion(rak);
                }}
              >
                <span>{rak}</span>
                {rak.toLowerCase() === queryLower && (
                  <span className="autocomplete-badge">Tersimpan</span>
                )}
              </button>
            ))}

          {trimmedValue && !hasExactMatch && (
            <button
              type="button"
              className="autocomplete-item autocomplete-item-new"
              onMouseDown={(e) => {
                e.preventDefault();
                handleAddNewLocation();
              }}
            >
              + Tambahkan lokasi baru: &quot;{trimmedValue}&quot;
            </button>
          )}

          {suggestions.length === 0 && !trimmedValue && (
            <div className="autocomplete-empty">
              Belum ada lokasi rak tersimpan. Ketik nama lokasi rak baru untuk menambahkannya.
            </div>
          )}

          {suggestions.length === 0 && trimmedValue && !hasExactMatch && (
            <div className="autocomplete-empty">
              Lokasi rak belum ada di database — akan ditambahkan sebagai lokasi baru saat disimpan.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
