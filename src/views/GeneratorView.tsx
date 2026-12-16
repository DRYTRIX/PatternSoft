import { useCallback, useEffect, useMemo, useState } from 'react'
import { takeGeneratorPreset } from './generatorPreset'
import type { PatternPiece, GradingTable } from '../types/visual'
import { getBounds } from '../services/visualEngine'
import { SHAPES, finish, num, type GeneratorKind, type ShapeSpec, type Values } from '../services/generators/catalog'

export type { GeneratorKind }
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
import { GeneratorFields } from '../components/GeneratorFields'
import { formatLengthMm } from '../utils/units'
import { markUsed } from '../services/census'
import { t } from '../i18n'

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
  const [kind, setKind] = useState<GeneratorKind>(() => takeGeneratorPreset() ?? 'circleSkirt')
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
    if (!piece) return { message: t('Nothing to save.') }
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
    return { record, message: t('Saved “{0}” to My patterns.', name) }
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
          {t('Make a shape')}
        </h2>
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          {t('Pieces worked out from a few numbers. Use one as it is, or open it in the editor to add it to a pattern.')}
        </p>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 'var(--space-2)' }} role="radiogroup" aria-label={t('Shape')}>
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
          <GeneratorFields spec={spec} values={v} piece={piece} units={units} onChange={set} />
          <label className="block text-small">
            <span className="block font-medium mb-1" style={{ color: 'var(--color-text)' }}>
              {t('Name')}
            </span>
            <input
              type="text"
              value={patternName}
              onChange={(e) => setPatternName(e.target.value)}
              className="input-base px-3 py-2 text-small w-full focus-outline"
              placeholder={spec.label}
              aria-label={t('Pattern name')}
            />
          </label>
          <div className="flex flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-1)' }}>
            <button type="button" className="btn-primary px-4 py-2 text-small focus-outline" onClick={openInEditor} disabled={!piece}>
              {t('Open in editor')}
            </button>
            <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => piece && setPrintOpen(true)} disabled={!piece}>
              {t('Print…')}
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small focus-outline"
              onClick={() => void saveToRepository().then((r) => r?.message && setMessage(r.message, 2500))}
              disabled={!piece}
            >
              {t('Save')}
            </button>
            <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => piece && setExportOpen(true)} disabled={!piece}>
              {t('Export…')}
            </button>
          </div>
        </section>

        <section className="panel-chrome flex flex-col min-w-0" style={{ padding: 'var(--space-3)', gap: 'var(--space-2)' }}>
          <div className="flex items-center justify-between text-small">
            <span className="section-label">{t('Preview')}</span>
            {size && <span style={{ color: 'var(--color-text-muted)' }}>{t('{0} without seam allowance', size)}</span>}
          </div>
          <div className="paper-grid" style={{ height: 'min(62vh, 560px)', borderRadius: 'var(--input-radius)', border: '1px solid var(--color-border-subtle)', overflow: 'hidden' }}>
            {piece ? (
              <PatternPreview pieces={[piece]} style={{ width: '100%', height: '100%', display: 'block' }} label={t('{0} preview', name)} />
            ) : (
              <div className="h-full grid place-items-center text-small" style={{ color: 'var(--color-error)' }}>
                {t('These numbers don’t make a shape. Check the sizes.')}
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
