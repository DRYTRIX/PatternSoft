import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type IconButtonVariant = 'primary' | 'secondary' | 'ghost'
export type IconButtonSize = 'sm' | 'md' | 'lg'

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  variant?: IconButtonVariant
  size?: IconButtonSize
  /** Icon (e.g. 16px or 20px SVG) */
  icon: ReactNode
  /** Accessible label (required for a11y) */
  'aria-label': string
  /** Optional tooltip text (same as aria-label if not set) */
  title?: string
}

const variantClass: Record<IconButtonVariant, string> = {
  primary: 'bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)]',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10',
  ghost:
    'bg-transparent text-[var(--color-text-muted)] hover:bg-[var(--color-gray-200)] hover:text-[var(--color-text)] dark:hover:bg-white/10',
}

const sizeClass: Record<IconButtonSize, string> = {
  sm: 'w-7 h-7',
  md: 'w-9 h-9',
  lg: 'w-10 h-10',
}

export function IconButton({
  variant = 'ghost',
  size = 'md',
  icon,
  title,
  'aria-label': ariaLabel,
  ...rest
}: IconButtonProps) {
  const base =
    'inline-flex items-center justify-center shrink-0 rounded-[var(--radius-sm)] transition-colors focus-visible:outline focus-visible:outline-[length:var(--focus-ring-width)] focus-visible:outline-[var(--color-focus-ring)] focus-visible:outline-offset-[var(--focus-ring-offset)] disabled:opacity-60 disabled:cursor-not-allowed'
  const classes = [base, variantClass[variant], sizeClass[size]].join(' ')

  return (
    <button
      type="button"
      className={classes}
      title={title ?? ariaLabel}
      aria-label={ariaLabel}
      {...rest}
    >
      <span className="inline-flex items-center justify-center [&>svg]:w-[1em] [&>svg]:h-[1em]" aria-hidden>
        {icon}
      </span>
    </button>
  )
}
