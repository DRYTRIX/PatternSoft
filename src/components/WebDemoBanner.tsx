import { useState } from 'react'
import { Button } from '../ui/Button'
import { isTauri } from '../services/repository'
import { useInstallPrompt } from '../services/offline'
import { t } from '../i18n'

const RELEASES_URL = 'https://github.com/DRYTRIX/PatternSoft/releases/latest'
const DISMISSED_KEY = 'patternsoft-web-demo-banner-dismissed'

/** True in the build published to GitHub Pages as the browser demo (VITE_WEB_DEMO=1). */
export function isWebDemo(): boolean {
  return import.meta.env.VITE_WEB_DEMO === '1' && !isTauri()
}

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Shown in the browser demo only: says that work is kept in this browser and points to the
 * desktop app. Hidden for the rest of the visit once closed, and shown again on the next visit.
 */
export function WebDemoBanner() {
  const [dismissed, setDismissed] = useState(wasDismissed)
  const { canInstall, install } = useInstallPrompt()
  if (!isWebDemo() || dismissed) return null
  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Private browsing without storage: it just shows again on reload.
    }
    setDismissed(true)
  }
  return (
    <div
      className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[90] panel-chrome flex flex-wrap items-center"
      role="status"
      style={{
        maxWidth: 'min(640px, calc(100vw - 32px))',
        gap: 'var(--space-3)',
        background: 'var(--color-surface)',
        borderRadius: 'var(--panel-radius)',
        boxShadow: 'var(--shadow-lg)',
        padding: 'var(--space-3) var(--space-4)',
      }}
    >
      <p className="text-small flex-1" style={{ color: 'var(--color-text)', minWidth: 220 }}>
        <span className="font-semibold">{t('You are trying PatternSoft in your browser.')}</span>{' '}
        <span style={{ color: 'var(--color-text-muted)' }}>
          {t('Your patterns are kept in this browser only. The free desktop app saves to files and works offline.')}
        </span>
      </p>
      <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
        <a
          href={RELEASES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-outline text-small font-semibold"
          style={{ color: 'var(--color-accent)' }}
        >
          {t('Download the app')}
        </a>
        {canInstall && (
          <Button size="sm" variant="secondary" title={t('Adds PatternSoft to your apps. It then opens without an internet connection.')} onClick={() => void install()}>
            {t('Install in browser')}
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={dismiss}>
          {t('Close')}
        </Button>
      </div>
    </div>
  )
}
