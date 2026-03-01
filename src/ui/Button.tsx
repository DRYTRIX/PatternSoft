import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  variant?: ButtonVariant
  size?: ButtonSize
  children: ReactNode
  /** Optional icon before label */
  leftIcon?: ReactNode
  /** Optional icon after label */
  rightIcon?: ReactNode
  /** Full width */
  fullWidth?: boolean
}

const variantClass: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)]',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10',
  ghost:
    'bg-transparent text-[var(--color-text)] hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10',
  destructive:
    'bg-[var(--color-surface)] text-[var(--color-error)] border border-[var(--color-error)] hover:bg-[var(--color-error)]/10',
}

const sizeClass: Record<ButtonSize, string> = {
  sm: 'h-[var(--button-height-sm)] px-2 text-[var(--text-xs)]',
  md: 'h-[var(--button-height-md)] px-3 text-[var(--text-sm)]',
  lg: 'h-[var(--button-height-lg)] px-4 text-[var(--text-base)]',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  leftIcon,
  rightIcon,
  fullWidth,
  disabled,
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-[var(--input-radius)] font-medium transition-colors focus-visible:outline focus-visible:outline-[length:var(--focus-ring-width)] focus-visible:outline-[var(--color-focus-ring)] focus-visible:outline-offset-[var(--focus-ring-offset)] disabled:opacity-60 disabled:cursor-not-allowed'
  const classes = [
    base,
    variantClass[variant],
    sizeClass[size],
    fullWidth ? 'w-full' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button type="button" className={classes} disabled={disabled} {...rest}>
      {leftIcon && <span className="inline-flex shrink-0" aria-hidden>{leftIcon}</span>}
      {children}
      {rightIcon && <span className="inline-flex shrink-0" aria-hidden>{rightIcon}</span>}
    </button>
  )
}
