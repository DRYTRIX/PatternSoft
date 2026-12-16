import { useEffect, useMemo, useState } from 'react'
import type { TemplateManifestEntry } from '../services/templateLibrary'
import type { PatternPiece } from '../types/visual'
import { DialogShell } from './DialogShell'
import { PatternPreview } from './PatternPreview'
import { getTemplateManifest, loadTemplateSvg } from '../services/templateLibrary'
import { svgStringToPieces } from '../services/svgImport'
import { getBoundsForPieces } from '../services/visualEngine'
import { useSettings } from '../context/SettingsContext'
import { formatLengthMm } from '../utils/units'
import { BLOCKS, DEFAULT_BODY_MEASUREMENTS, STANDARD_SIZES, getBlock, type BlockId } from '../services/blocks'
import { SHAPES, finish, num, type GeneratorKind } from '../services/generators/catalog'
import { t as tr } from '../i18n'

/** Detail pieces worked out from your numbers (cuff, collar, pockets…), drawn with their defaults. */
const shapeCache = new Map<GeneratorKind, PatternPiece[]>()
function shapePieces(kind: GeneratorKind): PatternPiece[] {
  let p = shapeCache.get(kind)
  if (!p) {
    const spec = SHAPES.find((s) => s.kind === kind)!
    try {
      const built = spec.build(spec.defaults, spec.label)
      p = [finish(built, spec.cut === 0 ? (built.cutCount ?? 1) : spec.cut, num(spec.defaults, 'seam'))]
    } catch {
      p = []
    }
    shapeCache.set(kind, p)
  }
  return p
}
const DETAILS = 'Detail pieces'
/** Whole garments among the shapes are offered elsewhere (draft a circle skirt from measurements). */
const PICKER_SHAPES = SHAPES.filter((s) => s.kind !== 'circleSkirt')

const garmentPiecesCache = new Map<BlockId, PatternPiece[]>()
function garmentPieces(id: BlockId): PatternPiece[] {
  let p = garmentPiecesCache.get(id)
  if (!p) {
    p = getBlock(id).draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 30 })
    garmentPiecesCache.set(id, p)
  }
  return p
}
const SIZE_RANGE = `EU ${STANDARD_SIZES[0].id}–${STANDARD_SIZES[STANDARD_SIZES.length - 1].id}`

export type PickerChoice =
  | { kind: 'blank' }
  | { kind: 'template'; template: TemplateManifestEntry; size?: string }
  | { kind: 'garment'; blockId: BlockId }
  /** A detail piece from "Make a shape", opened there to enter your numbers. */
  | { kind: 'shape'; shape: GeneratorKind }

/** Simple SVG templates superseded by a garment drafted in every size. */
const SUPERSEDED_TEMPLATES = new Set([
  // Fixed-size drawings now worked out from your numbers, with seam allowance (Detail pieces).
  'pocket-patch',
  'waistband',
  'cuff',
  'placket',
  'collar-peterpan',
  'gusset-diamond',
  'hood-basic',
  'sleeve-basic',
  // "Make a facing" on a piece fits the facing to that piece's neckline.
  'neckline-facing',
  'skirt-a-line',
  'skirt-pencil',
  'skirt-circle-quarter',
  'bodice-block',
  'dart-bodice-front',
  'pants-block',
  'dress-shift',
])
const GARMENTS = tr('Garments in every size')

type Selection = { kind: 'garment'; id: BlockId } | { kind: 'template'; id: string } | { kind: 'shape'; id: GeneratorKind }

const CATEGORY_HINTS: Record<string, string> = {
  Blocks: tr('Basic fitted shapes to design from'),
  Garments: tr('Whole garments, ready to adjust'),
  Details: tr('Collars, cuffs, pockets and facings'),
  [GARMENTS]: tr('Drafted properly in every standard size, with darts, notches and seam allowance'),
  [DETAILS]: tr('Cuffs, collars, pockets, hoods: worked out from your numbers'),
}

