export function Button({ variant = 'outline', size = 'normal', className = '', ...props }) {
  return <button {...props} className={`ui-button ui-button--${variant} ui-button--${size} ${className}`.trim()} />;
}

export function Badge({ tone = 'info', className = '', ...props }) {
  return <span {...props} className={`ui-badge ui-badge--${tone} ${className}`.trim()} />;
}

export function StatCard({ className = '', ...props }) {
  return <div {...props} className={`ui-stat ${className}`.trim()} />;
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
