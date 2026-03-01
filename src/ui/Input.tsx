import type { InputHTMLAttributes } from 'react'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  /** Error state */
  error?: boolean
  /** Full width */
  fullWidth?: boolean
}

export function Input({
  error,
  fullWidth,
  style,
  ...rest
}: InputProps) {
  const base =
    'h-[var(--input-height)] px-3 rounded-[var(--input-radius)] border bg-[var(--color-surface)] text-[var(--color-text)] text-[var(--text-sm)] transition-colors placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-accent)] focus:ring-1 focus:ring-[var(--color-accent)] disabled:opacity-60 disabled:cursor-not-allowed'
  const border = error
    ? 'border-[var(--color-error)]'
    : 'border-[var(--color-gray-300)] dark:border-[var(--color-border)]'
  const width = fullWidth ? 'w-full' : ''

  return (
    <input
      className={[base, border, width].filter(Boolean).join(' ')}
      style={style}
      {...rest}
    />
  )
}
