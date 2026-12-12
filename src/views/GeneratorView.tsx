import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PatternPiece, GradingTable } from '../types/visual'
import { generateFlounce } from '../services/generators/flounce'
import { generateCircleSkirt, type CircleSkirtFullness } from '../services/generators/circleSkirt'
import { generateBiasStrip } from '../services/generators/biasStrip'
import { generateWaistband } from '../services/generators/waistband'
import { generateSleeve } from '../services/generators/sleeve'
import { generatePocket } from '../services/generators/pocket'
import { getBounds, interiorLabelPoint } from '../services/visualEngine'
import { SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import { addPattern, type PatternRecord } from '../services/repository'
import { useSave } from '../context/SaveContext'
import { useAppLayout } from '../context/AppLayoutContext'
import { useStatusBarActions } from '../context/StatusBarContext'
import { useSettings } from '../context/SettingsContext'
import { visualThumbnailDataUrl } from '../services/thumbnail'
import { defaultProjectPathForRecord } from '../services/workspace'
import { ExportDialog } from '../components/ExportDialog'
import { PrintPreviewDialog } from '../components/PrintPreviewDialog'
import { PatternPreview } from '../components/PatternPreview'
import { LengthInput } from '../ui/LengthInput'
import { formatLengthMm } from '../utils/units'
import { markUsed } from '../services/census'

export type GeneratorKind = 'flounce' | 'circleSkirt' | 'biasStrip' | 'waistband' | 'sleeve' | 'pocket'

type Values = Record<string, number | string>

interface Field {
  key: string
  label: string
  hint?: string
  kind: 'length' | 'angle' | 'count' | 'choice'
  minMm?: number
  options?: { value: string; label: string }[]
}

interface ShapeSpec {
  kind: GeneratorKind
  label: string
  description: string
  fields: Field[]
  defaults: Values
  /** How many to cut by default; 0 = the shape decides (e.g. circle skirt panels). */
  cut: number
  /** Values for the small picture when the real proportions are too thin to see. */
  thumb?: Values
  build: (v: Values, name: string) => PatternPiece
}

const num = (v: Values, k: string) => Number(v[k]) || 0
const SEAM: Field = { key: 'seam', label: 'Seam allowance', kind: 'length', hint: 'Added around the outline; 0 for none.' }

const SHAPES: ShapeSpec[] = [
  {
    kind: 'circleSkirt',
    label: 'Circle skirt',
    description: 'A skirt cut from a circle: it hangs in soft folds with no darts. Pick how full you want it.',
    fields: [
      { key: 'waist', label: 'Waist', kind: 'length', minMm: 100, hint: 'Around your natural waist. The waist opening is cut to this.' },
      { key: 'length', label: 'Skirt length', kind: 'length', minMm: 50, hint: 'From the waist down to the hem.' },
      {
        key: 'fullness',
        label: 'Fullness',
        kind: 'choice',
        options: [
          { value: 'quarter', label: '¼ circle' },
          { value: 'half', label: '½ circle' },
          { value: 'three-quarter', label: '¾ circle' },
          { value: 'full', label: 'Full circle' },
        ],
        hint: 'A full circle twirls; a quarter circle is a gentle A-line.',
      },
      SEAM,
    ],
    defaults: { waist: 740, length: 550, fullness: 'half', seam: 15 },
    cut: 0,
    build: (v, name) =>
      generateCircleSkirt({
        waistMm: num(v, 'waist'),
        lengthMm: num(v, 'length'),
        fullness: v.fullness as CircleSkirtFullness,
        seamAllowanceMm: num(v, 'seam'),
        name,
      }),
  },
  {
    kind: 'flounce',
    label: 'Flounce',
    description: 'A curved ruffle that ripples when its inner edge is sewn straight: for hems, sleeves and necklines.',
    fields: [
      { key: 'inner', label: 'Inner radius', kind: 'length', minMm: 5, hint: 'Smaller = more ripples. The inner edge is sewn to the garment.' },
      { key: 'outer', label: 'Outer radius', kind: 'length', minMm: 10, hint: 'Inner radius + the flounce depth.' },
      { key: 'sweep', label: 'Sweep angle', kind: 'angle', hint: '360° is a full ring; 180° a half ring.' },
      SEAM,
    ],
    defaults: { inner: 100, outer: 180, sweep: 180, seam: 10 },
    cut: 2,
    build: (v, name) =>
      generateFlounce({
        innerRadius: num(v, 'inner'),
        outerRadius: Math.max(num(v, 'outer'), num(v, 'inner') + 5),
        sweepAngleDeg: Math.max(1, Math.min(360, num(v, 'sweep'))),
        seamAllowanceMm: num(v, 'seam'),
        name,
      }),
  },
  {
    kind: 'waistband',
    label: 'Waistband',
    description: 'A straight band, folded in half lengthwise. Length = your waist + overlap for the closure.',
    fields: [
      { key: 'length', label: 'Length', kind: 'length', minMm: 50, hint: 'Waist measurement plus 3–4 cm for the button overlap.' },
      { key: 'width', label: 'Width (unfolded)', kind: 'length', minMm: 10, hint: 'Twice the finished width.' },
      SEAM,
    ],
    defaults: { length: 780, width: 80, seam: 15 },
    cut: 1,
    thumb: { length: 240, width: 80 },
    build: (v, name) => generateWaistband({ lengthMm: num(v, 'length'), widthMm: num(v, 'width'), seamAllowanceMm: num(v, 'seam'), name }),
  },
  {
    kind: 'biasStrip',
    label: 'Bias strip',
    description: 'A strip cut at 45° for binding necklines, armholes and curved edges.',
    fields: [
      { key: 'length', label: 'Length', kind: 'length', minMm: 50, hint: 'The edge you are binding, plus 5 cm.' },
      { key: 'width', label: 'Width', kind: 'length', minMm: 10, hint: '4× the finished binding width for double-fold binding.' },
      SEAM,
    ],
    defaults: { length: 600, width: 40, seam: 0 },
    cut: 1,
    thumb: { length: 200, width: 70 },
    build: (v, name) => generateBiasStrip({ lengthMm: num(v, 'length'), widthMm: num(v, 'width'), seamAllowanceMm: num(v, 'seam'), name }),
  },
  {
    kind: 'sleeve',
    label: 'Simple sleeve',
    description: 'A straight tapered sleeve for loose tops and dropped shoulders. For a fitted sleeve, draft a bodice with sleeve.',
    fields: [
      { key: 'top', label: 'Width at the top', kind: 'length', minMm: 50, hint: 'Around the upper arm plus 5–10 cm ease.' },
      { key: 'bottom', label: 'Width at the cuff', kind: 'length', minMm: 50, hint: 'Around the wrist plus ease, or the cuff length.' },
      { key: 'length', label: 'Length', kind: 'length', minMm: 50, hint: 'Shoulder to wrist (or to where it should end).' },
      SEAM,
    ],
    defaults: { top: 400, bottom: 240, length: 580, seam: 15 },
    cut: 2,
    build: (v, name) =>
      generateSleeve({ topWidthMm: num(v, 'top'), bottomWidthMm: num(v, 'bottom'), lengthMm: num(v, 'length'), seamAllowanceMm: num(v, 'seam'), name }),
  },
  {
    kind: 'pocket',
    label: 'Pocket bag',
    description: 'An inside pocket bag for side-seam pockets. Big enough for your hand: about 16 × 20 cm.',
    fields: [
      { key: 'width', label: 'Width', kind: 'length', minMm: 30 },
      { key: 'height', label: 'Height', kind: 'length', minMm: 30 },
      SEAM,
    ],
    defaults: { width: 160, height: 200, seam: 10 },
    cut: 4,
    build: (v, name) => generatePocket({ widthMm: num(v, 'width'), heightMm: num(v, 'height'), seamAllowanceMm: num(v, 'seam'), name }),
  },
]

/** Generators make bare outlines; add what a sewist needs to cut: grainline, cut count, typed allowance. */
function finish(piece: PatternPiece, cut: number, seamMm: number): PatternPiece {
  const b = getBounds(piece)
  const h = b.maxY - b.minY
  // Centre the grainline on the roomiest part of the piece (not across a waist hole).
  const c = interiorLabelPoint(piece)
  const half = h * 0.2
  return {
    ...piece,
    cutCount: cut,
    seamAllowance: piece.seamAllowance ?? (seamMm > 0 ? { defaultMm: seamMm, perSegment: {} } : undefined),
    grainLine: piece.grainLine ?? { from: { x: c.x, y: c.y - half }, to: { x: c.x, y: c.y + half } },
  }
}

const thumbCache = new Map<GeneratorKind, PatternPiece>()
function thumbFor(spec: ShapeSpec): PatternPiece {
  let p = thumbCache.get(spec.kind)
  if (!p) {
    p = spec.build({ ...spec.defaults, ...spec.thumb, seam: 0 }, spec.label)
    thumbCache.set(spec.kind, p)
  }
  return p
}

export function GeneratorView() {
  const { registerSaveHandler } = useSave()
  const { openDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const { settings } = useSettings()
  const units = settings.units
  const [kind, setKind] = useState<GeneratorKind>('circleSkirt')
  const [patternName, setPatternName] = useState('')
  const [values, setValues] = useState<Record<GeneratorKind, Values>>(
    () => Object.fromEntries(SHAPES.map((s) => [s.kind, { ...s.defaults, cut: s.cut } as Values])) as unknown as Record<GeneratorKind, Values>
  )
  const [exportOpen, setExportOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)

  const spec = SHAPES.find((s) => s.kind === kind) ?? SHAPES[0]
  const v = values[kind]
  const set = (key: string, value: number | string) => setValues((prev) => ({ ...prev, [kind]: { ...prev[kind], [key]: value } }))
  const name = patternName.trim() || spec.label

  const piece = useMemo((): PatternPiece | null => {
    try {
      const built = spec.build(v, name)
      const cut = spec.cut === 0 ? (built.cutCount ?? 1) : Math.max(1, Math.round(num(v, 'cut')))
      return finish(built, cut, num(v, 'seam'))
    } catch {
      return null
    }
  }, [spec, v, name])

  const grading: GradingTable = SINGLE_SIZE_GRADING
  const size = useMemo(() => {
    if (!piece) return null
    const b = getBounds(piece)
    return `${formatLengthMm(b.maxX - b.minX, units, 1)} × ${formatLengthMm(b.maxY - b.minY, units, 1)}`
  }, [piece, units])

  const saveToRepository = useCallback(async (): Promise<{ record?: PatternRecord; message?: string }> => {
    if (!piece) return { message: 'Nothing to save.' }
    if (kind === 'circleSkirt') markUsed('garments', 'circle_skirt')
    else if (kind === 'flounce') markUsed('garments', 'flounce')
    const id = `gen-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const projectPath = await defaultProjectPathForRecord({
      workspaceDir: settings.workspaceDir,
      record: { id, name, type: 'visual' },
    })
    const now = new Date().toISOString()
    const record: PatternRecord = {
      id,
      type: 'visual',
      name,
      description: spec.description,
      notes: '',
      tags: ['shape', kind],
      sizes: grading.sizes,
      thumbnailPath: visualThumbnailDataUrl({ pieces: [piece], grading, sizeName: grading.baseSize }),
      projectPath,
      createdAt: now,
      updatedAt: now,
      visual: { pieces: [piece], grading },
    }
    await addPattern(record)
    return { record, message: `Saved “${name}” to My patterns.` }
  }, [piece, name, kind, spec.description, grading, settings.workspaceDir])

  useEffect(() => {
    registerSaveHandler(saveToRepository)
    return () => registerSaveHandler(null)
  }, [registerSaveHandler, saveToRepository])

  useEffect(() => {
    const onRequestPrint = () => {
      if (piece) setPrintOpen(true)
    }
    window.addEventListener('patternsoft-request-print', onRequestPrint)
    return () => window.removeEventListener('patternsoft-request-print', onRequestPrint)
  }, [piece])

  const openInEditor = useCallback(() => {
    if (!piece) return
    const id = `shape-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const now = new Date().toISOString()
    const record: PatternRecord = {
      id,
      type: 'visual',
      name,
      description: spec.description,
      notes: '',
      tags: ['visual', 'shape', kind],
      sizes: grading.sizes,
      thumbnailPath: null,
      projectPath: null,
      createdAt: now,
      updatedAt: now,
      visual: { pieces: [piece], grading },
    }
    openDocument({ id, type: 'visual', name, pattern: record })
  }, [piece, name, spec.description, kind, grading, openDocument])

  return (
    <div className="flex flex-col h-full min-h-0 overflow-auto" style={{ gap: 'var(--space-4)', padding: 'var(--space-2)' }}>
      <div>
        <h2 className="text-window-title" style={{ color: 'var(--color-text)' }}>
          Make a shape
        </h2>
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          Pieces worked out from a few numbers. Use one as it is, or open it in the editor to add it to a pattern.
        </p>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 'var(--space-2)' }} role="radiogroup" aria-label="Shape">
        {SHAPES.map((s) => {
          const active = s.kind === kind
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
                padding: '6px 10px 6px 6px',
                borderRadius: 'var(--input-radius)',
                border: `1px solid ${active ? 'var(--color-accent)' : 'var(--color-border-subtle)'}`,
                background: active ? 'var(--color-accent-subtle)' : 'var(--color-surface)',
              }}
            >
              <PatternPreview pieces={[thumbFor(s)]} detailed={false} style={{ width: 40, height: 40, flex: 'none' }} label="" />
              <span className="text-small font-medium" style={{ color: 'var(--color-text)' }}>
                {s.label}
              </span>
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)]" style={{ gap: 'var(--space-4)', minHeight: 0 }}>
        <section className="panel-chrome flex flex-col" style={{ padding: 'var(--space-4)', gap: 'var(--space-3)' }}>
          <div>
            <h3 className="text-panel-title">{spec.label}</h3>
            <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              {spec.description}
            </p>
          </div>
          {spec.fields.map((f) => (
            <div key={f.key}>
              <label className="flex items-center justify-between text-small" style={{ gap: 'var(--space-2)' }} htmlFor={`gen-${f.key}`}>
                <span className="font-medium" style={{ color: 'var(--color-text)' }}>
                  {f.label}
                </span>
                {f.kind === 'length' && (
                  <LengthInput
                    id={`gen-${f.key}`}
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
                      id={`gen-${f.key}`}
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
              {piece && (piece.cutCount ?? 1) > 1
                ? `Cut ${piece.cutCount}: too full for one piece of fabric, so it is two panels joined at the side seams.`
                : 'Cut 1, with a seam at the centre back for the zip.'}
            </p>
          ) : (
          <label className="flex items-center justify-between text-small" style={{ gap: 'var(--space-2)' }}>
            <span className="font-medium" style={{ color: 'var(--color-text)' }}>
              Cut
            </span>
            <input
              type="number"
              min={1}
              className="input-base px-2 py-1 text-small font-mono focus-outline"
              style={{ width: 90 }}
              value={num(v, 'cut')}
              onChange={(e) => set('cut', Math.max(1, Math.round(Number(e.target.value) || 1)))}
              aria-label="How many to cut"
            />
          </label>
          )}
          <label className="block text-small">
            <span className="block font-medium mb-1" style={{ color: 'var(--color-text)' }}>
              Name
            </span>
            <input
              type="text"
              value={patternName}
              onChange={(e) => setPatternName(e.target.value)}
              className="input-base px-3 py-2 text-small w-full focus-outline"
              placeholder={spec.label}
              aria-label="Pattern name"
            />
          </label>
          <div className="flex flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-1)' }}>
            <button type="button" className="btn-primary px-4 py-2 text-small focus-outline" onClick={openInEditor} disabled={!piece}>
              Open in editor
            </button>
            <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => piece && setPrintOpen(true)} disabled={!piece}>
              Print…
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small focus-outline"
              onClick={() => void saveToRepository().then((r) => r?.message && setMessage(r.message, 2500))}
              disabled={!piece}
            >
              Save
            </button>
            <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => piece && setExportOpen(true)} disabled={!piece}>
              Export…
            </button>
          </div>
        </section>

        <section className="panel-chrome flex flex-col min-w-0" style={{ padding: 'var(--space-3)', gap: 'var(--space-2)' }}>
          <div className="flex items-center justify-between text-small">
            <span className="section-label">Preview</span>
            {size && <span style={{ color: 'var(--color-text-muted)' }}>{size} with seam allowance</span>}
          </div>
          <div className="paper-grid" style={{ height: 'min(62vh, 560px)', borderRadius: 'var(--input-radius)', border: '1px solid var(--color-border-subtle)', overflow: 'hidden' }}>
            {piece ? (
              <PatternPreview pieces={[piece]} style={{ width: '100%', height: '100%', display: 'block' }} label={`${name} preview`} />
            ) : (
              <div className="h-full grid place-items-center text-small" style={{ color: 'var(--color-error)' }}>
                These numbers don’t make a shape. Check the sizes.
              </div>
            )}
          </div>
        </section>
      </div>

      {piece && (
        <>
          <ExportDialog
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            title={name}
            pieces={[piece]}
            defaultPaperSize={settings.export.paperSize}
            defaultScalePercent={settings.export.scalePercent}
            defaultIncludeSeamAllowance={num(v, 'seam') > 0}
          />
          <PrintPreviewDialog
            open={printOpen}
            onClose={() => setPrintOpen(false)}
            title={name}
            pieces={[piece]}
            grading={grading}
            sizeName={grading.baseSize}
            defaultPaperSize={settings.export.paperSize}
            defaultScalePercent={settings.export.scalePercent}
          />
        </>
      )}
    </div>
  )
}
