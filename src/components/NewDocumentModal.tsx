import { useSettings } from '../context/SettingsContext'
import { DialogShell } from './DialogShell'

export type NewDocumentType = 'visual' | 'parametric' | 'formula' | 'generator'

export function NewDocumentModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (type: NewDocumentType) => void
}) {
  const { settings } = useSettings()
  const showFormula = settings.expertMode

  if (!open) return null

  return (
    <DialogShell open={open} onClose={onClose} header="New document" maxWidth="max-w-md">
      <p className="text-small mb-4" style={{ color: 'var(--color-text-muted)' }}>
        Choose the type of pattern or draft to create.
      </p>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          className="w-full text-left px-4 py-3 rounded border-2 transition-colors focus-outline"
          style={{
            borderColor: 'var(--color-border-subtle)',
            background: 'var(--color-panel)',
            color: 'var(--color-text)',
          }}
          onClick={() => onPick('visual')}
        >
          <span className="font-medium block">Visual pattern</span>
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Draw pieces with points and curves; start blank or from a template.
          </span>
        </button>
        <button
          type="button"
          className="w-full text-left px-4 py-3 rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
          style={{
            borderColor: 'var(--color-border-subtle)',
            background: 'var(--color-panel)',
            color: 'var(--color-text)',
          }}
          onClick={() => onPick('parametric')}
        >
          <span className="font-medium block">Parametric pattern</span>
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Measurement-based drafts; pick a design and set measurements.
          </span>
        </button>
        {showFormula && (
          <button
            type="button"
            className="w-full text-left px-4 py-3 rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
            style={{
              borderColor: 'var(--color-border-subtle)',
              background: 'var(--color-panel)',
              color: 'var(--color-text)',
            }}
            onClick={() => onPick('formula')}
          >
            <span className="font-medium block">Formula draft (beta)</span>
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Draft from measurement formulas.
            </span>
          </button>
        )}
        <button
          type="button"
          className="w-full text-left px-4 py-3 rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
          style={{
            borderColor: 'var(--color-border-subtle)',
            background: 'var(--color-panel)',
            color: 'var(--color-text)',
          }}
          onClick={() => onPick('generator')}
        >
          <span className="font-medium block">Generator</span>
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Flounce, circle skirt, and other parametric shapes.
          </span>
        </button>
      </div>
    </DialogShell>
  )
}