/** Parsed template pieces, cached for the session (templates don't change while the app runs). */
const piecesCache = new Map<string, Promise<PatternPiece[]>>()
function templatePieces(t: TemplateManifestEntry, size?: string): Promise<PatternPiece[]> {
  const key = `${t.basePath ?? ''}|${t.id}|${size ?? ''}`
  let p = piecesCache.get(key)
  if (!p) {
    p = loadTemplateSvg(t, size).then((svg) => svgStringToPieces(svg).pieces.filter((x) => x.points.length >= 2))
    p.catch(() => piecesCache.delete(key))
    piecesCache.set(key, p)
  }
  return p
}

const defaultSize = (t: TemplateManifestEntry) =>
  t.sizes?.length ? (t.sizes.includes('M') ? 'M' : t.sizes[0]) : undefined

function useTemplatePieces(t: TemplateManifestEntry | null, size: string | undefined) {
  const [state, setState] = useState<{ key: string; pieces: PatternPiece[] | null; error: string | null }>({
    key: '',
    pieces: null,
    error: null,
  })
  const key = t ? `${t.id}|${size ?? ''}` : ''
  useEffect(() => {
    if (!t) return
    let live = true
    templatePieces(t, size)
      .then((pieces) => live && setState({ key, pieces, error: null }))
      .catch((e) => live && setState({ key, pieces: null, error: e instanceof Error ? e.message : tr('Preview unavailable') }))
    return () => {
      live = false
    }
  }, [t, size, key])
  return state.key === key ? state : { key, pieces: null, error: null }
}

function TemplateCard({
  template,
  selected,
  onSelect,
  onOpen,
}: {
  template: TemplateManifestEntry
  selected: boolean
  onSelect: () => void
  onOpen: () => void
}) {
  const { pieces } = useTemplatePieces(template, defaultSize(template))
  return (
    <Card
      title={template.name}
      subtitle={template.sizes?.length ? tr('Sizes {0}', template.sizes.join(' · ')) : tr('One size')}
      pieces={pieces}
      selected={selected}
      onSelect={onSelect}
      onOpen={onOpen}
    />
  )
}

function Card({
  title,
  subtitle,
  pieces,
  selected,
  onSelect,
  onOpen,
}: {
  title: string
  subtitle: string
  pieces: PatternPiece[] | null
  selected: boolean
  onSelect: () => void
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      className="text-left focus-outline flex flex-col overflow-hidden"
      onClick={onSelect}
      onDoubleClick={onOpen}
      aria-pressed={selected}
      aria-label={tr('Select template {0}', title)}
      style={{
        borderRadius: 'var(--input-radius)',
        border: `1px solid ${selected ? 'var(--color-accent)' : 'var(--color-border-subtle)'}`,
        background: selected ? 'var(--color-accent-subtle)' : 'var(--color-surface)',
        boxShadow: selected ? '0 0 0 1px var(--color-accent)' : 'none',
      }}
    >
      <div className="paper-grid relative" style={{ aspectRatio: '4 / 3', borderBottom: '1px solid var(--color-border-subtle)' }}>
        {pieces ? (
          <PatternPreview pieces={pieces} detailed={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} label={tr('{0} preview', title)} />
        ) : null}
      </div>
      <div style={{ padding: '6px 8px' }}>
        <div className="text-small font-medium truncate" style={{ color: 'var(--color-text)' }}>
          {title}
        </div>
        <div className="text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
          {subtitle}
        </div>
      </div>
    </button>
  )
}

