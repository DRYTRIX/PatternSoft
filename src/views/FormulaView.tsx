import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PatternPiece, GradingTable, PathPoint } from '../types/visual'
import { createPointId } from '../types/visual'
import { PatternCanvas } from '../components/PatternCanvas/PatternCanvas'
import { ExportDialog } from '../components/ExportDialog'
import { PrintPreviewDialog } from '../components/PrintPreviewDialog'
import { getBounds, pieceToPathD, pieceToSvgString } from '../services/visualEngine'
import { SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import type { PatternRecord } from '../services/repository'
import { addPattern, getPattern, updatePattern } from '../services/repository'
import { useSave } from '../context/SaveContext'
import { useStatusBarActions } from '../context/StatusBarContext'
import { useSettings } from '../context/SettingsContext'
import { evaluatePointGraph, computeDependencyLinks } from '../services/formulaGraph'
import { useAppLayout } from '../context/AppLayoutContext'
import { svgStringToDataUrl } from '../services/thumbnail'
import { t } from '../i18n'

type VarRow = { id: string; name: string; value: string }
type PtRow = { id: string; name: string; x: string; y: string }

const POINT_REF_RE = /[A-Za-z_][A-Za-z0-9_]*_[xy]\b/

/** True when an x/y expression references another point's resolved coordinate (e.g. `B_x + 20`). */
function referencesAnotherPoint(expr: string): boolean {
  return POINT_REF_RE.test(expr)
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function buildVarsMap(vars: VarRow[]): Record<string, number> {
  const out: Record<string, number> = { pi: Math.PI, e: Math.E }
  for (const v of vars) {
    const key = (v.name ?? '').trim()
    if (!key) continue
    const n = Number(v.value)
    if (!Number.isFinite(n)) continue
    out[key] = n
  }
  return out
}

function evalPoints(rows: PtRow[], vars: Record<string, number>): { points: PathPoint[]; errors: string[] } {
  const result = evaluatePointGraph(
    rows.map((r) => ({ id: r.id, name: r.name, xExpr: r.x, yExpr: r.y })),
    vars
  )
  return { points: result.points.map((p) => ({ id: p.id, x: p.x, y: p.y })), errors: result.errors }
}

interface FormulaViewProps {
  openedPattern?: PatternRecord | null
}

export function FormulaView({ openedPattern }: FormulaViewProps) {
  const { registerSaveHandler, setDirty } = useSave()
  const { setMessage } = useStatusBarActions()
  const { openDocument } = useAppLayout()
  const { settings } = useSettings()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [upp, setUpp] = useState(1)

  const [name, setName] = useState(openedPattern?.name ?? 'Formula draft')
  const [closed, setClosed] = useState(true)
  const [vars, setVars] = useState<VarRow[]>([
    { id: makeId('var'), name: 'waist', value: '760' },
    { id: makeId('var'), name: 'ease', value: '30' },
  ])
  const [pts, setPts] = useState<PtRow[]>([
    { id: createPointId(), name: 'A', x: '0', y: '0' },
    { id: createPointId(), name: 'B', x: 'waist/4 + ease/4', y: '0' },
    // C and D reference B/A's resolved coordinates (B_x, A_y, ...) instead of
    // repeating the expression — demonstrates point-to-point references.
    { id: createPointId(), name: 'C', x: 'B_x', y: '200' },
    { id: createPointId(), name: 'D', x: 'A_x', y: 'C_y' },
  ])

  useEffect(() => {
    if (!openedPattern || openedPattern.type !== 'formula') return
    const payload = openedPattern.formula as unknown
    if (!payload || typeof payload !== 'object') return
    const obj = payload as Record<string, unknown>
    if (typeof obj.name === 'string') setName(obj.name)
    if (typeof obj.closed === 'boolean') setClosed(obj.closed)
    if (Array.isArray(obj.vars)) {
      setVars(obj.vars.map((v): VarRow => {
        const vv = (v && typeof v === 'object') ? (v as Record<string, unknown>) : {}
        return {
          id: typeof vv.id === 'string' ? vv.id : makeId('var'),
          name: typeof vv.name === 'string' ? vv.name : '',
          value: typeof vv.value === 'string' ? vv.value : String(vv.value ?? ''),
        }
      }))
    }
    if (Array.isArray(obj.points)) {
      setPts(obj.points.map((p): PtRow => {
        const pp = (p && typeof p === 'object') ? (p as Record<string, unknown>) : {}
        return {
          id: typeof pp.id === 'string' ? pp.id : createPointId(),
          name: typeof pp.name === 'string' ? pp.name : '',
          x: typeof pp.x === 'string' ? pp.x : String(pp.x ?? ''),
          y: typeof pp.y === 'string' ? pp.y : String(pp.y ?? ''),
        }
      }))
    }
    // Load the form once per opened pattern: re-reading the record on every change would
    // overwrite what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedPattern?.id])

  const varsMap = useMemo(() => buildVarsMap(vars), [vars])
  const evalRes = useMemo(() => evalPoints(pts, varsMap), [pts, varsMap])

  const [selectedPtId, setSelectedPtId] = useState<string | null>(null)
  const dependencyLinks = useMemo(
    () => computeDependencyLinks(pts.map((p) => ({ id: p.id, name: p.name, xExpr: p.x, yExpr: p.y }))),
    [pts]
  )
  useEffect(() => {
    if (selectedPtId && !pts.some((p) => p.id === selectedPtId)) setSelectedPtId(null)
  }, [pts, selectedPtId])
  const selectedLinks = selectedPtId ? dependencyLinks.get(selectedPtId) : undefined

  const piece: PatternPiece = useMemo(() => ({
    id: 'formula-piece',
    name: 'Piece 1',
    points: evalRes.points,
    closed,
    seamAllowanceMm: 0,
    grainLine: null,
    grainLineLocked: false,
    notches: [],
    group: '',
  }), [closed, evalRes.points])

  const bounds = useMemo(() => getBounds(piece), [piece])

  useEffect(() => {
    const onRequestPrint = () => {
      if (piece.points.length) setPrintOpen(true)
    }
    window.addEventListener('patternsoft-request-print', onRequestPrint)
    return () => window.removeEventListener('patternsoft-request-print', onRequestPrint)
  }, [piece.points.length])

  const viewBox = useMemo(() => {
    const pad = 60
    const w = Math.max(1, bounds.maxX - bounds.minX + pad * 2)
    const h = Math.max(1, bounds.maxY - bounds.minY + pad * 2)
    return { minX: bounds.minX - pad, minY: bounds.minY - pad, width: w, height: h }
  }, [bounds.maxX, bounds.maxY, bounds.minX, bounds.minY])

  const draftToRepository = useCallback(async () => {
    const now = new Date().toISOString()
    const id = openedPattern?.id ?? `pattern-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const safeName = (name ?? '').trim() || 'Formula draft'

    const formula = {
      version: 1,
      name: safeName,
      closed,
      vars,
      points: pts,
    }

    // Also store an evaluated visual snapshot for export/preview parity.
    const grading: GradingTable = SINGLE_SIZE_GRADING
    const record: PatternRecord = {
      id,
      type: 'formula',
      name: safeName,
      description: t('Formula-based draft (beta)'),
      notes: openedPattern?.notes ?? '',
      tags: ['formula'],
      sizes: ['One'],
      thumbnailPath: svgStringToDataUrl(pieceToSvgString(piece)),
      projectPath: null,
      createdAt: openedPattern?.createdAt ?? now,
      updatedAt: now,
      formula,
      visual: { pieces: [piece], grading },
    }

    if (openedPattern?.id) {
      const existing = await getPattern(openedPattern.id)
      if (existing) await updatePattern(openedPattern.id, record)
      else await addPattern(record)
    } else {
      await addPattern(record)
    }
    return { record, message: openedPattern?.id ? t('Updated “{0}”.', safeName) : t('Saved “{0}”.', safeName) }
  }, [closed, name, openedPattern?.createdAt, openedPattern?.id, openedPattern?.notes, piece, pts, vars])

  useEffect(() => {
    registerSaveHandler(draftToRepository)
    return () => registerSaveHandler(null)
  }, [draftToRepository, registerSaveHandler])

  const didEditRef = useRef(false)
  useEffect(() => {
    didEditRef.current = false
  }, [openedPattern?.id])
  useEffect(() => {
    if (!didEditRef.current) {
      didEditRef.current = true
      return
    }
    setDirty(true)
  }, [name, closed, vars, pts, setDirty])

  const openInVisual = () => {
    const grading = SINGLE_SIZE_GRADING
    const now = new Date().toISOString()
    const id = `formula-snap-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const record: PatternRecord = {
      id,
      type: 'visual',
      name: `${(name ?? 'Formula draft').trim() || 'Formula draft'} (snapshot)`,
      description: t('Snapshot from formula draft'),
      notes: '',
      tags: ['visual', 'from-formula'],
      sizes: grading.sizes,
      thumbnailPath: svgStringToDataUrl(pieceToSvgString(piece)),
      projectPath: null,
      createdAt: now,
      updatedAt: now,
      visual: { pieces: [piece], grading },
    }
    openDocument({ id, type: 'visual', name: record.name, pattern: record })
    setMessage(t('Opened snapshot in visual editor.'), 2200)
  }

  return (
    <div className="flex flex-col h-full min-h-0" style={{ gap: 'var(--space-4)' }}>
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
        <span className="text-panel-title" style={{ color: 'var(--color-text)' }}>{t('Formula draft (beta)')}</span>
        <input
          className="input-base px-3 py-2 text-small focus-outline"
          style={{ width: 256 }}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('Pattern name')}
          aria-label={t('Formula pattern name')}
        />
        <label className="text-small flex items-center select-none" style={{ gap: 'var(--space-2)' }}>
          <input type="checkbox" className="checkbox-ds" checked={closed} onChange={(e) => setClosed(e.target.checked)} aria-label={t('Closed path')} />
          {t('Closed path')}
        </label>
        <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => piece.points.length ? setExportOpen(true) : setMessage(t('Nothing to export yet.'), 2200)} aria-label={t('Export')}>
          {t('Export…')}
        </button>
        <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => piece.points.length ? setPrintOpen(true) : setMessage(t('Nothing to print yet.'), 2200)} aria-label={t('Print')}>
          {t('Print…')}
        </button>
        <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={openInVisual} aria-label={t('Open snapshot in Visual')}>
          {t('Open snapshot in Visual')}
        </button>
        <label className="btn-secondary px-3 py-2 text-small cursor-pointer focus-outline inline-flex">
          {t('Import JSON')}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => {
                try {
                  const raw = String(reader.result ?? '')
                  const parsed = JSON.parse(raw) as unknown
                  const obj = (parsed && typeof parsed === 'object') ? (parsed as Record<string, unknown>) : null
                  if (obj?.vars && Array.isArray(obj.vars)) {
                    setVars(obj.vars.map((v): VarRow => {
                      const vv = (v && typeof v === 'object') ? (v as Record<string, unknown>) : {}
                      return { id: typeof vv.id === 'string' ? vv.id : makeId('var'), name: String(vv.name ?? ''), value: String(vv.value ?? '') }
                    }))
                  }
                  if (obj?.points && Array.isArray(obj.points)) {
                    setPts(obj.points.map((p): PtRow => {
                      const pp = (p && typeof p === 'object') ? (p as Record<string, unknown>) : {}
                      return { id: typeof pp.id === 'string' ? pp.id : createPointId(), name: String(pp.name ?? ''), x: String(pp.x ?? ''), y: String(pp.y ?? '') }
                    }))
                  }
                  if (typeof obj?.closed === 'boolean') setClosed(obj.closed)
                  if (typeof obj?.name === 'string') setName(obj.name)
                  setMessage(t('Imported formula JSON.'), 1800)
                } catch (err) {
                  setMessage(err instanceof Error ? err.message : t('Import failed'), 3000)
                }
              }
              reader.readAsText(file)
              e.target.value = ''
            }}
          />
        </label>
      </div>

      {evalRes.errors.length > 0 && (
        <div className="panel-chrome px-4 py-3 text-small" style={{ color: 'var(--color-error)', borderColor: 'var(--color-error)' }}>
          <div className="font-medium mb-1">{t('Check formula')}</div>
          {evalRes.errors.slice(0, 6).map((e) => (
            <div key={e}>{e}</div>
          ))}
          {evalRes.errors.length > 6 && <div>{t('…and {0} more', evalRes.errors.length - 6)}</div>}
          <p className="mt-2 text-small" style={{ color: 'var(--color-text-muted)' }}>{t('Fix the x/y expressions in the points table above.')}</p>
        </div>
      )}

      <div className="flex gap-4 flex-1 min-h-0">
        <div className="flex-1 min-h-0 flex flex-col panel-chrome overflow-hidden">
          <PatternCanvas viewBox={viewBox} snap={false} showRulers={true} onUnitsPerPxChange={setUpp}>
            <path d={pieceToPathD(piece)} fill="none" stroke="var(--color-drawing)" strokeWidth={1.5} />
            {piece.points.map((p) => {
              const isSelected = p.id === selectedPtId
              const isDependency = !isSelected && selectedLinks?.dependsOn.includes(p.id)
              const isDependent = !isSelected && selectedLinks?.dependents.includes(p.id)
              const fill = isSelected
                ? 'var(--color-accent)'
                : isDependency
                  ? 'var(--color-info)'
                  : isDependent
                    ? 'var(--color-warning)'
                    : 'var(--color-text-muted)'
              const r = (isSelected ? 6 : isDependency || isDependent ? 5 : 3.5) * upp
              return (
                <circle
                  key={p.id}
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  fill={fill}
                  stroke={isSelected ? 'var(--color-surface)' : 'none'}
                  strokeWidth={isSelected ? 1.5 : 0}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedPtId((cur) => (cur === p.id ? null : p.id))}
                />
              )
            })}
          </PatternCanvas>
        </div>

        <div className="w-96 panel-chrome p-4 overflow-auto shrink-0" style={{ scrollbarGutter: 'stable' }}>
          <h3 className="text-panel-title mb-2">{t('Variables')}</h3>
          <div className="space-y-2 mb-4">
            {vars.map((v) => (
              <div key={v.id} className="flex items-center gap-2">
                <input
                  className="input-base px-2 py-1.5 text-small w-28 font-mono"
                  value={v.name}
                  onChange={(e) => setVars((prev) => prev.map((x) => (x.id === v.id ? { ...x, name: e.target.value } : x)))}
                  placeholder={t('name')}
                />
                <input
                  className="input-base px-2 py-1.5 text-small w-28 font-mono"
                  value={v.value}
                  onChange={(e) => setVars((prev) => prev.map((x) => (x.id === v.id ? { ...x, value: e.target.value } : x)))}
                  placeholder={t('value')}
                />
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small"
                  style={{ color: 'var(--color-error)' }}
                  onClick={() => setVars((prev) => prev.filter((x) => x.id !== v.id))}
                >
                  {t('Remove')}
                </button>
              </div>
            ))}
            <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={() => setVars((prev) => [...prev, { id: makeId('var'), name: '', value: '' }])}>
              {t('Add variable')}
            </button>
            <p className="text-xs mt-2" style={{ color: 'var(--color-text-muted)' }}>
              {t('Built-ins:')}{' '}<span className="font-mono">{t('pi')}</span>, <span className="font-mono">e</span>.
            </p>
          </div>

          <h3 className="text-panel-title mb-2">{t('Points')}</h3>
          {selectedPtId && (
            <div className="flex items-center flex-wrap text-xs mb-2" style={{ gap: 'var(--space-2)', color: 'var(--color-text-muted)' }}>
              <span className="inline-flex items-center gap-1">
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-info)', display: 'inline-block' }} />
                {t('drives selected')}
              </span>
              <span className="inline-flex items-center gap-1">
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-warning)', display: 'inline-block' }} />
                {t('driven by selected')}
              </span>
              <button type="button" className="btn-secondary px-2 py-0.5 text-xs" onClick={() => setSelectedPtId(null)}>
                {t('Clear selection')}
              </button>
            </div>
          )}
          <div className="space-y-2">
            {pts.map((p) => {
              const isSelected = p.id === selectedPtId
              const isDependency = !isSelected && selectedLinks?.dependsOn.includes(p.id)
              const isDependent = !isSelected && selectedLinks?.dependents.includes(p.id)
              const rowBg = isSelected
                ? 'var(--color-accent-subtle)'
                : isDependency
                  ? 'color-mix(in srgb, var(--color-info) 12%, transparent)'
                  : isDependent
                    ? 'color-mix(in srgb, var(--color-warning) 14%, transparent)'
                    : 'transparent'
              return (
                <div
                  key={p.id}
                  className="grid grid-cols-[54px_1fr_1fr_auto] gap-2 items-center p-1 rounded"
                  style={{ background: rowBg, cursor: 'pointer' }}
                  onClick={() => setSelectedPtId((cur) => (cur === p.id ? null : p.id))}
                >
                  <input
                    className="input-base px-2 py-1.5 text-small font-mono"
                    value={p.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setPts((prev) => prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))}
                    placeholder="A"
                  />
                  <input
                    className="input-base px-2 py-1.5 text-small font-mono"
                    style={referencesAnotherPoint(p.x) ? { color: 'var(--color-computed)' } : undefined}
                    value={p.x}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setPts((prev) => prev.map((x) => (x.id === p.id ? { ...x, x: e.target.value } : x)))}
                    placeholder={t('x expr')}
                    title={referencesAnotherPoint(p.x) ? t('Computed from another point') : undefined}
                  />
                  <input
                    className="input-base px-2 py-1.5 text-small font-mono"
                    style={referencesAnotherPoint(p.y) ? { color: 'var(--color-computed)' } : undefined}
                    value={p.y}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setPts((prev) => prev.map((x) => (x.id === p.id ? { ...x, y: e.target.value } : x)))}
                    placeholder={t('y expr')}
                    title={referencesAnotherPoint(p.y) ? t('Computed from another point') : undefined}
                  />
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-small"
                    style={{ color: 'var(--color-error)' }}
                    onClick={(e) => {
                      e.stopPropagation()
                      setPts((prev) => prev.filter((x) => x.id !== p.id))
                    }}
                  >
                    ✕
                  </button>
                </div>
              )
            })}
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-small"
              onClick={() => setPts((prev) => [...prev, { id: createPointId(), name: `P${prev.length + 1}`, x: '0', y: '0' }])}
            >
              {t('Add point')}
            </button>
            <p className="text-xs mt-2" style={{ color: 'var(--color-text-muted)' }}>
              {t('Expressions support')}{' '}<span className="font-mono">+ - * / ( )</span>{t(", variable names, and other points' resolved coordinates as")}{' '}<span className="font-mono">{t('Name_x')}</span> / <span className="font-mono">{t('Name_y')}</span>
              {' '}(e.g. <span className="font-mono">B_x + 20</span>{t(") — points resolve in dependency order, not table order, so it doesn't matter which one you define first. A cycle (two points referencing each other) is reported as an error, not silently guessed. Click a point (on canvas or in this table) to highlight what drives it and what it drives.")}
            </p>
          </div>
        </div>
      </div>
      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={(name || 'Formula draft').trim() || t('Formula draft')}
        pieces={[piece]}
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
        defaultIncludeSeamAllowance={true}
      />
      <PrintPreviewDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={(name || 'Formula draft').trim() || t('Formula draft')}
        pieces={[piece]}
        grading={SINGLE_SIZE_GRADING}
        sizeName="One"
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
      />
    </div>
  )
}

