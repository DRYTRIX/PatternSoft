import { useState, useCallback } from 'react'

const WELCOME_DISMISSED_KEY = 'patternsoft-welcome-dismissed'

function getWelcomeDismissed(): boolean {
  try {
    return localStorage.getItem(WELCOME_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

function setWelcomeDismissed(): void {
  try {
    localStorage.setItem(WELCOME_DISMISSED_KEY, '1')
  } catch {
    // ignore
  }
}

export function useWelcomeDismissed(): [boolean, () => void] {
  const [dismissed, setDismissed] = useState(getWelcomeDismissed)
  const dismiss = useCallback(() => {
    setWelcomeDismissed()
    setDismissed(true)
  }, [])
  return [dismissed, dismiss]
}

export function WelcomeView({
  onDismiss,
  onCreateFirstPattern,
  onOpenProjects,
  onTrySample,
}: {
  onDismiss: () => void
  onCreateFirstPattern: () => void
  onOpenProjects: () => void
  onTrySample?: () => void
}) {
  return (
    <div
      className="flex flex-col items-center justify-center text-center max-w-lg mx-auto"
      style={{ gap: 'var(--space-6)', padding: 'var(--space-6)', minHeight: 320 }}
    >
      <h2 className="text-panel-title" style={{ color: 'var(--color-text)', fontSize: 'var(--text-lg)' }}>
        Welcome to PatternSoft
      </h2>
      <p className="text-body" style={{ color: 'var(--color-text-muted)' }}>
        Draft patterns visually or from measurement formulas, grade them across sizes, and export
        files a cutting room can actually use — all stored locally, no account required.
      </p>
      <div className="flex flex-col w-full" style={{ gap: 'var(--space-3)' }}>
        <button
          type="button"
          className="btn-primary w-full px-4 py-3 text-small font-medium focus-outline"
          aria-label="Create your first pattern"
          onClick={() => {
            onDismiss()
            onCreateFirstPattern()
          }}
        >
          Create your first pattern
        </button>
        <button
          type="button"
          className="btn-secondary w-full px-4 py-3 text-small focus-outline"
          aria-label="Open from Projects"
          onClick={() => {
            onDismiss()
            onOpenProjects()
          }}
        >
          Open from Projects
        </button>
        {onTrySample && (
          <button
            type="button"
            className="btn-secondary w-full px-4 py-3 text-small focus-outline"
            aria-label="Try a sample project"
            onClick={() => {
              onDismiss()
              onTrySample()
            }}
          >
            Try a sample project
          </button>
        )}
      </div>
    </div>
  )
}

