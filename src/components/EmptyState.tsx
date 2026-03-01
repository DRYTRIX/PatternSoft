import type { ReactNode } from 'react'

export interface EmptyStateProps {
  /** Short heading or primary message */
  title: string
  /** Optional secondary description */
  description?: string
  /** Optional icon (e.g. SVG) */
  icon?: ReactNode
  /** Optional primary action */
  action?: { label: string; onClick: () => void }
  /** Optional secondary action */
  secondaryAction?: { label: string; onClick: () => void }
  /** Compact variant for inline use (e.g. panel) */
  compact?: boolean
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  secondaryAction,
  compact = false,
}: EmptyStateProps) {
  if (compact) {
    return (
      <div
        className="flex flex-col items-center text-center"
        style={{ gap: 'var(--space-2)', padding: 'var(--space-3)' }}
      >
        {icon && <span style={{ color: 'var(--color-text-muted)' }}>{icon}</span>}
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          {title}
        </p>
        {(action ?? secondaryAction) && (
          <div className="flex flex-wrap justify-center" style={{ gap: 'var(--space-2)' }}>
            {action && (
              <button type="button" className="btn-primary px-3 py-1.5 text-small" onClick={action.onClick}>
                {action.label}
              </button>
            )}
            {secondaryAction && (
              <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={secondaryAction.onClick}>
                {secondaryAction.label}
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className="flex flex-col items-center justify-center text-center"
      style={{
        gap: 'var(--space-4)',
        padding: 'var(--space-6)',
        minHeight: 280,
      }}
    >
      {icon && <span style={{ color: 'var(--color-text-muted)' }}>{icon}</span>}
      <h2 className="text-panel-title" style={{ color: 'var(--color-text)' }}>
        {title}
      </h2>
      {description && (
        <p className="text-body max-w-sm" style={{ color: 'var(--color-text-muted)' }}>
          {description}
        </p>
      )}
      {(action ?? secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center" style={{ gap: 'var(--space-3)' }}>
          {action && (
            <button type="button" className="btn-primary px-4 py-2 text-small" onClick={action.onClick}>
              {action.label}
            </button>
          )}
          {secondaryAction && (
            <button type="button" className="btn-secondary px-4 py-2 text-small" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
