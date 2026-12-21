import React from 'react';

const TONE_CLASSES = {
  neutral: 'bg-surface-muted text-text border-border-subtle',
  primary: 'bg-primary-soft text-on-primary-soft border-primary/25',
  accent: 'bg-accent text-on-accent border-transparent',
  success: 'bg-success-soft text-on-success-soft border-success/25',
  warning: 'bg-warning-soft text-on-warning-soft border-warning/25',
  danger: 'bg-danger-soft text-on-danger-soft border-danger/25',
  info: 'bg-info-soft text-on-info-soft border-info/25',
};

/**
 * Status/category badge. Always pair semantic tones with text or an icon so colour is never sole meaning.
 */
export function Badge({ tone = 'neutral', icon = null, className = '', children }) {
  const toneClass = TONE_CLASSES[tone] || TONE_CLASSES.neutral;
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-badge border px-2.5 py-0.5 text-xs font-semibold leading-tight',
        'forced-colors:border forced-colors:border-CanvasText',
        toneClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon && <span aria-hidden="true" className="inline-flex shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

export default Badge;
