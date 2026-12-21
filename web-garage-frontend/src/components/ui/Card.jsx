import React from 'react';

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

const TONE_CLASSES = {
  default: 'bg-surface border-border-subtle shadow-eco-sm',
  muted: 'bg-surface-muted border-border-subtle shadow-none',
  elevated: 'bg-surface border-border-subtle shadow-eco-md',
};

/**
 * Surface container using design tokens for radius, border, and dark-mode contrast.
 */
export function Card({
  as = 'div',
  padding = 'md',
  tone = 'default',
  className = '',
  children,
  ...props
}) {
  const Tag = as;
  const padClass = PADDING_CLASSES[padding] ?? PADDING_CLASSES.md;
  const toneClass = TONE_CLASSES[tone] || TONE_CLASSES.default;

  return (
    <Tag
      className={[
        'rounded-card border text-text',
        toneClass,
        padClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </Tag>
  );
}

export default Card;
