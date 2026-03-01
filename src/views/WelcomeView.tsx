import { useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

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
  const { t } = useTranslation()
  return (
    <div
      className="flex flex-col items-center justify-center text-center max-w-lg mx-auto"
      style={{ gap: 'var(--space-6)', padding: 'var(--space-6)', minHeight: 320 }}
    >
      <h2 className="text-panel-title" style={{ color: 'var(--color-text)', fontSize: 'var(--text-lg)' }}>
        {t('welcome.title')}
      </h2>
      <p className="text-body" style={{ color: 'var(--color-text-muted)' }}>
        {t('welcome.subtitle')}
      </p>
      <div className="flex flex-col w-full" style={{ gap: 'var(--space-3)' }}>
        <button
          type="button"
          className="btn-primary w-full px-4 py-3 text-small font-medium focus-outline"
          aria-label={t('welcome.createFirst')}
          onClick={() => {
            onDismiss()
            onCreateFirstPattern()
          }}
        >
          {t('welcome.createFirst')}
        </button>
        <button
          type="button"
          className="btn-secondary w-full px-4 py-3 text-small focus-outline"
          aria-label={t('welcome.openProjects')}
          onClick={() => {
            onDismiss()
            onOpenProjects()
          }}
        >
          {t('welcome.openProjects')}
        </button>
        {onTrySample && (
          <button
            type="button"
            className="btn-secondary w-full px-4 py-3 text-small focus-outline"
            aria-label={t('welcome.trySample')}
            onClick={() => {
              onDismiss()
              onTrySample()
            }}
          >
            {t('welcome.trySample')}
          </button>
        )}
      </div>
    </div>
  )
}

