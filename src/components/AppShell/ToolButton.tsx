import type { ReactNode } from 'react'

export interface ToolButtonProps {
  /** Icon element (e.g. 20px SVG) */
  icon: ReactNode
  /** Button label (e.g. "Select") */
  label: string
  /** Optional keyboard shortcut for tooltip, e.g. "V" → "Select (V)". Ignored if title is set. */
  shortcut?: string
  /** Optional full tooltip text; when set, overrides the default "Label (Shortcut)" */
  title?: string
  /** Whether the tool is currently active (aria-pressed, accent styling) */
  pressed?: boolean
  onClick: () => void
  /** Optional variant: 'vertical' (left panel stack) or 'horizontal' (toolstrip) */
  variant?: 'vertical' | 'horizontal'
  /** Optional id for aria */
  id?: string
}

/**
 * Shared tool button for EditorShell's ToolRail and the editor toolstrip.
 * Uses design tokens: --color-accent-subtle (active), --color-accent, .btn-tool.
 */
export function ToolButton({
  icon,
  label,
  shortcut,
  title: titleOverride,
  pressed = false,
  onClick,
  variant = 'vertical',
  id,
}: ToolButtonProps) {
  const title = titleOverride ?? (shortcut ? `${label} (${shortcut})` : label)
  const isHorizontal = variant === 'horizontal'

  return (
    <button
      id={id}
      type="button"
      role="button"
      aria-pressed={pressed}
      title={title}
      className={`btn-tool flex items-center text-left focus-outline ${isHorizontal ? 'btn-tool-horizontal' : 'w-full'}`}
      style={{ gap: 'var(--space-2)' }}
      onClick={onClick}
    >
      <span className="btn-tool-icon" aria-hidden>
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </button>
  )
}
