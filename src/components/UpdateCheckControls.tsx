import type { ReactNode } from 'react'
import { useSettings } from '../context/SettingsContext'
import { Button } from '../ui/Button'
import { checkForUpdates, openUpdateDialog, useUpdateState } from '../services/updates'
import { t } from '../i18n'

function lastChecked(ts: number | null): string {
  if (!ts) return ''
  const d = new Date(ts)
  const sameDay = new Date().toDateString() === d.toDateString()
  return sameDay
    ? t('today at {0}', d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
}

/** Settings → About: the automatic-check switch, "Check now", and what the last check found. */
export function UpdateCheckControls() {
  const { settings, updateSettings } = useSettings()
  const s = useUpdateState()
  const checking = s.status === 'checking'

  let status: ReactNode = null
  if (checking) {
    status = 'Checking…'
  } else if (s.status === 'error') {
    status = <span style={{ color: 'var(--color-error)' }}>{t("Couldn't check for updates ({0}). Check your internet connection and try again.", s.error)}</span>
  } else if (s.info) {
    status = (
      <>
        <span style={{ color: 'var(--color-text)' }}>{t('Version {0} is available.', s.info.latest.version)}</span>{' '}
        <button
          type="button"
          className="focus-outline rounded"
          style={{ color: 'var(--color-accent)', textDecoration: 'underline', textUnderlineOffset: 2 }}
          onClick={() => openUpdateDialog()}
        >
          {t("See what's new")}
        </button>
      </>
    )
  } else if (s.status === 'current') {
    status = <>{t('You have the latest version')}{s.lastCheckedAt ? t(' (checked {0})', lastChecked(s.lastCheckedAt)) : ''}.</>
  }

  return (
    <div style={{ marginTop: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
        <Button size="sm" variant="secondary" disabled={checking} onClick={() => void checkForUpdates({ manual: true })}>
          {checking ? t('Checking…') : t('Check for updates')}
        </Button>
        <span className="text-small" role="status" aria-live="polite">
          {status}
        </span>
      </div>
      <label className="flex items-start text-small cursor-pointer" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
        <input
          type="checkbox"
          className="checkbox-ds"
          style={{ marginTop: 2 }}
          checked={settings.checkForUpdates}
          onChange={(e) => updateSettings({ checkForUpdates: e.target.checked })}
          aria-label={t('Check for new versions automatically')}
        />
        <span>
          <span style={{ color: 'var(--color-text)' }}>{t('Check for new versions automatically')}</span>
          <span className="block" style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-1)' }}>
            {t('Once a day PatternSoft looks at its public release page on GitHub and tells you when a new version is out. Nothing about you or your patterns is sent, and nothing installs without you.')}
          </span>
        </span>
      </label>
    </div>
  )
}
