import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  ALL_PARAMETRIC_DESIGNS,
  PARAMETRIC_DESIGNS,
  generateParametricSvg,
  generateParametricSvgs,
  getParametricDefaultOptions,
  getParametricOptionDefs,
  type DesignId,
  type ParametricOptionDef,
} from '../services/parametric'
import { addPattern, type PatternRecord } from '../services/repository'
import { useSave } from '../context/SaveContext'
import { useAppLayout } from '../context/AppLayoutContext'
import { layoutPiecesWithSpacing, svgStringToPieces } from '../services/svgImport'
import type { PatternPiece } from '../types/visual'
import { createEmptyGrading, SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import { useStatusBarActions } from '../context/StatusBarContext'
import { stripFreesewingBranding } from '../services/svgSanitize'
import { piecesToDxf } from '../services/dxfExport'
import { useSettings } from '../context/SettingsContext'
import { svgStringToDataUrl, visualThumbnailDataUrl } from '../services/thumbnail'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PromptDialog } from '../components/PromptDialog'
import { defaultProjectPathForRecord } from '../services/workspace'
import { ExportDialog } from '../components/ExportDialog'
import { PrintPreviewDialog } from '../components/PrintPreviewDialog'
import { parseCsv } from '../services/measurements/csv'
import { labelForMeasurementKey } from '../services/measurements/labels'
import { STANDARD_PRESET_OPTIONS, buildPresetRows } from '../services/measurements/standardPresets'

const DEFAULT_SIZE_PRESETS = [
  { name: 'S', factor: 0.94 },
  { name: 'M', factor: 1.0 },
  { name: 'L', factor: 1.06 },
] as const

function defaultMeasurementMm(key: string): number {
  switch (key) {
    case 'head': return 390
    case 'neck': return 380
    case 'chest': return 920
    case 'waist': return 760
    case 'hips': return 980
    case 'biceps': return 310
    case 'wrist': return 170
    case 'inseam': return 780
    case 'outseam': return 1050
    case 'height': return 1720
    default: return 500
  }
}

function prettyKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())
}

