import { useAppLayout } from '../../context/AppLayoutContext'
import { useStatusBarState } from '../../context/StatusBarContext'
import { useSettings } from '../../context/SettingsContext'
import { formatLengthMm } from '../../utils/units'
import { t } from '../../i18n'

export function StatusBar() {
  const { activeDocument } = useAppLayout()
  const status = useStatusBarState()
  const { settings } = useSettings()

  const isVisual = activeDocument?.type === 'visual' && status.visual
  const snapLabel = status.visual?.snap ? 'On' : 'Off'

  const rightContent =
    isVisual
      ? `${status.visual!.toolName ? `Tool: ${status.visual!.toolName}  |  ` : ''}X: ${formatLengthMm(status.visual!.x, settings.units)}  Y: ${formatLengthMm(status.visual!.y, settings.units)}  |  Zoom: ${Math.round(status.visual!.zoom)}%${status.visual!.activeMeasurement ? `  |  Measure: ${status.visual!.activeMeasurement}` : ''}`
      : ''

  return (
    <footer
      className="flex items-center gap-4 h-8 px-4 shrink-0 text-small"
      style={{
        background: 'var(--color-panel)',
        borderTop: '1px solid var(--color-border)',
        color: 'var(--color-text-muted)',
      }}
      role="status"
    >
      <span className="min-w-0 truncate" aria-live="polite" aria-atomic="true">
        {status.message ?? ''}
      </span>
      <span className="flex-1" />
      {isVisual && (
        <>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('patternsoft-toggle-snap'))}
            className="font-mono px-2 py-0.5 rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus:outline focus-visible:ring-2 focus-visible:ring-[var(--color-focus-ring)]"
            title={t('Snap to the grid lines (click to turn on or off)')}
            aria-label={t('Grid snap: {0} (click to toggle)', snapLabel)}
          >
            {t('Grid snap: {0}', snapLabel)}
          </button>
          <span className="font-mono" aria-hidden>  |  </span>
        </>
      )}
      <span className="font-mono">
        {rightContent}
      </span>
    </footer>
  )
}
