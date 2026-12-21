import React, { useId } from 'react';

/**
 * Accessible form control (input, textarea, or select) with visible label, hint, and error linkage.
 */
export function Input({
  id,
  label,
  hint,
  error,
  required = false,
  as = 'input',
  endAdornment = null,
  className = '',
  containerClassName = '',
  children,
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  const baseControlClasses = [
    'w-full min-h-11 rounded-control border bg-surface px-3.5 py-2.5 text-base text-text',
    'placeholder:text-text-muted/80 transition-colors duration-150 motion-reduce:transition-none',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-bg',
    'disabled:opacity-60 disabled:cursor-not-allowed',
    error ? 'border-danger' : 'border-border hover:border-text-muted',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={['flex flex-col gap-1.5', containerClassName].filter(Boolean).join(' ')}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-semibold text-text">
          {label}
          {required && (
            <span className="ml-1 text-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      {as === 'textarea' ? (
        <textarea
          id={inputId}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={baseControlClasses}
          {...props}
        />
      ) : as === 'select' ? (
        <select
          id={inputId}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={baseControlClasses}
          {...props}
        >
          {children}
        </select>
      ) : (
        <div className={endAdornment ? 'relative flex items-center' : undefined}>
          <input
            id={inputId}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={[baseControlClasses, endAdornment ? 'pr-12' : ''].filter(Boolean).join(' ')}
            {...props}
          />
          {endAdornment && (
            <div className="absolute right-1 flex items-center">{endAdornment}</div>
          )}
        </div>
      )}

      {hint && (
        <p id={hintId} className="text-sm text-text-muted m-0">
          {hint}
        </p>
      )}

      {error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-danger m-0">
          {error}
        </p>
      )}
    </div>
  );
}

export default Input;
