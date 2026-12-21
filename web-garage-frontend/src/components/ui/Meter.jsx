import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';

const FILL_TONE_CLASSES = {
  primary: 'bg-primary',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

/**
 * Accessible meter / progress bar passing dynamic width via CSS custom property (--value).
 */
export function Meter({
  value = 0,
  min = 0,
  max = 100,
  label,
  valueText,
  tone = 'primary',
  role = 'progressbar',
  className = '',
}) {
  const { t } = useTranslation('a11y');
  const labelId = useId();
  const safeMax = max > min ? max : 100;
  const clamped = Math.min(safeMax, Math.max(min, Number(value) || 0));
  const pct = Math.round(((clamped - min) / (safeMax - min)) * 100);
  const fillClass = FILL_TONE_CLASSES[tone] || FILL_TONE_CLASSES.primary;
  const displayValue = valueText !== undefined ? valueText : `${pct}%`;

  return (
    <div className={['flex flex-col gap-1.5', className].filter(Boolean).join(' ')}>
      {(label || displayValue) && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          {label && (
            <span id={labelId} className="font-semibold text-text">
              {label}
            </span>
          )}
          <span className="font-bold text-text-muted">{displayValue}</span>
        </div>
      )}

      <div
        role={role}
        aria-labelledby={label ? labelId : undefined}
        aria-label={!label ? t('meter.progress') : undefined}
        aria-valuemin={min}
        aria-valuemax={safeMax}
        aria-valuenow={clamped}
        aria-valuetext={String(displayValue)}
        className="h-3 w-full overflow-hidden rounded-badge border border-border-subtle bg-surface-muted forced-colors:border-CanvasText"
      >
        <div
          style={{ '--value': `${pct}%` }}
          className={[
            'h-full w-[var(--value)] rounded-badge transition-[width] duration-200 motion-reduce:transition-none',
            'forced-colors:bg-Highlight',
            fillClass,
          ].join(' ')}
        />
      </div>
    </div>
  );
}

export default Meter;
