import { useEffect, useMemo, useState } from 'react'
import { DialogShell } from './DialogShell'
import { PatternPreview } from './PatternPreview'
import { GeneratorFields } from './GeneratorFields'
import { Button } from '../ui/Button'
import { useSettings } from '../context/SettingsContext'
import type { PatternPiece } from '../types/visual'
import { SHAPES, finish, num, type GeneratorKind, type ShapeSpec, type Values } from '../services/generators/catalog'
import { necklineMm, waistSeamMm, type EdgeMeasure } from '../services/patternEdges'
import { getBounds } from '../services/visualEngine'
import { formatLengthMm } from '../utils/units'
import { t as tr } from '../i18n'

export interface AddPieceDialogProps {
  open: boolean
  /** The pattern's pieces, to size waistbands and binding to it. */
  pieces: PatternPiece[]
  onClose: () => void
  /** `sizedTo`: the band's length follows this edge of the pattern (to grade it with the sizes). */
  onAdd: (piece: PatternPiece, sizedTo?: EdgeMeasure) => void
  /** "Draw your own": an empty piece to click points into. */
  onDrawOwn: () => void
}

/** The order shapes are offered in inside a pattern: the everyday additions first. */
const ORDER: GeneratorKind[] = [
  'waistband',
  'biasStrip',
  'patchPocket',
  'pocket',
  'kangarooPocket',
  'cuff',
  'placket',
  'collar',
  'hood',
  'beltLoops',
  'gusset',
  'flounce',
  'sleeve',
  'circleSkirt',
]

const thumbs = new Map<GeneratorKind, PatternPiece>()
function thumbFor(spec: ShapeSpec): PatternPiece | null {
  if (!thumbs.has(spec.kind)) {
    try {
      thumbs.set(spec.kind, spec.build({ ...spec.defaults, ...spec.thumb, seam: 0 }, spec.label))
    } catch {
      return null
    }
  }
  return thumbs.get(spec.kind) ?? null
}

interface Suggestion {
  values: Values
  note: string
  /** A band whose length follows this edge (graded with the sizes). */
  sizedTo?: EdgeMeasure
}

/** Defaults worked out from this pattern: a waistband as long as its waist seam, binding for its neckline. */
function suggestFor(kind: GeneratorKind, pieces: PatternPiece[], fmt: (mm: number) => string): Suggestion | null {
  if (kind === 'waistband' || kind === 'circleSkirt') {
    const waist = waistSeamMm(pieces)
    if (waist == null) return null
    if (kind === 'waistband') {
      return { values: { length: Math.round(waist + 30) }, note: tr('Waist seam of this pattern: {0}, plus 3 cm overlap for the button.', fmt(waist)), sizedTo: 'waist' }
    }
    return { values: { waist: Math.round(waist) }, note: tr('Waist of this pattern: {0}.', fmt(waist)) }
  }
  if (kind === 'collar' || kind === 'hood') {
    const neck = necklineMm(pieces)
    if (neck == null) return null
    return { values: { neck: Math.round(neck) }, note: tr('Neckline of this pattern: {0}.', fmt(neck)) }
  }
  if (kind === 'biasStrip') {
    const neck = necklineMm(pieces)
    if (neck == null) return null
    return { values: { length: Math.round(neck + 50) }, note: tr('Neckline of this pattern: {0}, plus 5 cm to finish the ends.', fmt(neck)), sizedTo: 'neckline' }
  }
  return null
}

