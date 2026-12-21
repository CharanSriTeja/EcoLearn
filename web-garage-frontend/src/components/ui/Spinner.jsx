import React from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-8 w-8',
};

/**
 * Accessible loading indicator with screen-reader label and reduced-motion support.
 */
export function Spinner({ size = 'md', label, className = '' }) {
  const { t } = useTranslation('a11y');
  const resolvedLabel = label ?? t('spinner.loading');
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  return (
    <span
      role="status"
      className={['inline-flex items-center justify-center gap-2', className].filter(Boolean).join(' ')}
    >
      <Loader2
        aria-hidden="true"
        className={[sizeClass, 'motion-safe:animate-spin text-current'].join(' ')}
      />
      <span className="sr-only">{resolvedLabel}</span>
    </span>
  );
}

export default Spinner;
