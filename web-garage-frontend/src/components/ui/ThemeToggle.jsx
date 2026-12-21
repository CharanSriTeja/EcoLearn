import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', shortLabel: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', shortLabel: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', shortLabel: 'Auto', Icon: Monitor },
];

/**
 * Accessible 3-way segmented theme switcher (Light / Dark / System) with radiogroup semantics
 * and 44x44px minimum touch targets.
 */
export function ThemeToggle({ compact = false, className = '' }) {
  const { mode, resolvedTheme, setMode } = useTheme();

  if (compact) {
    const isDark = resolvedTheme === 'dark';
    const nextMode = isDark ? 'light' : 'dark';
    const Icon = isDark ? Sun : Moon;
    const actionLabel = isDark ? 'Switch to light mode' : 'Switch to dark mode';

    return (
      <button
        type="button"
        onClick={() => setMode(nextMode)}
        aria-pressed={isDark}
        aria-label={actionLabel}
        title={actionLabel}
        className={[
          'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-border-subtle bg-surface text-text transition-colors duration-150 hover:bg-surface-muted motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <Icon size={18} aria-hidden="true" />
      </button>
    );
  }

  const handleKeyDown = (event, idx) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (idx + delta + THEME_OPTIONS.length) % THEME_OPTIONS.length;
    setMode(THEME_OPTIONS[nextIdx].value);
  };

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={[
        'inline-flex shrink-0 items-center rounded-control border border-border-subtle bg-surface-sunken p-0.5',
        compact ? '' : 'w-full justify-between sm:w-auto',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {THEME_OPTIONS.map((option, idx) => {
        const isChecked = mode === option.value;
        const { Icon } = option;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isChecked}
            aria-label={option.label}
            title={option.label}
            tabIndex={isChecked ? 0 : -1}
            onClick={() => setMode(option.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={[
              'inline-flex min-h-11 min-w-11 flex-1 items-center justify-center gap-1.5 rounded-[0.625rem] border-0 px-2.5 text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isChecked
                ? 'bg-surface-raised text-primary shadow-eco-sm'
                : 'bg-transparent text-text-muted hover:text-text',
            ].join(' ')}
          >
            <Icon size={16} aria-hidden="true" className="shrink-0" />
            <span className={compact ? 'sr-only xl:not-sr-only' : ''}>
              {compact ? option.shortLabel : option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default ThemeToggle;
