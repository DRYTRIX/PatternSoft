import { Button } from '../ui/Button'
import { useSettings } from '../context/SettingsContext'
import { isTauri } from '../services/repository'
import { openPatternSoftUrl } from '../services/updates'
import { t } from '../i18n'

const PRIVACY_URL = 'https://github.com/DRYTRIX/PatternSoft/blob/main/docs/privacy.md'

/**
 * Shown once on the first start of the desktop app, before anything is sent: says what the
 * anonymous census and the update check share, and lets the user turn either off. The web build
 * sends nothing, so it never shows this.
 */
export function PrivacyNotice() {
  const { settings, updateSettings } = useSettings()
  if (!isTauri() || settings.privacyNoticeSeen) return null
  return (
    <div
      className="fixed bottom-10 left-6 z-[90] panel-chrome"
      role="dialog"
      aria-labelledby="privacy-notice-title"
      style={{
        width: 380,
        background: 'var(--color-surface)',
        borderRadius: 'var(--panel-radius)',
        boxShadow: 'var(--shadow-lg)',
        padding: 'var(--space-4)',
      }}
    >
      <p id="privacy-notice-title" className="font-semibold text-small" style={{ color: 'var(--color-text)' }}>
        {t('Your patterns stay on this computer')}
      </p>
      <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-1)' }}>
        {t('To see how PatternSoft is used, the app sends anonymous usage statistics once a day: a random install number, the version, your system and which tools you used. The server also notes your country, not your IP address. Never your patterns, measurements, names or files. It also looks on GitHub for new versions. You can turn both off here or later in Settings.')}{' '}
        <a
          href={PRIVACY_URL}
          className="focus-outline"
          style={{ color: 'var(--color-accent)' }}
          onClick={(e) => {
            e.preventDefault()
            void openPatternSoftUrl(PRIVACY_URL)
          }}
        >
          {t('Exactly what is sent')}
        </a>
      </p>
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
        <Button size="sm" variant="primary" onClick={() => updateSettings({ privacyNoticeSeen: true })}>
          {t('OK')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => updateSettings({ privacyNoticeSeen: true, shareUsageStats: false })}>
          {t("Don't share statistics")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => updateSettings({ privacyNoticeSeen: true, shareUsageStats: false, checkForUpdates: false })}
        >
          {t('Turn both off')}
        </Button>
      </div>
    </div>
  )
}
