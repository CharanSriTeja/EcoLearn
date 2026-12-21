import React from 'react';

const VARIANT_CLASSES = {
  line: 'h-4 w-full rounded-control',
  heading: 'h-7 w-2/3 rounded-control',
  circle: 'h-12 w-12 rounded-full',
  card: 'h-32 w-full rounded-card',
};

/**
 * Decorative loading placeholder that respects prefers-reduced-motion.
 */
export function Skeleton({ variant = 'line', className = '' }) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.line;
  return (
    <div
      aria-hidden="true"
      className={[
        'bg-surface-muted motion-safe:animate-pulse',
        variantClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export default Skeleton;
