import { useSettings } from '../context/SettingsContext'
import { DialogShell } from './DialogShell'

export type NewDocumentType = 'visual' | 'parametric' | 'formula' | 'generator' | 'block'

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
      <p className="text-small" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}>
        Choose the type of pattern or draft to create.
      </p>
      <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
        <button
          type="button"
          className="w-full text-left rounded border-2 transition-colors focus-outline"
          style={{
            padding: 'var(--space-3) var(--space-4)',
            borderColor: 'var(--color-border-subtle)',
            background: 'var(--color-panel)',
            color: 'var(--color-text)',
            borderRadius: 'var(--input-radius)',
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
          className="w-full text-left rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
          style={{
            padding: 'var(--space-3) var(--space-4)',
            borderColor: 'var(--color-border-subtle)',
            background: 'var(--color-panel)',
            color: 'var(--color-text)',
            borderRadius: 'var(--input-radius)',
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
            className="w-full text-left rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
            style={{
              padding: 'var(--space-3) var(--space-4)',
              borderColor: 'var(--color-border-subtle)',
              background: 'var(--color-panel)',
              color: 'var(--color-text)',
              borderRadius: 'var(--input-radius)',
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
          className="w-full text-left rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
          style={{
            padding: 'var(--space-3) var(--space-4)',
            borderColor: 'var(--color-border-subtle)',
            background: 'var(--color-panel)',
            color: 'var(--color-text)',
            borderRadius: 'var(--input-radius)',
          }}
          onClick={() => onPick('generator')}
        >
          <span className="font-medium block">Generator</span>
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Flounce, circle skirt, and other parametric shapes.
          </span>
        </button>
        <button
          type="button"
          className="w-full text-left rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
          style={{
            padding: 'var(--space-3) var(--space-4)',
            borderColor: 'var(--color-border-subtle)',
            background: 'var(--color-panel)',
            color: 'var(--color-text)',
            borderRadius: 'var(--input-radius)',
          }}
          onClick={() => onPick('block')}
        >
          <span className="font-medium block">From block</span>
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Start from a base block (bodice, skirt, sleeve) and adjust key measurements.
          </span>
        </button>
      </div>
    </DialogShell>
  )
}
