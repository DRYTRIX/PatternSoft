import type { ButtonHTMLAttributes, ReactNode } from 'react'

export interface TabButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style'> {
  active: boolean
  children: ReactNode
  /** Heavier weight for section-navigation tabs (e.g. HelpContent); toolbar toggles leave this off. */
  bold?: boolean
}

/**
 * Underline-style tab/toggle button: an accent bottom border when active, transparent otherwise.
 * Shared by HelpContent's section tabs and VisualView's Snap/Snap pts/Dimensions toggles — both
 * sit on a 1px container border, hence the -mb-px so the 2px active underline overlaps it exactly.
 */
export function TabButton({ active, children, bold, ...rest }: TabButtonProps) {
  return (
    <button
      type="button"
      className={`px-3 py-2 text-small border-b-2 -mb-px transition-colors focus-outline${bold ? ' font-medium' : ''}`}
      style={{
        borderColor: active ? 'var(--color-accent)' : 'transparent',
        color: active ? 'var(--color-accent)' : 'var(--color-text-muted)',
      }}
      {...rest}
    >
      {children}
    </button>
  )
}
