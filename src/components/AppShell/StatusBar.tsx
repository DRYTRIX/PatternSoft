import { useAppLayout } from '../../context/AppLayoutContext'
import { useStatusBarState } from '../../context/StatusBarContext'
import { useSettings } from '../../context/SettingsContext'
import { formatLengthMm } from '../../utils/units'

export function StatusBar() {
  const { activeDocument } = useAppLayout()
  const status = useStatusBarState()
  const { settings } = useSettings()

  const rightContent =
    activeDocument?.type === 'visual' && status.visual
      ? `${status.visual.toolName ? `Tool: ${status.visual.toolName}  |  ` : ''}X: ${formatLengthMm(status.visual.x, settings.units)}  Y: ${formatLengthMm(status.visual.y, settings.units)}  |  Zoom: ${Math.round(status.visual.zoom)}%  |  Snap: ${status.visual.snap ? 'On' : 'Off'}${status.visual.activeMeasurement ? `  |  Measure: ${status.visual.activeMeasurement}` : ''}`
      : activeDocument?.type === 'parametric'
        ? `${activeDocument.name}  |  Parametric`
        : 'Repository  |  Open a pattern to edit'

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
      <span className="font-mono">
        {rightContent}
      </span>
    </footer>
  )
}
