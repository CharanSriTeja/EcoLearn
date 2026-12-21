import React from 'react';

const ALIGN_CLASSES = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

/**
 * Responsive data table: renders semantic <table> on md+ screens and stacked cards below md.
 */
export function Table({
  caption,
  captionHidden = false,
  columns = [],
  rows = [],
  rowKey = (row, idx) => row.id || row._id || idx,
  emptyState = null,
  className = '',
}) {
  if (!rows.length && emptyState) {
    return emptyState;
  }

  return (
    <div className={className}>
      {/* Mobile stacked cards (prevents horizontal page overflow at 320px/360px) */}
      <div className="space-y-3 md:hidden">
        {caption && !captionHidden && (
          <p className="m-0 text-sm font-semibold text-text-muted">{caption}</p>
        )}
        {rows.map((row, idx) => (
          <div
            key={rowKey(row, idx)}
            className="rounded-card border border-border-subtle bg-surface p-4 shadow-eco-sm"
          >
            <dl className="m-0 space-y-2">
              {columns.map((col) => {
                const value = col.render ? col.render(row, idx) : row[col.key];
                return (
                  <div key={col.key} className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                      {col.label}
                    </dt>
                    <dd className="m-0 text-sm font-medium text-text">{value}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ))}
      </div>

      {/* Desktop semantic table */}
      <div className="hidden overflow-x-auto rounded-card border border-border-subtle bg-surface shadow-eco-sm md:block">
        <table className="w-full border-collapse text-left text-sm sm:text-base">
          {caption && (
            <caption
              className={
                captionHidden
                  ? 'sr-only'
                  : 'border-b border-border-subtle bg-surface-muted px-4 py-3 text-left text-sm font-semibold text-text'
              }
            >
              {caption}
            </caption>
          )}
          <thead className="bg-surface-muted text-text">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={[
                    'border-b border-border-subtle px-4 py-3 text-xs font-bold uppercase tracking-wider text-text-muted',
                    ALIGN_CLASSES[col.align] || ALIGN_CLASSES.left,
                  ].join(' ')}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {rows.map((row, idx) => (
              <tr key={rowKey(row, idx)} className="hover:bg-surface-muted/50">
                {columns.map((col) => {
                  const value = col.render ? col.render(row, idx) : row[col.key];
                  return (
                    <td
                      key={col.key}
                      className={[
                        'px-4 py-3 text-text',
                        ALIGN_CLASSES[col.align] || ALIGN_CLASSES.left,
                      ].join(' ')}
                    >
                      {value}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Table;
