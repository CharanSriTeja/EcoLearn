import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const TONE_CONFIG = {
  info: {
    classes: 'bg-info-soft text-on-info-soft border-info/30',
    icon: Info,
    role: 'status',
  },
  success: {
    classes: 'bg-success-soft text-on-success-soft border-success/30',
    icon: CheckCircle2,
    role: 'status',
  },
  warning: {
    classes: 'bg-warning-soft text-on-warning-soft border-warning/35',
    icon: AlertTriangle,
    role: 'alert',
  },
  danger: {
    classes: 'bg-danger-soft text-on-danger-soft border-danger/35',
    icon: AlertCircle,
    role: 'alert',
  },
};

/**
 * Colour-independent feedback banner pairing semantic icon, role, and text.
 */
export function Alert({
  tone = 'info',
  title,
  onDismiss,
  dismissLabel,
  className = '',
  children,
}) {
  const { t } = useTranslation('a11y');
  const resolvedDismissLabel = dismissLabel ?? t('alert.dismiss');
  const config = TONE_CONFIG[tone] || TONE_CONFIG.info;
  const Icon = config.icon;

  return (
    <div
      role={config.role}
      className={[
        'flex items-start gap-3 rounded-card border p-4 forced-colors:border forced-colors:border-CanvasText',
        config.classes,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Icon size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 text-sm sm:text-base">
        {title && <p className="m-0 font-bold">{title}</p>}
        {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={resolvedDismissLabel}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default Alert;
