import React, { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Accessible tabs with WAI-ARIA roles and Arrow/Home/End keyboard navigation.
 */
export function Tabs({
  items = [],
  activeId,
  defaultId,
  onChange,
  label,
  className = '',
}) {
  const { t } = useTranslation('a11y');
  const resolvedLabel = label ?? t('tabs.sections');
  const baseId = useId();
  const [internalId, setInternalId] = useState(defaultId || items[0]?.id || '');
  const currentId = activeId !== undefined ? activeId : internalId;
  const tabRefs = useRef([]);

  const selectTab = (id) => {
    if (activeId === undefined) setInternalId(id);
    if (onChange) onChange(id);
  };

  const handleKeyDown = (event, index) => {
    if (!items.length) return;
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;

    if (nextIndex !== null) {
      event.preventDefault();
      const nextItem = items[nextIndex];
      selectTab(nextItem.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  const activeItem = items.find((item) => item.id === currentId) || items[0];

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={resolvedLabel}
        className="flex flex-wrap gap-2 border-b border-border-subtle pb-2"
      >
        {items.map((item, idx) => {
          const isSelected = item.id === activeItem?.id;
          const tabId = `${baseId}-tab-${item.id}`;
          const panelId = `${baseId}-panel-${item.id}`;

          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={panelId}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectTab(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={[
                'inline-flex min-h-11 items-center gap-2 rounded-control px-4 py-2 text-sm sm:text-base font-semibold',
                'transition-colors duration-150 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected
                  ? 'bg-primary text-on-primary shadow-eco-sm'
                  : 'bg-surface-muted text-text hover:bg-primary-soft hover:text-on-primary-soft',
              ].join(' ')}
            >
              {item.icon && <span aria-hidden="true">{item.icon}</span>}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {activeItem && (
        <div
          id={`${baseId}-panel-${activeItem.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          tabIndex={0}
          className="pt-4 focus:outline-none"
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}

export default Tabs;
