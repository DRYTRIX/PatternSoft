import type { PatternPiece } from '../types/visual'
import type { Units } from '../context/SettingsContext'
import { LengthInput } from '../ui/LengthInput'
import { num, type ShapeSpec, type Values } from '../services/generators/catalog'
import { t } from '../i18n'

/** The number fields of a shape from the generator catalogue, plus "Cut". */
export function GeneratorFields({
  spec,
  values: v,
  piece,
  units,
  onChange: set,
  idPrefix = 'gen',
}: {
  spec: ShapeSpec
  values: Values
  piece: PatternPiece | null
  units: Units
  onChange: (key: string, value: number | string) => void
  idPrefix?: string
}) {
  return (
    <>
    {spec.fields.map((f) => (
      <div key={f.key}>
        <label className="flex items-center justify-between text-small" style={{ gap: 'var(--space-2)' }} htmlFor={`${idPrefix}-${f.key}`}>
          <span className="font-medium" style={{ color: 'var(--color-text)' }}>
            {f.label}
          </span>
          {f.kind === 'length' && (
            <LengthInput
              id={`${idPrefix}-${f.key}`}
              valueMm={num(v, f.key)}
              units={units}
              minMm={f.minMm ?? 0}
              width={140}
              ariaLabel={f.label}
              onCommit={(mm) => set(f.key, mm)}
            />
          )}
          {f.kind === 'angle' && (
            <span className="flex items-center" style={{ gap: 4 }}>
              <input
                id={`${idPrefix}-${f.key}`}
                type="number"
                min={1}
                max={360}
                className="input-base px-2 py-1 text-small font-mono focus-outline"
                style={{ width: 90 }}
                value={num(v, f.key)}
                onChange={(e) => set(f.key, Math.max(1, Math.min(360, Number(e.target.value) || 1)))}
              />
              °
            </span>
          )}
        </label>
        {f.kind === 'choice' && (
          <div className="flex flex-wrap" style={{ gap: 6, marginTop: 6 }} role="radiogroup" aria-label={f.label}>
            {f.options!.map((o) => (
              <button key={o.value} type="button" className="toggle-chip" role="radio" aria-checked={v[f.key] === o.value} aria-pressed={v[f.key] === o.value} onClick={() => set(f.key, o.value)}>
                {o.label}
              </button>
            ))}
          </div>
        )}
        {f.hint && (
          <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 4 }}>
            {f.hint}
          </p>
        )}
      </div>
    ))}
    {spec.cut === 0 ? (
      <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
        {spec.kind !== 'circleSkirt'
          ? t('Cut {0}', piece?.cutCount ?? 1)
          : piece && (piece.cutCount ?? 1) > 1
            ? t('Cut {0}: too full for one piece of fabric, so it is two panels joined at the side seams.', piece.cutCount)
            : t('Cut 1, with a seam at the centre back for the zip.')}
      </p>
    ) : (
    <label className="flex items-center justify-between text-small" style={{ gap: 'var(--space-2)' }}>
      <span className="font-medium" style={{ color: 'var(--color-text)' }}>
        {t('Cut')}
      </span>
      <input
        type="number"
        min={1}
        className="input-base px-2 py-1 text-small font-mono focus-outline"
        style={{ width: 90 }}
        value={num(v, 'cut')}
        onChange={(e) => set('cut', Math.max(1, Math.round(Number(e.target.value) || 1)))}
        aria-label={t('How many to cut')}
      />
    </label>
    )}
    </>
  )
}