function ParametricOptionGroup({
  groupName,
  defs,
  designOptions,
  setDesignOptions,
}: {
  groupName: string
  defs: ParametricOptionDef[]
  designOptions: Record<string, unknown>
  setDesignOptions: Dispatch<SetStateAction<Record<string, unknown>>>
}) {
  const [collapsed, setCollapsed] = useState(false)
  return (
    <div>
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="flex items-center w-full text-left text-xs font-medium focus-outline"
        style={{ color: 'var(--color-text-muted)', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}
        aria-expanded={!collapsed}
        aria-label={collapsed ? `Expand ${groupName}` : `Collapse ${groupName}`}
      >
        <span className="inline-block w-4" aria-hidden>{collapsed ? '▶' : '▼'}</span>
        {groupName}
      </button>
      {!collapsed && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" style={{ gap: 'var(--space-3)' }}>
          {defs.map((d) => {
            const label = prettyKey(d.key)
            const value = designOptions[d.key]
            if (d.kind === 'boolean') {
              return (
                <label key={d.key} className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input
                    type="checkbox"
                    className="checkbox-ds"
                    checked={Boolean(value)}
                    onChange={(e) => setDesignOptions((prev) => ({ ...prev, [d.key]: e.target.checked }))}
                    aria-label={label}
                  />
                  {label}
                </label>
              )
            }
            if (d.kind === 'select') {
              return (
                <label key={d.key} className="block">
                  <span className="block text-small font-medium mb-1" style={{ color: 'var(--color-text)' }}>{label}</span>
                  <select
                    className="input-base px-3 py-2 text-small w-full focus-outline"
                    value={typeof value === 'string' ? value : d.defaultValue}
                    onChange={(e) => setDesignOptions((prev) => ({ ...prev, [d.key]: e.target.value }))}
                    aria-label={label}
                  >
                    {d.options.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
              )
            }
            const unitSuffix = d.unit === 'pct' ? '%' : d.unit === 'mm' ? 'mm' : ''
            return (
              <label key={d.key} className="block">
                <span className="block text-small font-medium mb-1">
                  {label} {unitSuffix ? `(${unitSuffix})` : ''}
                </span>
                <input
                  type="number"
                  value={typeof value === 'number' ? value : d.defaultValue}
                  min={d.min}
                  max={d.max}
                  step={d.step ?? 0.1}
                  onChange={(e) => setDesignOptions((prev) => ({ ...prev, [d.key]: Number(e.target.value) }))}
                  className="input-base px-3 py-2 text-small w-full font-mono"
                  aria-label={label}
                />
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}

function generateId(): string {
  return `pattern-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

interface ParametricViewProps {
  openedPattern?: PatternRecord | null
}

export function ParametricView({ openedPattern: _openedPattern }: ParametricViewProps) {
  const openedPattern = _openedPattern ?? null
  const { registerSaveHandler, setDirty } = useSave()
  const { openDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const { settings } = useSettings()
  const measurementsFileRef = useRef<HTMLInputElement | null>(null)
  const csvFileRef = useRef<HTMLInputElement | null>(null)
  const [designId, setDesignId] = useState<DesignId>('florence')
  const [showAllDesigns, setShowAllDesigns] = useState(true)
  const [designQuery, setDesignQuery] = useState('')
  const [svg, setSvg] = useState<string | null>(null)
  const [multiSvg, setMultiSvg] = useState<Array<{ sizeName: string; svg: string }> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [patternName, setPatternName] = useState('')
  const [confirmRemoveSetIndex, setConfirmRemoveSetIndex] = useState<number | null>(null)
  type SavePromptState = {
    title: string
    defaultValue: string
    submitLabel?: string
    onSubmit: (value: string | null) => void
    onCancel: () => void
  }
  const [savePromptState, setSavePromptState] = useState<SavePromptState | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportTitle, setExportTitle] = useState<string>('Pattern')
  const [exportPieces, setExportPieces] = useState<PatternPiece[]>([])
  const [printOpen, setPrintOpen] = useState(false)
  const [printTitle, setPrintTitle] = useState<string>('Pattern')
  const [printPieces, setPrintPieces] = useState<PatternPiece[]>([])
  const [paperless, setPaperless] = useState(false)
  const optionDefs = useMemo(() => getParametricOptionDefs(designId), [designId])
  const [designOptions, setDesignOptions] = useState<Record<string, unknown>>({})
  const optionGroups = useMemo(() => {
    const groups = new Map<string, ParametricOptionDef[]>()
    for (const d of optionDefs) {
      const key = d.menu ? d.menu : 'Options'
      const list = groups.get(key) ?? []
      list.push(d)
      groups.set(key, list)
    }
    return Array.from(groups.entries())
      .map(([name, defs]) => ({ name, defs: defs.sort((a, b) => a.key.localeCompare(b.key)) }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [optionDefs])

  const design = ALL_PARAMETRIC_DESIGNS.find((d) => d.id === designId)
  const measurementKeys = useMemo(() => design?.measurementKeys ?? [], [design?.measurementKeys])
  const [measurementSets, setMeasurementSets] = useState<Array<{ name: string; measurements: Record<string, number> }>>([])
  const [activeSetIndex, setActiveSetIndex] = useState(0)

  const activeMeasurements = useMemo(
    () => measurementSets[activeSetIndex]?.measurements ?? {},
    [activeSetIndex, measurementSets]
  )
  const activeSetName = measurementSets[activeSetIndex]?.name ?? ''

  const designList = useMemo(() => {
    const base = showAllDesigns ? ALL_PARAMETRIC_DESIGNS : PARAMETRIC_DESIGNS
    const q = designQuery.trim().toLowerCase()
    return base.filter((d) => {
      if (d.id === designId) return true
      if (!q) return true
      return d.name.toLowerCase().includes(q) || d.id.toLowerCase().includes(q)
    })
  }, [designId, designQuery, showAllDesigns])

  useEffect(() => {
    if (!openedPattern || openedPattern.type !== 'parametric') return
    const payload = openedPattern.parametric as unknown
    if (!payload || typeof payload !== 'object') return
    const p = payload as { designId?: unknown; measurementSets?: unknown; options?: unknown; paperless?: unknown }
    if (typeof p.designId === 'string' && p.designId.trim()) {
      setDesignId(p.designId)
    }
    if (Array.isArray(p.measurementSets)) {
      const sets = p.measurementSets
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s) => {
          const name = typeof s.name === 'string' ? s.name : 'Size'
          const measurements = (s.measurements && typeof s.measurements === 'object')
            ? (s.measurements as Record<string, number>)
            : {}
          return { name, measurements }
        })
        .filter((s) => (s.name ?? '').trim().length > 0)
      if (sets.length) {
        setMeasurementSets(sets)
        const mIdx = sets.findIndex((x) => x.name.toUpperCase() === 'M')
        setActiveSetIndex(mIdx >= 0 ? mIdx : 0)
      }
    }
    if (p.options && typeof p.options === 'object') {
      setDesignOptions(p.options as Record<string, unknown>)
    }
    if (typeof p.paperless === 'boolean') setPaperless(p.paperless)
    if (openedPattern.name) setPatternName(openedPattern.name)
  }, [openedPattern?.id])

  useEffect(() => {
    setDesignOptions((prev) => {
      const defaults = getParametricDefaultOptions(designId)
      const next: Record<string, unknown> = {}
      for (const k of Object.keys(defaults)) {
        next[k] = prev[k] ?? defaults[k]
      }
      return next
    })
  }, [designId])

  useEffect(() => {
    setMeasurementSets((prev) => {
      const ensureKeys = (m: Record<string, number>) => {
        const next: Record<string, number> = {}
        for (const k of measurementKeys) next[k] = Number.isFinite(m[k]) ? m[k] : defaultMeasurementMm(k)
        return next
      }
      if (!prev.length) {
        const base: Record<string, number> = {}
        for (const k of measurementKeys) base[k] = defaultMeasurementMm(k)
        return DEFAULT_SIZE_PRESETS.map((p) => {
          const scaled: Record<string, number> = {}
          for (const k of measurementKeys) scaled[k] = Math.round((base[k] ?? defaultMeasurementMm(k)) * p.factor)
          return { name: p.name, measurements: scaled }
        })
      }
      return prev.map((s) => ({ ...s, measurements: ensureKeys(s.measurements ?? {}) }))
    })
  }, [measurementKeys])

  useEffect(() => {
    setActiveSetIndex((idx) => Math.max(0, Math.min(idx, Math.max(0, measurementSets.length - 1))))
  }, [measurementSets.length])

  const FREESEWING_LAYOUT_GAP_MM = 10

  const openExportDialog = useCallback((svgContent: string, title: string) => {
    const clean = stripFreesewingBranding(svgContent)
    let pieces = svgStringToPieces(clean)
    pieces = layoutPiecesWithSpacing(pieces, FREESEWING_LAYOUT_GAP_MM)
    if (!pieces.length || pieces.every((p) => p.points.length === 0)) {
      setMessage('No paths found to export.', 2500)
      return
    }
    setExportPieces(pieces)
    setExportTitle(title)
    setExportOpen(true)
  }, [setMessage])

  const openPrintPreview = useCallback((svgContent: string, title: string) => {
    const clean = stripFreesewingBranding(svgContent)
    let pieces = svgStringToPieces(clean)
    pieces = layoutPiecesWithSpacing(pieces, FREESEWING_LAYOUT_GAP_MM)
    if (!pieces.length || pieces.every((p) => p.points.length === 0)) {
      setMessage('No paths found to print.', 2500)
      return
    }
    setPrintPieces(pieces)
    setPrintTitle(title)
    setPrintOpen(true)
  }, [setMessage])

  const openSvgInCanvas = useCallback(
    (svgContent: string, opts: { title: string; sizes: string[]; baseSize: string }) => {
      const clean = stripFreesewingBranding(svgContent)
      let pieces = svgStringToPieces(clean)
      pieces = layoutPiecesWithSpacing(pieces, FREESEWING_LAYOUT_GAP_MM)
      if (!pieces.length || pieces.every((p) => p.points.length === 0)) {
        setError('Generated SVG contains no usable <path> elements for editing.')
        return
      }
      const grading = createEmptyGrading(opts.sizes, opts.baseSize)
      const now = new Date().toISOString()
      const id = `parametric-edit-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
      const record: PatternRecord = {
        id,
        type: 'visual',
        name: opts.title,
        description: `Editable snapshot from parametric ${designId}`,
        notes: '',
        tags: ['visual', 'from-parametric', designId],
        sizes: grading.sizes,
        thumbnailPath: visualThumbnailDataUrl({ pieces, grading, sizeName: grading.baseSize }),
        projectPath: null,
        createdAt: now,
        updatedAt: now,
        visual: { pieces, grading },
      }
      openDocument({ id, type: 'visual', name: record.name, pattern: record })
      setMessage('Opened in visual editor.', 2200)
    },
    [designId, openDocument, setMessage]
  )

  const sendToLayout = useCallback(
    (svgContent: string, title: string) => {
      const clean = stripFreesewingBranding(svgContent)
      let pieces = svgStringToPieces(clean)
      pieces = layoutPiecesWithSpacing(pieces, FREESEWING_LAYOUT_GAP_MM)
      if (!pieces.length || pieces.every((p) => p.points.length === 0)) {
        setMessage('No paths found to send to layout.', 2500)
        return
      }
      const grading = SINGLE_SIZE_GRADING
      const now = new Date().toISOString()
      const id = `parametric-layout-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
      const record: PatternRecord = {
        id,
        type: 'visual',
        name: title,
        description: `Print layout from parametric ${designId}`,
        notes: '',
        tags: ['visual', 'from-parametric', 'layout', designId],
        sizes: ['One'],
        thumbnailPath: visualThumbnailDataUrl({ pieces, grading, sizeName: 'One' }),
        projectPath: null,
        createdAt: now,
        updatedAt: now,
        visual: { pieces, grading },
      }
      openDocument({ id, type: 'layout', name: record.name, pattern: record })
      setMessage('Opened in layout view. Arrange pieces and export or print.', 3000)
    },
    [designId, openDocument, setMessage]
  )

  const handleGenerateOne = () => {
    setError(null)
    setMultiSvg(null)
    try {
      const set = measurementSets[activeSetIndex] ?? null
      if (!set) throw new Error('No size set selected')
      const out = generateParametricSvg(designId, { measurements: set.measurements, options: designOptions, paperless })
      setSvg(out)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Generate failed'
      const lower = msg.toLowerCase()
      const hint = lower.includes('measurement') || lower.includes('required') || msg.includes('No size set')
        ? ' Check measurements below and try again.'
        : ''
      setError(msg + hint)
      setSvg(null)
    }
  }

  const handleGenerateAll = () => {
    setError(null)
    setSvg(null)
    try {
      const sets = measurementSets.length ? measurementSets : DEFAULT_SIZE_PRESETS.map((p) => ({ name: p.name, measurements: {} }))
      const out = generateParametricSvgs(designId, sets, { options: designOptions, paperless })
      setMultiSvg(out)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Generate failed'
      const lower = msg.toLowerCase()
      const hint = lower.includes('measurement') || lower.includes('required') || msg.includes('No size set')
        ? ' Check measurements below and try again.'
        : ''
      setError(msg + hint)
      setMultiSvg(null)
    }
  }

  const performSaveWithName = useCallback(
    async (name: string) => {
      setError(null)
      setPatternName(name)
      const sets = measurementSets.length ? measurementSets : DEFAULT_SIZE_PRESETS.map((p) => ({ name: p.name, measurements: {} }))
      const id = generateId()
      const projectPath = await defaultProjectPathForRecord({
        workspaceDir: settings.workspaceDir,
        record: { id, name, type: 'parametric' },
      })
      const record: PatternRecord = {
        id,
        type: 'parametric',
        name,
        description: `${designId} parametric pattern`,
        notes: '',
        tags: ['parametric', designId],
        sizes: sets.map((s) => s.name),
        thumbnailPath: svgStringToDataUrl(stripFreesewingBranding(generateParametricSvg(designId, { measurements: activeMeasurements, options: designOptions, paperless }))),
        projectPath,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        parametric: { designId, measurementSets: sets, options: designOptions, paperless },
      }
      await addPattern(record)
    return { record, message: `Saved “${name}”.` }
    },
    [activeMeasurements, designId, designOptions, measurementSets, paperless, settings.workspaceDir]
  )

  const saveToRepository = useCallback(async () => {
    setError(null)
    const name = patternName.trim()
    if (!name) {
      return new Promise<{ record: PatternRecord; message: string } | void>((resolve) => {
        setSavePromptState({
          title: 'Pattern name',
          defaultValue: `Parametric ${designId}`,
          submitLabel: 'Save',
          onSubmit: (v) => {
            setSavePromptState(null)
            performSaveWithName(v?.trim() || `Parametric ${designId}`).then(resolve).catch(() => resolve(undefined))
          },
          onCancel: () => {
            setSavePromptState(null)
            resolve(undefined)
          },
        })
      })
    }
    return performSaveWithName(name)
  }, [designId, patternName, performSaveWithName])

  useEffect(() => {
    registerSaveHandler(saveToRepository)
    return () => registerSaveHandler(null)
  }, [registerSaveHandler, saveToRepository])

  const parametricDirtySkipRef = useRef(true)
  useEffect(() => {
    parametricDirtySkipRef.current = true
  }, [openedPattern?.id])
  useEffect(() => {
    if (parametricDirtySkipRef.current) {
      parametricDirtySkipRef.current = false
      return
    }
    setDirty(true)
  }, [patternName, measurementSets, designOptions, paperless, designId, setDirty])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toLowerCase().includes('mac')
      const mod = isMac ? e.metaKey : e.ctrlKey
      if (!mod) return
      if (e.key.toLowerCase() !== 'p') return
      const content =
        svg ??
        (multiSvg?.find((x) => x.sizeName.toUpperCase() === 'M')?.svg ?? multiSvg?.[0]?.svg) ??
        null
      if (!content) return
      e.preventDefault()
      try {
        openPrintPreview(content, `${patternName?.trim() || design?.name || designId}`)
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Print failed'
        setMessage(msg, 4500)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [design?.name, designId, multiSvg, openPrintPreview, patternName, setMessage, svg])

  useEffect(() => {
    const onRequestPrint = () => {
      const content = svg ?? multiSvg?.find((x) => x.sizeName.toUpperCase() === 'M')?.svg ?? multiSvg?.[0]?.svg
      if (content) openPrintPreview(content, `${patternName?.trim() || design?.name || designId}`)
    }
    window.addEventListener('patternsoft-request-print', onRequestPrint)
    return () => window.removeEventListener('patternsoft-request-print', onRequestPrint)
  }, [design?.name, designId, multiSvg, openPrintPreview, patternName, svg])

  const handleExportSvg = (svgContent: string, filename: string) => {
    try {
      const clean = stripFreesewingBranding(svgContent)
      const blob = new Blob([clean], { type: 'image/svg+xml' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename || 'pattern.svg'
      a.click()
      URL.revokeObjectURL(url)
      setMessage(`Exported ${a.download}.`, 1800)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed'
      setMessage(msg, 4500)
    }
  }

  const handleExportDxf = (svgContent: string, filename: string) => {
    try {
      const clean = stripFreesewingBranding(svgContent)
      let pieces = svgStringToPieces(clean)
      pieces = layoutPiecesWithSpacing(pieces, FREESEWING_LAYOUT_GAP_MM)
      if (pieces.length === 0 || pieces.every((p) => p.points.length === 0)) {
        setMessage('No paths found to export to DXF.', 2500)
        return
      }
      const dxf = piecesToDxf(pieces, { includeGrainlines: false, includeNotches: false, includeSeamAllowance: false })
      const blob = new Blob([dxf], { type: 'application/dxf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename || 'pattern.dxf'
      a.click()
      URL.revokeObjectURL(url)
      setMessage(`Exported ${a.download}.`, 1800)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed'
      setMessage(msg, 4500)
    }
  }

  return (
    <div className="flex flex-col gap-4 h-full min-h-0 overflow-auto">
      <h2 className="text-panel-title">Parametric patterns (FreeSewing)</h2>

      <div className="panel-chrome p-4 space-y-4">
        <div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-small font-medium mb-1">Design</label>
              <select
                value={designId}
                onChange={(e) => setDesignId(e.target.value as DesignId)}
                className="input-base px-3 py-2 text-small w-full max-w-xs"
              >
                {designList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="text-small flex items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={showAllDesigns}
                onChange={(e) => setShowAllDesigns(e.target.checked)}
              />
              Show all FreeSewing designs
            </label>

            <div className="flex-1 min-w-[220px] max-w-sm">
              <label className="block text-small font-medium mb-1">Search</label>
              <input
                className="input-base px-3 py-2 text-small w-full"
                placeholder="Search designs…"
                value={designQuery}
                onChange={(e) => setDesignQuery(e.target.value)}
              />
            </div>
          </div>
          {design && (
            <div className="text-small mt-2" style={{ color: 'var(--color-text-muted)' }}>
              Required measurements: {measurementKeys.length ? measurementKeys.join(', ') : 'none'}
            </div>
          )}
        </div>
        <div className="panel-chrome p-3">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-small font-medium mb-1">Size set</label>
              <select
                value={String(activeSetIndex)}
                onChange={(e) => setActiveSetIndex(Math.max(0, Math.min(Number(e.target.value) || 0, measurementSets.length - 1)))}
                className="input-base px-3 py-2 text-small w-40"
                aria-label="Size set"
              >
                {measurementSets.map((s, idx) => (
                  <option key={`${s.name}-${idx}`} value={String(idx)}>
                    {s.name || `Size ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-small font-medium mb-1">Name</label>
              <input
                type="text"
                value={activeSetName}
                onChange={(e) => {
                  const name = e.target.value
                  setMeasurementSets((prev) => prev.map((s, i) => (i === activeSetIndex ? { ...s, name } : s)))
                }}
                className="input-base px-3 py-2 text-small w-40"
                aria-label="Size name"
              />
            </div>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small"
              onClick={() => {
                const base = measurementSets[activeSetIndex] ?? measurementSets[0]
                const m: Record<string, number> = {}
                for (const k of measurementKeys) m[k] = Number.isFinite(base?.measurements?.[k]) ? (base!.measurements[k] as number) : defaultMeasurementMm(k)
                setMeasurementSets((prev) => [...prev, { name: `Size ${prev.length + 1}`, measurements: m }])
                setActiveSetIndex(measurementSets.length)
              }}
            >
              Add
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small"
              disabled={!measurementSets.length}
              onClick={() => {
                const base = measurementSets[activeSetIndex]
                if (!base) return
                const copy = {
                  name: `${base.name || 'Size'} copy`,
                  measurements: { ...(base.measurements ?? {}) },
                }
                setMeasurementSets((prev) => {
                  const next = [...prev]
                  next.splice(activeSetIndex + 1, 0, copy)
                  return next
                })
                setActiveSetIndex((i) => i + 1)
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="btn-destructive px-3 py-2 text-small"
              disabled={measurementSets.length <= 1}
              onClick={() => setConfirmRemoveSetIndex(activeSetIndex)}
            >
              Remove
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small"
              onClick={() => measurementsFileRef.current?.click()}
              title="Load measurements JSON into this size set"
            >
              Load
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small"
              onClick={() => csvFileRef.current?.click()}
              title="Import a size chart CSV and generate size sets"
            >
              Import CSV
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small"
              onClick={() => {
                const headers = ['Size', ...measurementKeys]
                const sampleRow = ['M', ...measurementKeys.map((k) => String(activeMeasurements[k] ?? defaultMeasurementMm(k)))]
                const rows = [headers.join(','), sampleRow.join(',')]
                const csv = rows.join('\r\n')
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = 'measurements-template.csv'
                a.click()
                URL.revokeObjectURL(url)
                setMessage('Template downloaded.', 1800)
              }}
              title="Download CSV template with current measurement keys"
            >
              CSV template
            </button>
            <select
              className="input-base px-3 py-2 text-small w-40"
              aria-label="Load standard size preset"
              value=""
              onChange={(e) => {
                const id = e.target.value
                if (!id) return
                e.target.value = ''
                const opt = STANDARD_PRESET_OPTIONS.find((o) => o.id === id)
                if (!opt) return
                const rows = buildPresetRows(opt.sizes, measurementKeys)
                setMeasurementSets(rows)
                const mIdx = rows.findIndex((r) => r.name.toUpperCase() === 'M')
                setActiveSetIndex(mIdx >= 0 ? mIdx : 0)
                setMessage(`Loaded preset: ${opt.label}`, 2000)
              }}
            >
              <option value="">Load preset…</option>
              {STANDARD_PRESET_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small"
              onClick={() => {
                const set = measurementSets[activeSetIndex]
                if (!set) return
                const base = (set.name || 'measurements').trim() || 'measurements'
                const invalid = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*'])
                let safe = ''
                for (const ch of base) {
                  const code = ch.codePointAt(0) ?? 0
                  safe += code < 32 || invalid.has(ch) ? '_' : ch
                }
                safe = (safe.trim().slice(0, 80) || 'measurements')
                const json = JSON.stringify({ version: 1, name: set.name, measurements: set.measurements }, null, 2)
                const blob = new Blob([json], { type: 'application/json' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `${safe}.measurements.json`
                a.click()
                URL.revokeObjectURL(url)
                setMessage('Measurements saved.', 1800)
              }}
              title="Save this size set measurements to JSON"
            >
              Save
            </button>
          </div>
          <p className="text-xs mt-2" style={{ color: 'var(--color-text-muted)' }}>
            Measurements are saved per size set (not scaled automatically).
          </p>
        </div>

        <div className="panel-chrome p-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-small font-medium">Design options</div>
              <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                Options apply to all sizes for this design.
              </div>
            </div>
            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input
                type="checkbox"
                checked={paperless}
                onChange={(e) => setPaperless(e.target.checked)}
                aria-label="Paperless"
              />
              Paperless
            </label>
          </div>

          {optionDefs.length === 0 ? (
            <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              This design has no configurable options.
            </div>
          ) : (
            <div className="space-y-4">
              {optionGroups.map((g) => (
                <ParametricOptionGroup key={g.name} groupName={g.name} defs={g.defs} designOptions={designOptions} setDesignOptions={setDesignOptions} />
              ))}
            </div>
          )}
        </div>

        <input
          ref={measurementsFileRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="Load measurements JSON"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const reader = new FileReader()
            reader.onload = () => {
              try {
                const raw = String(reader.result ?? '')
                const parsed = JSON.parse(raw) as unknown
                const obj = (parsed && typeof parsed === 'object') ? (parsed as Record<string, unknown>) : null
                const m =
                  obj && obj.measurements && typeof obj.measurements === 'object'
                    ? (obj.measurements as Record<string, number>)
                    : (obj as unknown as Record<string, number>)
                setMeasurementSets((prev) =>
                  prev.map((s, i) =>
                    i === activeSetIndex
                      ? { ...s, name: typeof obj?.name === 'string' ? obj.name : s.name, measurements: { ...(s.measurements ?? {}), ...m } }
                      : s
                  )
                )
                setMessage('Measurements loaded.', 1800)
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Failed to load measurements'
                setMessage(msg, 3000)
              }
            }
            reader.readAsText(file)
            e.target.value = ''
          }}
        />
        <input
          ref={csvFileRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="Import size chart CSV"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const reader = new FileReader()
            reader.onload = () => {
              try {
                const raw = String(reader.result ?? '')
                const table = parseCsv(raw)
                const headers = table.headers
                const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '').replace(/_/g, '')
                const sizeIdx = (() => {
                  const candidates = new Set(['size', 'name', 'label'])
                  const idx = headers.findIndex((h) => candidates.has(norm(h)))
                  return idx >= 0 ? idx : 0
                })()

                const required = new Set(measurementKeys.map((k) => norm(k)))
                const synonyms: Record<string, string> = {
                  bust: 'chest',
                  hip: 'hips',
                  hipcircumference: 'hips',
                }
                const colToKey: Array<{ col: number; key: string }> = []
                for (let i = 0; i < headers.length; i++) {
                  if (i === sizeIdx) continue
                  const h0 = norm(headers[i])
                  const mapped = synonyms[h0] ? norm(synonyms[h0]) : h0
                  const match = measurementKeys.find((k) => norm(k) === mapped)
                  if (match && required.has(norm(match))) {
                    colToKey.push({ col: i, key: match })
                  }
                }
                if (colToKey.length === 0) throw new Error('No measurement columns matched required keys')

                const imported = table.rows
                  .filter((r) => r.length > 0)
                  .map((r, idx) => {
                    const name = (r[sizeIdx] ?? '').trim() || `Size ${idx + 1}`
                    const measurements: Record<string, number> = {}
                    for (const m of colToKey) {
                      const rawV = (r[m.col] ?? '').trim()
                      if (!rawV) continue
                      const v = Number(rawV)
                      if (!Number.isFinite(v)) continue
                      measurements[m.key] = v < 300 ? v * 10 : v
                    }
                    return { name, measurements }
                  })
                  .filter((s) => s.name.trim().length > 0)

                if (imported.length === 0) throw new Error('No size rows found')
                setMeasurementSets(imported)
                const mIdx = imported.findIndex((x) => x.name.toUpperCase() === 'M')
                setActiveSetIndex(mIdx >= 0 ? mIdx : 0)
                setMessage(`Imported ${imported.length} sizes from CSV.`, 2500)
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Failed to import CSV'
                setMessage(msg, 3500)
              }
            }
            reader.readAsText(file)
            e.target.value = ''
          }}
        />
        {measurementKeys.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {measurementKeys.map((k) => (
              <label key={k} className="block">
                <span className="block text-small font-medium mb-1">
                  {labelForMeasurementKey(k)} (mm)
                </span>
                <input
                  type="number"
                  min={0}
                  value={activeMeasurements[k] ?? ''}
                  onChange={(e) => {
                    const v = Number(e.target.value) || 0
                    setMeasurementSets((prev) =>
                      prev.map((s, i) =>
                        i === activeSetIndex
                          ? { ...s, measurements: { ...(s.measurements ?? {}), [k]: v } }
                          : s
                      )
                    )
                  }}
                  className="input-base px-3 py-2 text-small w-full font-mono"
                />
              </label>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleGenerateOne} className="btn-primary px-4 py-2 text-small">
            Generate ({activeSetName || 'current'})
          </button>
          <button type="button" onClick={handleGenerateAll} className="btn-secondary px-4 py-2 text-small">
            Generate all sizes ({measurementSets.length || DEFAULT_SIZE_PRESETS.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="panel-chrome px-4 py-3 flex items-center justify-between gap-3" style={{ borderColor: 'var(--color-error)' }}>
          <span className="text-small" style={{ color: 'var(--color-error)' }}>{error}</span>
          <button type="button" className="btn-secondary px-3 py-1.5 text-small shrink-0" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {svg && (
        <div className="panel-chrome p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-small font-medium">Preview (one size)</span>
            <span className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  openSvgInCanvas(svg, {
                    title: `${patternName?.trim() || design?.name || designId} (editable)`,
                    sizes: (measurementSets.length ? measurementSets.map((s) => s.name) : ['One']),
                    baseSize: activeSetName || (measurementSets.length ? measurementSets[0]?.name : 'One') || 'One',
                  })
                }
                className="text-small hover:underline"
                style={{ color: 'var(--color-accent)' }}
              >
                Edit in canvas
              </button>
              <button
                type="button"
                onClick={() => sendToLayout(svg, `${patternName?.trim() || design?.name || designId}`)}
                className="text-small hover:underline"
                style={{ color: 'var(--color-accent)' }}
                title="Arrange for print"
              >
                Send to Layout
              </button>
              <button
                type="button"
                onClick={() => handleExportSvg(svg, 'pattern.svg')}
                className="text-small hover:underline"
                style={{ color: 'var(--color-accent)' }}
              >
                Export SVG
              </button>
              <button
                type="button"
                onClick={() => handleExportDxf(svg, 'pattern.dxf')}
                className="text-small hover:underline"
                style={{ color: 'var(--color-accent)' }}
              >
                Export DXF
              </button>
              <button
                type="button"
                onClick={() => openExportDialog(svg, `${patternName?.trim() || design?.name || designId}`)}
                className="text-small hover:underline"
                style={{ color: 'var(--color-accent)' }}
              >
                Export…
              </button>
              <button
                type="button"
                onClick={() =>
                  {
                    try {
                      openPrintPreview(svg, `${patternName?.trim() || design?.name || designId}`)
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'Print failed'
                      setMessage(msg, 4500)
                    }
                  }
                }
                className="text-small hover:underline"
                style={{ color: 'var(--color-text-muted)' }}
              >
                Print / PDF
              </button>
            </span>
          </div>
          <div
            className="overflow-auto max-h-[70vh] rounded"
            style={{ background: 'var(--color-surface)' }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      )}

      {multiSvg && multiSvg.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-panel-title">All sizes</h3>
          {multiSvg.map(({ sizeName, svg: s }) => (
            <div key={sizeName} className="panel-chrome p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-small font-medium">Size {sizeName}</span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openSvgInCanvas(s, {
                        title: `${patternName?.trim() || design?.name || designId} (editable ${sizeName})`,
                        sizes: multiSvg.map((x) => x.sizeName),
                        baseSize: sizeName,
                      })
                    }
                    className="text-small hover:underline"
                    style={{ color: 'var(--color-accent)' }}
                  >
                    Edit in canvas
                  </button>
                  <button
                    type="button"
                    onClick={() => sendToLayout(s, `${patternName?.trim() || design?.name || designId} (${sizeName})`)}
                    className="text-small hover:underline"
                    style={{ color: 'var(--color-accent)' }}
                    title="Arrange for print"
                  >
                    Send to Layout
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportSvg(s, `pattern-${sizeName}.svg`)}
                    className="text-small hover:underline"
                    style={{ color: 'var(--color-accent)' }}
                  >
                    Export SVG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportDxf(s, `pattern-${sizeName}.dxf`)}
                    className="text-small hover:underline"
                    style={{ color: 'var(--color-accent)' }}
                  >
                    Export DXF
                  </button>
                  <button
                    type="button"
                    onClick={() => openExportDialog(s, `${patternName?.trim() || design?.name || designId} (${sizeName})`)}
                    className="text-small hover:underline"
                    style={{ color: 'var(--color-accent)' }}
                  >
                    Export…
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      {
                        try {
                          openPrintPreview(s, `${patternName?.trim() || design?.name || designId} (${sizeName})`)
                        } catch (err) {
                          const msg = err instanceof Error ? err.message : 'Print failed'
                          setMessage(msg, 4500)
                        }
                      }
                    }
                    className="text-small hover:underline"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Print / PDF
                  </button>
                </span>
              </div>
              <div
                className="overflow-auto max-h-[50vh] rounded"
                style={{ background: 'var(--color-surface)' }}
                dangerouslySetInnerHTML={{ __html: s }}
              />
            </div>
          ))}
        </div>
      )}

      <div className="panel-chrome p-4">
        <h3 className="text-panel-title mb-2">Save to repository</h3>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="Pattern name (optional)"
            value={patternName}
            onChange={(e) => setPatternName(e.target.value)}
            className="input-base px-3 py-2 text-small w-56"
          />
          <button type="button" onClick={saveToRepository} className="btn-primary px-4 py-2 text-small">
            Save to repository
          </button>
        </div>
        <p className="text-small mt-2" style={{ color: 'var(--color-text-muted)' }}>
          Saves with your current size sets. Open from Repository to regenerate.
        </p>
      </div>
      <ConfirmDialog
        open={confirmRemoveSetIndex !== null}
        title="Remove size set"
        message={
          confirmRemoveSetIndex !== null
            ? `Remove "${measurementSets[confirmRemoveSetIndex]?.name ?? `Size ${(confirmRemoveSetIndex ?? 0) + 1}`}"? This cannot be undone.`
            : ''
        }
        confirmLabel="Remove"
        variant="destructive"
        icon="warning"
        onConfirm={() => {
          if (confirmRemoveSetIndex !== null) {
            setMeasurementSets((prev) => prev.filter((_, i) => i !== confirmRemoveSetIndex))
            setActiveSetIndex((i) => Math.max(0, i - 1))
            setConfirmRemoveSetIndex(null)
          }
        }}
        onCancel={() => setConfirmRemoveSetIndex(null)}
      />
      {savePromptState != null && (
        <PromptDialog
          open={true}
          title={savePromptState.title}
          defaultValue={savePromptState.defaultValue}
          submitLabel={savePromptState.submitLabel}
          onSubmit={(v) => savePromptState.onSubmit(v)}
          onCancel={() => savePromptState.onCancel()}
        />
      )}
      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={exportTitle}
        pieces={exportPieces}
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
        defaultIncludeSeamAllowance={false}
      />
      <PrintPreviewDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={printTitle}
        pieces={printPieces}
        grading={SINGLE_SIZE_GRADING}
        sizeName="One"
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
      />
    </div>
  )
}
