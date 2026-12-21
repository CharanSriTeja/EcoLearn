import React from 'react';

/**
 * Friendly, consistent empty state with decorative icon, heading, description, and optional action.
 */
export function EmptyState({
  icon = null,
  title,
  description,
  action = null,
  className = '',
}) {
  return (
    <div
      className={[
        'flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-border bg-surface p-8 text-center',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon && (
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft"
        >
          {icon}
        </div>
      )}
      <h2 className="m-0 text-lg font-bold text-text">{title}</h2>
      {description && <p className="m-0 max-w-md text-sm sm:text-base text-text-muted">{description}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

export default EmptyState;