export function TemplatePickerModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (choice: PickerChoice) => void
}) {
  const { settings } = useSettings()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [templates, setTemplates] = useState<TemplateManifestEntry[]>([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('All')
  const [selection, setSelection] = useState<Selection | null>({ kind: 'garment', id: BLOCKS[0].id })
  const [selectedSize, setSelectedSize] = useState<string | undefined>(undefined)

  const selected = useMemo(
    () => (selection?.kind === 'template' ? (templates.find((t) => t.id === selection.id) ?? null) : null),
    [selection, templates]
  )
  const selectedGarment = selection?.kind === 'garment' ? getBlock(selection.id) : null
  const svgPreview = useTemplatePieces(selected, selectedSize)
  const preview = selectedGarment ? { pieces: garmentPieces(selectedGarment.id), error: null } : svgPreview

  const categories = useMemo(() => {
    const s = new Set<string>(templates.map((t) => t.category).filter(Boolean))
    const preferred = ['Blocks', 'Garments', 'Details'].filter((c) => s.has(c))
    const rest = [...s].filter((c) => !preferred.includes(c)).sort((a, b) => a.localeCompare(b))
    // SVG categories left with nothing (all superseded) are not offered.
    const live = new Set(templates.filter((t) => !SUPERSEDED_TEMPLATES.has(t.id)).map((t) => t.category))
    return ['All', GARMENTS, DETAILS, ...[...preferred, ...rest].filter((c) => live.has(c))]
  }, [templates])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (category === GARMENTS) return []
    return templates
      .filter((t) => !SUPERSEDED_TEMPLATES.has(t.id))
      .filter((t) => category === 'All' || t.category === category)
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [templates, query, category])

  const shapes = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (category !== 'All' && category !== DETAILS) return []
    return PICKER_SHAPES.filter((s) => !q || [s.label, s.description, DETAILS].some((t) => t.toLowerCase().includes(q)))
  }, [query, category])

  const garments = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (category !== 'All' && category !== GARMENTS) return []
    return BLOCKS.filter((b) => !q || [b.name, b.description, b.category].some((t) => t.toLowerCase().includes(q)))
  }, [query, category])

  // Searching or switching category can hide what is selected: then select the first thing
  // still shown, so the preview never describes something that isn't in the list.
  useEffect(() => {
    const visible =
      selection?.kind === 'garment'
        ? garments.some((b) => b.id === selection.id)
        : selection?.kind === 'template'
          ? filtered.some((t) => t.id === selection.id)
          : selection?.kind === 'shape'
            ? shapes.some((s) => s.kind === selection.id)
            : false
    if (visible) return
    if (garments.length) setSelection({ kind: 'garment', id: garments[0].id })
    else if (shapes.length) setSelection({ kind: 'shape', id: shapes[0].kind })
    else if (filtered.length) {
      const t = filtered[0]
      setSelection({ kind: 'template', id: t.id })
      setSelectedSize((prev) => (prev && t.sizes?.includes(prev) ? prev : defaultSize(t)))
    } else setSelection(null)
  }, [garments, shapes, filtered, selection])

  useEffect(() => {
    if (!open) return
    setLoading(true)
    setError(null)
    setQuery('')
    setCategory('All')
    getTemplateManifest(settings.templateLocations)
      .then((list) => {
        setTemplates(list)
        setSelection({ kind: 'garment', id: BLOCKS[0].id })
      })
      .catch((e) => setError(e instanceof Error ? e.message : tr('Could not load the templates')))
      .finally(() => setLoading(false))
  }, [open, settings.templateLocations])

  if (!open) return null

  const select = (t: TemplateManifestEntry) => {
    setSelection({ kind: 'template', id: t.id })
    setSelectedSize((prev) => (prev && t.sizes?.includes(prev) ? prev : defaultSize(t)))
  }
  const create = (t: TemplateManifestEntry, size?: string) => onPick({ kind: 'template', template: t, size })

  const dims = (() => {
    if (!preview.pieces?.length) return null
    const b = getBoundsForPieces(preview.pieces)
    return `${formatLengthMm(b.maxX - b.minX, settings.units, 0)} × ${formatLengthMm(b.maxY - b.minY, settings.units, 0)}`
  })()

  const header = (
    <div>
      <div className="text-panel-title">{tr('Start from a template')}</div>
      <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
        {tr('Ready-made pieces in standard sizes. To fit your own body, use')}{' '}<strong>{tr('Draft from your measurements')}</strong>{' '}{tr('instead.')}
      </div>
    </div>
  )

  return (
    <DialogShell open={open} onClose={onClose} header={header} maxWidth="max-w-6xl" ariaLabel={tr('Start from a template')}>
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_340px]" style={{ gap: 'var(--space-4)', minHeight: 520 }}>
        <div className="flex flex-col min-w-0" style={{ gap: 'var(--space-3)' }}>
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
            <input
              className="input-base px-3 py-2 text-small focus-outline"
              style={{ flex: '1 1 200px', minWidth: 0 }}
              placeholder={tr('Search templates…')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
              aria-label={tr('Search templates')}
            />
            <div className="flex flex-wrap" style={{ gap: 6 }} role="group" aria-label={tr('Category')}>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="toggle-chip"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  title={CATEGORY_HINTS[c]}
                >
                  {tr(c)}
                </button>
              ))}
            </div>
          </div>

          {loading && (
            <p className="text-small" style={{ color: 'var(--color-text-muted)' }} role="status">
              {tr('Loading templates…')}
            </p>
          )}
          {error && (
            <p className="text-small" style={{ color: 'var(--color-error)' }} role="alert">
              {error}
            </p>
          )}

          <div
            className="grid overflow-auto"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gridAutoRows: 'max-content', gap: 'var(--space-3)', maxHeight: 540, paddingRight: 4, alignContent: 'start' }}
          >
            {garments.length > 0 && (
              <p className="section-label" style={{ gridColumn: '1 / -1' }}>
                {GARMENTS} · {SIZE_RANGE}
              </p>
            )}
            {garments.map((b) => (
              <Card
                key={b.id}
                title={b.name}
                subtitle={b.pieces.join(' · ')}
                pieces={garmentPieces(b.id)}
                selected={selection?.kind === 'garment' && selection.id === b.id}
                onSelect={() => setSelection({ kind: 'garment', id: b.id })}
                onOpen={() => onPick({ kind: 'garment', blockId: b.id })}
              />
            ))}
            {shapes.length > 0 && (
              <p className="section-label" style={{ gridColumn: '1 / -1', marginTop: garments.length ? 'var(--space-2)' : 0 }}>
                {tr('{0} · your measurements', DETAILS)}
              </p>
            )}
            {shapes.map((s) => (
              <Card
                key={s.kind}
                title={s.label}
                subtitle={s.fields.filter((f) => f.kind === 'length').map((f) => f.label.toLowerCase()).slice(0, 3).join(' · ')}
                pieces={shapePieces(s.kind)}
                selected={selection?.kind === 'shape' && selection.id === s.kind}
                onSelect={() => setSelection({ kind: 'shape', id: s.kind })}
                onOpen={() => onPick({ kind: 'shape', shape: s.kind })}
              />
            ))}
            {filtered.length > 0 && garments.length + shapes.length > 0 && (
              <p className="section-label" style={{ gridColumn: '1 / -1', marginTop: 'var(--space-2)' }}>
                {tr('Simple shapes')}
              </p>
            )}
            {filtered.map((t) => (
              <TemplateCard key={t.id} template={t} selected={selection?.kind === 'template' && t.id === selection.id} onSelect={() => select(t)} onOpen={() => create(t, defaultSize(t))} />
            ))}
            {!loading && !error && filtered.length === 0 && garments.length === 0 && shapes.length === 0 && (
              <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                {tr('No templates match “{0}”.', query)}
              </p>
            )}
          </div>
        </div>

        <aside className="flex flex-col min-w-0" style={{ gap: 'var(--space-3)' }}>
          {selectedGarment ? (
            <>
              <div>
                <div className="text-panel-title">{selectedGarment.name}</div>
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {selectedGarment.description}
                </div>
              </div>
              <div
                className="paper-grid"
                style={{ aspectRatio: '1 / 1', borderRadius: 'var(--input-radius)', border: '1px solid var(--color-border-subtle)' }}
              >
                <PatternPreview pieces={garmentPieces(selectedGarment.id)} style={{ width: '100%', height: '100%', display: 'block' }} label={tr('{0} preview', selectedGarment.name)} />
              </div>
              <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                {selectedGarment.pieces.join(' · ')}{tr('. All sizes')}{' '}{SIZE_RANGE}{' '}{tr('included; you edit EU 40 and the other sizes follow.')}
              </p>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-small focus-outline"
                onClick={() => onPick({ kind: 'garment', blockId: selectedGarment.id })}
                aria-label={tr('Create from template')}
              >
                {tr('Use this pattern')}
              </button>
              <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 'auto' }}>
                {tr('Sewing for one person?')}{' '}<strong>{tr('Draft from your measurements')}</strong>{' '}{tr('gives a closer fit.')}
              </p>
            </>
          ) : selection?.kind === 'shape' ? (
            (() => {
              const spec = SHAPES.find((s) => s.kind === selection.id)!
              return (
                <>
                  <div>
                    <div className="text-panel-title">{spec.label}</div>
                    <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                      {spec.description}
                    </div>
                  </div>
                  <div
                    className="paper-grid"
                    style={{ aspectRatio: '1 / 1', borderRadius: 'var(--input-radius)', border: '1px solid var(--color-border-subtle)' }}
                  >
                    <PatternPreview pieces={shapePieces(spec.kind)} style={{ width: '100%', height: '100%', display: 'block' }} label={tr('{0} preview', spec.label)} />
                  </div>
                  <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                    {tr('You set:')}{' '}{spec.fields.map((f) => f.label.toLowerCase()).join(', ')}{tr('. Seam allowance, grainline and fold lines are added for you.')}
                  </p>
                  <button
                    type="button"
                    className="btn-primary px-4 py-2 text-small focus-outline"
                    onClick={() => onPick({ kind: 'shape', shape: spec.kind })}
                    aria-label={tr('Create from template')}
                  >
                    {tr('Enter my numbers')}
                  </button>
                  <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 'auto' }}>
                    {tr('Adding it to a pattern you have open? Use')}{' '}<strong>{tr('+ New')}</strong>{' '}{tr('in its pieces list: the sizes come from that pattern.')}
                  </p>
                </>
              )
            })()
          ) : selected ? (
            <>
              <div>
                <div className="text-panel-title">{selected.name}</div>
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {tr(selected.category)}
                  {CATEGORY_HINTS[selected.category] ? ` — ${CATEGORY_HINTS[selected.category].toLowerCase()}` : ''}
                </div>
              </div>
              <div
                className="paper-grid"
                style={{ aspectRatio: '1 / 1', borderRadius: 'var(--input-radius)', border: '1px solid var(--color-border-subtle)' }}
              >
                {preview.pieces ? (
                  <PatternPreview pieces={preview.pieces} style={{ width: '100%', height: '100%', display: 'block' }} label={tr('{0} preview', selected.name)} />
                ) : (
                  <div className="h-full grid place-items-center text-small" style={{ color: preview.error ? 'var(--color-error)' : 'var(--color-text-muted)' }}>
                    {preview.error ?? tr('Loading preview…')}
                  </div>
                )}
              </div>
              {preview.pieces && (
                <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {preview.pieces.length} {preview.pieces.length === 1 ? tr('piece') : tr('pieces')}
                  {dims ? tr(' · {0} overall', dims) : ''}
                </p>
              )}
              {selected.sizes?.length ? (
                <div>
                  <div className="section-label" style={{ marginBottom: 6 }}>
                    {tr('Size')}
                  </div>
                  <div className="flex flex-wrap" style={{ gap: 6 }} role="radiogroup" aria-label={tr('Size')}>
                    {selected.sizes.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        role="radio"
                        aria-checked={sz === selectedSize}
                        aria-pressed={sz === selectedSize}
                        className="toggle-chip"
                        onClick={() => setSelectedSize(sz)}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <button
                type="button"
                className="btn-primary px-4 py-2 text-small focus-outline"
                onClick={() => create(selected, selectedSize)}
                aria-label={tr('Create from template')}
                disabled={!!preview.error}
              >
                {tr('Use this template')}
              </button>
              <div className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 'auto' }}>
                {tr('Want to draw from scratch?')}{' '}
                <button type="button" className="focus-outline underline" style={{ color: 'var(--color-accent)' }} onClick={() => onPick({ kind: 'blank' })} aria-label={tr('Start with blank canvas')}>
                  {tr('Start with a blank canvas')}
                </button>
              </div>
            </>
          ) : (
            <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              {tr('Pick a template to see it here.')}
            </p>
          )}
        </aside>
      </div>
    </DialogShell>
  )
}
