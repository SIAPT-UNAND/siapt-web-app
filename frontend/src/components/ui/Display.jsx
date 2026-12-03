import { useLayoutEffect, useRef, useState } from 'react';

export function Button({ variant = 'outline', size = 'normal', className = '', ...props }) {
  return <button {...props} className={`ui-button ui-button--${variant} ui-button--${size} ${className}`.trim()} />;
}

export function Badge({ tone = 'info', className = '', ...props }) {
  return <span {...props} className={`ui-badge ui-badge--${tone} ${className}`.trim()} />;
}

export function StatCard({ className = '', ...props }) {
  return <div {...props} className={`ui-stat ${className}`.trim()} />;
}

export function StatGrid({ as: Element = 'div', className = '', ...props }) {
  return <Element {...props} className={`ui-stat-grid ${className}`.trim()} />;
}

export function DataTable({ stack = false, className = '', ...props }) {
  return (
    <table
      {...props}
      role="table"
      className={`ui-data-table ${stack ? 'ui-data-table--stack ' : ''}${className}`.trim()}
    />
  );
}

export function getPaginationItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const items = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) {
    items.push('ellipsis-start');
  }
  for (let p = left; p <= right; p += 1) {
    items.push(p);
  }
  if (right < totalPages - 1) {
    items.push('ellipsis-end');
  }
  items.push(totalPages);
  return items;
}

export function Pagination({ page, pages, onChange, numbered = false, children }) {
  if (pages <= 1) return null;

  const pageItems = numbered ? getPaginationItems(page, pages) : [];

  return (
    <nav className="ui-pagination" aria-label="Paginasi">
      <span className="ui-pagination-caption">{children || `Halaman ${page} dari ${pages}`}</span>
      <div className="ui-pagination-controls">
        <Button type="button" size="small" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Sebelumnya
        </Button>
        {pageItems.map((item) =>
          typeof item === 'number' ? (
            <Button
              key={item}
              type="button"
              size="small"
              aria-label={`Halaman ${item}`}
              aria-current={page === item ? 'page' : undefined}
              onClick={() => onChange(item)}
            >
              {item}
            </Button>
          ) : (
            <span key={item} className="ui-pagination-ellipsis" aria-hidden="true">
              …
            </span>
          )
        )}
        <Button type="button" size="small" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Berikutnya
        </Button>
      </div>
    </nav>
  );
}

export function ActionMenu({ label, name, children }) {
  const menuRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;

    const menu = menuRef.current;
    const list = listRef.current;
    const trigger = menu.querySelector('summary');
    const gap = 8;

    function positionList() {
      const anchor = trigger.getBoundingClientRect();
      const { clientWidth, clientHeight } = document.documentElement;
      const below = clientHeight - anchor.bottom - 2 * gap;
      const above = anchor.top - 2 * gap;

      list.style.maxHeight = '';
      const placeAbove = list.offsetHeight > below && above > below;
      const availableHeight = placeAbove ? above : below;
      list.style.maxHeight = `${Math.max(0, availableHeight)}px`;

      const left = Math.max(gap, Math.min(anchor.right - list.offsetWidth, clientWidth - list.offsetWidth - gap));
      list.style.left = `${left}px`;
      list.style.top = `${placeAbove ? anchor.top - list.offsetHeight - gap : anchor.bottom + gap}px`;
      list.style.visibility = 'visible';
    }

    function closeWhenOutside(event) {
      if (!menu.contains(event.target)) menu.open = false;
    }

    function closeOnScroll(event) {
      if (event.target instanceof Node && list.contains(event.target)) return;
      if (list.contains(document.activeElement)) trigger.focus({ preventScroll: true });
      menu.open = false;
    }

    positionList();
    document.addEventListener('pointerdown', closeWhenOutside);
    document.addEventListener('focusin', closeWhenOutside);
    window.addEventListener('resize', positionList);
    window.addEventListener('scroll', closeOnScroll, true);

    return () => {
      document.removeEventListener('pointerdown', closeWhenOutside);
      document.removeEventListener('focusin', closeWhenOutside);
      window.removeEventListener('resize', positionList);
      window.removeEventListener('scroll', closeOnScroll, true);
      list.removeAttribute('style');
    };
  }, [open]);

  function closeMenu(menu) {
    menu.open = false;
    menu.querySelector('summary')?.focus({ preventScroll: true });
  }

  return (
    <details
      ref={menuRef}
      className="ui-action-menu"
      name={name}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.stopPropagation();
          closeMenu(event.currentTarget);
        }
      }}
      onClick={(event) => {
        if (event.target.closest('button:not(:disabled)')) closeMenu(event.currentTarget);
      }}
    >
      <summary className="ui-button ui-button--outline ui-button--small" aria-label={label} title={label}>
        <span aria-hidden="true">⋯</span>
      </summary>
      <div className="ui-action-menu-list" ref={listRef}>{children}</div>
    </details>
  );
}

export function PageHeader({ className = '', ...props }) {
  return <header {...props} className={`ui-page-header ${className}`.trim()} />;
}

export function SectionHeader({ as: Heading = 'h3', className = '', ...props }) {
  return <Heading {...props} className={`ui-section-header ${className}`.trim()} />;
}

export function SearchGroup({ inputId, label, className = '', children }) {
  return (
    <div className={`ui-search-query ${className}`.trim()}>
      <label className="form-label" htmlFor={inputId}>{label}</label>
      <div className="search-input-box">{children}</div>
    </div>
  );
}

export function EmptyState({ className = '', children, ...props }) {
  return (
    <div {...props} className={`ui-empty-state ${className}`.trim()}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 8.5 7 4h10l3 4.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
        <path d="M4 13h5l1 2h4l1-2h5" />
      </svg>
      {children}
    </div>
  );
}
