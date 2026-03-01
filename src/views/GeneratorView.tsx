import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PatternPiece, GradingTable } from '../types/visual'
import { generateFlounce } from '../services/generators/flounce'
import {
  generateCircleSkirt,
  type CircleSkirtFullness,
} from '../services/generators/circleSkirt'
import { generateBiasStrip } from '../services/generators/biasStrip'
import { generateWaistband } from '../services/generators/waistband'
import { generateSleeve } from '../services/generators/sleeve'
import { generatePocket } from '../services/generators/pocket'
import { getBounds, pieceToSvgString } from '../services/visualEngine'
import { SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import { addPattern, type PatternRecord } from '../services/repository'
import { useSave } from '../context/SaveContext'
import { useAppLayout } from '../context/AppLayoutContext'
import { useStatusBarActions } from '../context/StatusBarContext'
import { useSettings } from '../context/SettingsContext'
import { svgStringToDataUrl, visualThumbnailDataUrl } from '../services/thumbnail'
import { defaultProjectPathForRecord } from '../services/workspace'
import { ExportDialog } from '../components/ExportDialog'
import { PrintPreviewDialog } from '../components/PrintPreviewDialog'

export type GeneratorKind = 'flounce' | 'circleSkirt' | 'biasStrip' | 'waistband' | 'sleeve' | 'pocket'

const GENERATOR_OPTIONS: { value: GeneratorKind; label: string }[] = [
  { value: 'flounce', label: 'Flounce' },
  { value: 'circleSkirt', label: 'Circle skirt' },
  { value: 'biasStrip', label: 'Bias strip' },
  { value: 'waistband', label: 'Waistband' },
  { value: 'sleeve', label: 'Sleeve' },
  { value: 'pocket', label: 'Pocket bag' },
]

export function GeneratorView() {
  const { registerSaveHandler } = useSave()
  const { openDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const { settings } = useSettings()
  const [kind, setKind] = useState<GeneratorKind>('flounce')
  const [patternName, setPatternName] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)

  const [flounceInner, setFlounceInner] = useState(100)
  const [flounceOuter, setFlounceOuter] = useState(150)
  const [flounceSweep, setFlounceSweep] = useState(180)
  const [flounceSeam, setFlounceSeam] = useState(0)

  const [skirtWaist, setSkirtWaist] = useState(760)
  const [skirtLength, setSkirtLength] = useState(500)
  const [skirtFullness, setSkirtFullness] = useState<CircleSkirtFullness>('quarter')
  const [skirtSeam, setSkirtSeam] = useState(10)

  const [stripLength, setStripLength] = useState(500)
  const [stripWidth, setStripWidth] = useState(50)
  const [stripSeam, setStripSeam] = useState(10)

  const [waistbandLength, setWaistbandLength] = useState(800)
  const [waistbandWidth, setWaistbandWidth] = useState(80)
  const [waistbandSeam, setWaistbandSeam] = useState(10)

  const [sleeveTop, setSleeveTop] = useState(400)
  const [sleeveBottom, setSleeveBottom] = useState(220)
  const [sleeveLength, setSleeveLength] = useState(450)
  const [sleeveSeam, setSleeveSeam] = useState(10)

  const [pocketWidth, setPocketWidth] = useState(140)
  const [pocketHeight, setPocketHeight] = useState(180)
  const [pocketSeam, setPocketSeam] = useState(10)

  const piece = useMemo((): PatternPiece | null => {
    if (kind === 'flounce') {
      return generateFlounce({
        innerRadius: flounceInner,
        outerRadius: flounceOuter,
        sweepAngleDeg: flounceSweep,
        seamAllowanceMm: flounceSeam,
        name: patternName.trim() || 'Flounce',
      })
    }
    if (kind === 'biasStrip') {
      return generateBiasStrip({
        lengthMm: stripLength,
        widthMm: stripWidth,
        seamAllowanceMm: stripSeam,
        name: patternName.trim() || 'Bias strip',
      })
    }
    if (kind === 'waistband') {
      return generateWaistband({
        lengthMm: waistbandLength,
        widthMm: waistbandWidth,
        seamAllowanceMm: waistbandSeam,
        name: patternName.trim() || 'Waistband',
      })
    }
    if (kind === 'sleeve') {
      return generateSleeve({
        topWidthMm: sleeveTop,
        bottomWidthMm: sleeveBottom,
        lengthMm: sleeveLength,
        seamAllowanceMm: sleeveSeam,
        name: patternName.trim() || 'Sleeve',
      })
    }
    if (kind === 'pocket') {
      return generatePocket({
        widthMm: pocketWidth,
        heightMm: pocketHeight,
        seamAllowanceMm: pocketSeam,
        name: patternName.trim() || 'Pocket bag',
      })
    }
    return generateCircleSkirt({
      waistMm: skirtWaist,
      lengthMm: skirtLength,
      fullness: skirtFullness,
      seamAllowanceMm: skirtSeam,
      name: patternName.trim() || `Circle skirt (${skirtFullness})`,
    })
  }, [
    kind,
    patternName,
    flounceInner,
    flounceOuter,
    flounceSweep,
    flounceSeam,
    skirtWaist,
    skirtLength,
    skirtFullness,
    skirtSeam,
    stripLength,
    stripWidth,
    stripSeam,
    waistbandLength,
    waistbandWidth,
    waistbandSeam,
    sleeveTop,
    sleeveBottom,
    sleeveLength,
    sleeveSeam,
    pocketWidth,
    pocketHeight,
    pocketSeam,
  ])

  const grading: GradingTable = SINGLE_SIZE_GRADING
  const viewBox = useMemo(() => {
    if (!piece) return null
    const b = getBounds(piece)
    const pad = 40
    return {
      minX: b.minX - pad,
      minY: b.minY - pad,
      width: b.maxX - b.minX + pad * 2,
      height: b.maxY - b.minY + pad * 2,
    }
  }, [piece])

  const saveToRepository = useCallback(async (): Promise<{ record?: PatternRecord; message?: string }> => {
    if (!piece) return { message: 'Nothing to save.' }
    const name = patternName.trim() || piece.name
    const id = `gen-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const projectPath = await defaultProjectPathForRecord({
      workspaceDir: settings.workspaceDir,
      record: { id, name, type: 'visual' },
    })
    const record: PatternRecord = {
      id,
      type: 'visual',
      name,
      description: `Generated ${kind}`,
      notes: '',
      tags: ['generator', kind],
      sizes: grading.sizes,
      thumbnailPath: visualThumbnailDataUrl({ pieces: [piece], grading, sizeName: grading.baseSize }),
      projectPath,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      visual: { pieces: [piece], grading },
    }
    await addPattern(record)
    return { record, message: `Saved “${name}”.` }
  }, [piece, patternName, kind, grading, settings.workspaceDir])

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

  const openInVisual = useCallback(() => {
    if (!piece) return
    const id = `gen-snap-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const record: PatternRecord = {
      id,
      type: 'visual',
      name: (patternName.trim() || piece.name) + ' (snapshot)',
      description: 'Snapshot from generator',
      notes: '',
      tags: ['visual', 'from-generator', kind],
      sizes: grading.sizes,
      thumbnailPath: svgStringToDataUrl(pieceToSvgString(piece)),
      projectPath: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      visual: { pieces: [piece], grading },
    }
    openDocument({ id, type: 'visual', name: record.name, pattern: record })
    setMessage('Opened in visual editor.', 2200)
  }, [piece, patternName, kind, grading, openDocument, setMessage])

  return (
    <div className="flex flex-col h-full min-h-0 overflow-auto" style={{ gap: 'var(--space-4)' }}>
      <h2 className="text-panel-title" style={{ color: 'var(--color-text)' }}>Generators</h2>

      <div className="panel-chrome flex flex-col" style={{ padding: 'var(--space-4)', gap: 'var(--space-4)' }}>
        <div>
          <label className="block text-small font-medium mb-1" style={{ color: 'var(--color-text)' }}>Generator</label>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as GeneratorKind)}
            className="input-base px-3 py-2 text-small w-full focus-outline"
            style={{ maxWidth: 320 }}
            aria-label="Generator type"
          >
            {GENERATOR_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-small font-medium mb-1" style={{ color: 'var(--color-text)' }}>Pattern name</label>
          <input
            type="text"
            value={patternName}
            onChange={(e) => setPatternName(e.target.value)}
            className="input-base px-3 py-2 text-small w-full focus-outline"
            style={{ maxWidth: 320 }}
            placeholder={kind === 'flounce' ? 'Flounce' : `Circle skirt (${skirtFullness})`}
            aria-label="Pattern name"
          />
        </div>

        {kind === 'biasStrip' && (
          <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Length (mm)</span>
              <input type="number" min={1} value={stripLength} onChange={(e) => setStripLength(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" aria-label="Strip length mm" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Width (mm)</span>
              <input type="number" min={1} value={stripWidth} onChange={(e) => setStripWidth(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" aria-label="Strip width mm" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Seam allowance (mm)</span>
              <input type="number" min={0} value={stripSeam} onChange={(e) => setStripSeam(Math.max(0, Number(e.target.value) || 0))} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" aria-label="Seam allowance mm" />
            </label>
          </div>
        )}
        {kind === 'flounce' && (
          <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Inner radius (mm)</span>
              <input type="number" min={1} value={flounceInner} onChange={(e) => setFlounceInner(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" aria-label="Inner radius mm" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Outer radius (mm)</span>
              <input type="number" min={1} value={flounceOuter} onChange={(e) => setFlounceOuter(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" aria-label="Outer radius mm" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Sweep angle (°)</span>
              <input type="number" min={1} max={360} value={flounceSweep} onChange={(e) => setFlounceSweep(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" aria-label="Sweep angle degrees" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Seam allowance (mm)</span>
              <input
                type="number"
                min={0}
                value={flounceSeam}
                onChange={(e) => setFlounceSeam(Math.max(0, Number(e.target.value) || 0))}
                className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
              />
            </label>
          </div>
        )}

        {kind === 'waistband' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Length (mm)</span>
              <input type="number" min={1} value={waistbandLength} onChange={(e) => setWaistbandLength(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Width (mm)</span>
              <input type="number" min={1} value={waistbandWidth} onChange={(e) => setWaistbandWidth(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Seam allowance (mm)</span>
              <input type="number" min={0} value={waistbandSeam} onChange={(e) => setWaistbandSeam(Math.max(0, Number(e.target.value) || 0))} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
          </div>
        )}
        {kind === 'sleeve' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Armhole width (mm)</span>
              <input type="number" min={1} value={sleeveTop} onChange={(e) => setSleeveTop(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Cuff width (mm)</span>
              <input type="number" min={1} value={sleeveBottom} onChange={(e) => setSleeveBottom(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Length (mm)</span>
              <input type="number" min={1} value={sleeveLength} onChange={(e) => setSleeveLength(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Seam allowance (mm)</span>
              <input type="number" min={0} value={sleeveSeam} onChange={(e) => setSleeveSeam(Math.max(0, Number(e.target.value) || 0))} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
          </div>
        )}
        {kind === 'pocket' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Width (mm)</span>
              <input type="number" min={1} value={pocketWidth} onChange={(e) => setPocketWidth(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Height (mm)</span>
              <input type="number" min={1} value={pocketHeight} onChange={(e) => setPocketHeight(Number(e.target.value) || 1)} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Seam allowance (mm)</span>
              <input type="number" min={0} value={pocketSeam} onChange={(e) => setPocketSeam(Math.max(0, Number(e.target.value) || 0))} className="input-base w-full px-3 py-2 text-small font-mono focus-outline" />
            </label>
          </div>
        )}
        {kind === 'circleSkirt' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Waist (mm)</span>
              <input
                type="number"
                min={10}
                value={skirtWaist}
                onChange={(e) => setSkirtWaist(Number(e.target.value) || 10)}
                className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
              />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Length (mm)</span>
              <input
                type="number"
                min={10}
                value={skirtLength}
                onChange={(e) => setSkirtLength(Number(e.target.value) || 10)}
                className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
              />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Fullness</span>
              <select
                value={skirtFullness}
                onChange={(e) => setSkirtFullness(e.target.value as CircleSkirtFullness)}
                className="input-base w-full px-3 py-2 text-small focus-outline"
              >
                <option value="quarter">Quarter circle</option>
                <option value="half">Half circle</option>
                <option value="three-quarter">Three-quarter circle</option>
                <option value="full">Full circle</option>
              </select>
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Seam allowance (mm)</span>
              <input
                type="number"
                min={0}
                value={skirtSeam}
                onChange={(e) => setSkirtSeam(Math.max(0, Number(e.target.value) || 0))}
                className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
              />
            </label>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            className="btn-primary px-4 py-2 text-small focus-outline"
            onClick={() => void saveToRepository().then((r) => r?.message && setMessage(r.message, 2200))}
            disabled={!piece}
          >
            Save to repository
          </button>
          <button
            type="button"
            className="btn-secondary px-4 py-2 text-small focus-outline"
            onClick={openInVisual}
            disabled={!piece}
          >
            Open in Visual editor
          </button>
          <button
            type="button"
            className="btn-secondary px-4 py-2 text-small focus-outline"
            onClick={() => piece && setExportOpen(true)}
            disabled={!piece}
          >
            Export…
          </button>
          <button
            type="button"
            className="btn-secondary px-4 py-2 text-small focus-outline"
            onClick={() => piece && setPrintOpen(true)}
            disabled={!piece}
          >
            Print…
          </button>
        </div>
      </div>

      {piece && viewBox && (
        <div className="panel-chrome p-4">
          <div className="text-small font-medium mb-2">Preview</div>
          <div
            className="overflow-auto max-h-[60vh] rounded"
            style={{ background: 'var(--color-surface)' }}
            dangerouslySetInnerHTML={{
              __html: (() => {
                const full = pieceToSvgString(piece)
                const inner = full
                  .replace(/<\?xml[^?]*\?>\s*/i, '')
                  .replace(/<svg[^>]*>/, '')
                  .replace(/<\/svg>\s*$/i, '')
                return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}" width="100%" style="max-width:600px">${inner}</svg>`
              })(),
            }}
          />
        </div>
      )}

      {piece && (
        <>
          <ExportDialog
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            title={patternName.trim() || piece.name}
            pieces={[piece]}
            defaultPaperSize={settings.export.paperSize}
            defaultScalePercent={settings.export.scalePercent}
            defaultIncludeSeamAllowance={!!(piece.seamAllowanceMm && piece.seamAllowanceMm > 0)}
          />
          <PrintPreviewDialog
            open={printOpen}
            onClose={() => setPrintOpen(false)}
            title={patternName.trim() || piece.name}
            pieces={[piece]}
            grading={grading}
            sizeName="One"
            defaultPaperSize={settings.export.paperSize}
            defaultScalePercent={settings.export.scalePercent}
          />
        </>
      )}
    </div>
  )
}
