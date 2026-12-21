import React from 'react';

/**
 * Consistent mobile-first page header with single h1, optional subtitle, back control, and actions.
 */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  backAction = null,
  actions = null,
  className = '',
}) {
  return (
    <div
      className={[
        'flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="min-w-0 space-y-1.5">
        {backAction && <div className="mb-2">{backAction}</div>}
        {eyebrow && (
          <p className="m-0 text-xs font-bold uppercase tracking-wider text-primary">{eyebrow}</p>
        )}
        <h1 className="m-0 text-2xl font-bold tracking-tight text-text sm:text-3xl">{title}</h1>
        {subtitle && <p className="m-0 max-w-2xl text-base text-text-muted">{subtitle}</p>}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-3 shrink-0">{actions}</div>
      )}
    </div>
  );
}

export default PageHeader;