/** "+ New" in the editor: draw a piece, or add a worked-out shape (waistband, binding, pockets…). */
export function AddPieceDialog({ open, pieces, onClose, onAdd, onDrawOwn }: AddPieceDialogProps) {
  const { settings } = useSettings()
  const units = settings.units
  const fmt = (mm: number) => formatLengthMm(mm, units, units === 'in' ? 2 : 1)
  const shapes = useMemo(() => ORDER.map((k) => SHAPES.find((s) => s.kind === k)).filter((s): s is ShapeSpec => !!s), [])
  const [kind, setKind] = useState<GeneratorKind>('waistband')
  const [values, setValues] = useState<Values>({})
  const [name, setName] = useState('')
  const spec = shapes.find((s) => s.kind === kind) ?? shapes[0]

  const suggestion = useMemo(
    () => (open ? suggestFor(kind, pieces, (mm) => formatLengthMm(mm, units, units === 'in' ? 2 : 1)) : null),
    [open, kind, pieces, units],
  )

  // A fresh set of numbers whenever the shape changes (or the dialog opens), with the pattern's own sizes.
  useEffect(() => {
    if (!open) return
    setValues({ ...spec.defaults, cut: spec.cut, ...(suggestion?.values ?? {}) })
    setName('')
  }, [open, spec, suggestion])

  const piece = useMemo((): PatternPiece | null => {
    if (!Object.keys(values).length) return null
    try {
      const built = spec.build(values, name.trim() || spec.label)
      const cut = spec.cut === 0 ? (built.cutCount ?? 1) : Math.max(1, Math.round(num(values, 'cut')))
      return finish(built, cut, num(values, 'seam'))
    } catch {
      return null
    }
  }, [spec, values, name])

  if (!open) return null
  const size = piece
    ? (() => {
        const b = getBounds(piece)
        return `${fmt(b.maxX - b.minX)} × ${fmt(b.maxY - b.minY)}`
      })()
    : null

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-5xl"
      titleId="add-piece-title"
      header={
        <div className="min-w-0">
          <h3 id="add-piece-title" className="text-panel-title">
            {tr('Add a piece')}
          </h3>
          <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
            {tr('A waistband, binding or pocket worked out from a few numbers, or draw your own.')}
          </p>
        </div>
      }
    >
      <div className="grid lg:grid-cols-[200px_minmax(0,1fr)_minmax(0,1fr)]" style={{ gap: 'var(--space-4)' }}>
        <div className="flex flex-col" role="radiogroup" aria-label={tr('Kind of piece')} style={{ gap: 6 }}>
          {shapes.map((s) => {
            const active = s.kind === kind
            const t = thumbFor(s)
            return (
              <button
                key={s.kind}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setKind(s.kind)}
                className="flex items-center text-left focus-outline"
                style={{
                  gap: 'var(--space-2)',
                  padding: '4px 8px 4px 4px',
                  borderRadius: 'var(--input-radius)',
                  border: `1px solid ${active ? 'var(--color-accent)' : 'var(--color-border-subtle)'}`,
                  background: active ? 'var(--color-accent-subtle)' : 'var(--color-surface)',
                }}
              >
                {t && <PatternPreview pieces={[t]} detailed={false} style={{ width: 32, height: 32, flex: 'none' }} label="" />}
                <span className="text-small font-medium" style={{ color: 'var(--color-text)' }}>
                  {s.label}
                </span>
              </button>
            )
          })}
          <button
            type="button"
            className="flex items-center text-left focus-outline text-small"
            style={{ gap: 'var(--space-2)', padding: '8px', borderRadius: 'var(--input-radius)', border: '1px dashed var(--color-border)', color: 'var(--color-text)' }}
            onClick={() => {
              onDrawOwn()
              onClose()
            }}
          >
            {tr('✎ Draw your own…')}
          </button>
        </div>

        <div className="flex flex-col overflow-y-auto" style={{ gap: 'var(--space-3)', maxHeight: 'min(60vh, 520px)', paddingRight: 4 }}>
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            {spec.description}
          </p>
          {suggestion && (
            <p className="text-xs" style={{ color: 'var(--color-accent)', fontWeight: 500 }}>
              {suggestion.note}
            </p>
          )}
          {Object.keys(values).length > 0 && (
            <GeneratorFields
              spec={spec}
              values={values}
              piece={piece}
              units={units}
              idPrefix="add"
              onChange={(k, v) => setValues((prev) => ({ ...prev, [k]: v }))}
            />
          )}
          <label className="block text-small">
            <span className="block font-medium mb-1" style={{ color: 'var(--color-text)' }}>
              {tr('Name')}
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-base px-3 py-2 text-small w-full focus-outline"
              placeholder={spec.label}
              aria-label={tr('Piece name')}
            />
          </label>
        </div>

        <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
          <div
            className="paper-grid"
            style={{ height: 'min(50vh, 380px)', borderRadius: 'var(--input-radius)', border: '1px solid var(--color-border-subtle)', overflow: 'hidden' }}
          >
            {piece ? (
              <PatternPreview pieces={[piece]} style={{ width: '100%', height: '100%', display: 'block' }} label={tr('{0} preview', spec.label)} />
            ) : (
              <div className="h-full grid place-items-center text-small" style={{ color: 'var(--color-error)' }}>
                {tr('These numbers don’t make a shape.')}
              </div>
            )}
          </div>
          {size && (
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {tr('{0} without seam allowance', size)}
            </p>
          )}
        </div>
      </div>
      <div className="flex justify-end flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-5)' }}>
        <Button variant="secondary" onClick={onClose}>
          {tr('Cancel')}
        </Button>
        <Button
          variant="primary"
          disabled={!piece}
          onClick={() => {
            if (!piece) return
            onAdd(piece, suggestion?.sizedTo)
            onClose()
          }}
        >
          {tr('Add to pattern')}
        </Button>
      </div>
    </DialogShell>
  )
}
