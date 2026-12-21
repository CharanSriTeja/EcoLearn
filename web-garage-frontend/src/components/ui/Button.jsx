import React from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from './Spinner';

const VARIANT_CLASSES = {
  primary:
    'bg-primary text-on-primary border border-transparent hover:bg-primary-hover active:translate-y-px',
  secondary:
    'bg-surface text-text border border-border hover:bg-surface-muted active:translate-y-px',
  ghost:
    'bg-transparent text-text border border-transparent hover:bg-surface-muted active:translate-y-px',
  danger:
    'bg-danger text-on-danger border border-transparent hover:opacity-90 active:translate-y-px',
};

const SIZE_CLASSES = {
  sm: 'min-h-11 px-3 py-2 text-sm',
  md: 'min-h-11 px-4 py-2.5 text-base',
  lg: 'min-h-12 px-6 py-3 text-base sm:text-lg',
};

/**
 * Accessible button primitive enforcing 44px minimum touch targets and focus-visible rings.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  const { t } = useTranslation('a11y');
  const isDisabled = disabled || loading;
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-control font-semibold',
        'transition-colors duration-150 motion-reduce:transition-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
        'disabled:opacity-55 disabled:cursor-not-allowed forced-colors:border forced-colors:border-ButtonText',
        variantClass,
        sizeClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {loading && <Spinner size="sm" label={t('button.working')} />}
      {children}
    </button>
  );
}

export default Button;
