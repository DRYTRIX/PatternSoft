import { useEffect, useMemo, useState } from 'react'
import type { GradingTable, PatternPiece } from '../types/visual'
import { exportPdfFromPieces, exportGradedPdfFromPieces, type PaperSize } from '../services/export/pdf'
import { isTauri, writeProjectFile } from '../services/repository'
import { tauriWriteBinaryFile } from '../services/tauriBinary'
import { exportSvgFromPieces } from '../services/export/svg'
import { exportDxfFromPieces } from '../services/export/dxf'
import { exportPngFromPieces } from '../services/export/png'
import { exportEpsFromPieces, exportPsFromPieces } from '../services/export/ps'
import { exportObjFromPieces } from '../services/export/obj'
import { DEFAULT_EXPORT_PRINT_OPTIONS } from '../services/exportPrintOptions'
import { getExportPresets, saveExportPreset, type ExportPresetData } from '../services/exportPresets'
import { validateForProduction, type ValidationIssue } from '../services/validation'
import { SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import { useSettings } from '../context/SettingsContext'
import { PromptDialog } from './PromptDialog'
import { DialogShell } from './DialogShell'
import { useTranslation } from 'react-i18next'
import { mmToUnit, unitToMm } from '../utils/units'

type ExportFormat = 'pdf' | 'pdf-graded' | 'svg' | 'dxf' | 'dxf-clo3d' | 'png' | 'eps' | 'ps' | 'obj'

export function ExportDialog({
  open,
  onClose,
  title,
  pieces,
  grading,
  basePieces,
  defaultPaperSize,
  defaultScalePercent,
  defaultIncludeSeamAllowance,
  patternNotes,
  sheetWidthMm,
  gapMm,
}: {
  open: boolean
  onClose: () => void
  title: string
  pieces: PatternPiece[]
  grading?: GradingTable | null
  basePieces?: PatternPiece[] | null
  defaultPaperSize: PaperSize
  defaultScalePercent: number
  defaultIncludeSeamAllowance: boolean
  /** Optional pattern notes / sewing instructions to include in PDF export. */
  patternNotes?: string
  /** When set, export uses layout sheet width for tiling (from Layout view). */
  sheetWidthMm?: number
  /** Gap in mm (from Layout view). */
  gapMm?: number
}) {
  const { settings } = useSettings()
  const { t } = useTranslation()
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [paperSize, setPaperSize] = useState<PaperSize>(defaultPaperSize)
  const [tiled, setTiled] = useState(true)
  const [scalePercent, setScalePercent] = useState<number>(defaultScalePercent)
  const [marginMm, setMarginMm] = useState<number>(DEFAULT_EXPORT_PRINT_OPTIONS.marginMm)
  const [includeSeamAllowance, setIncludeSeamAllowance] = useState<boolean>(defaultIncludeSeamAllowance)
  const [includeGrainlines, setIncludeGrainlines] = useState<boolean>(DEFAULT_EXPORT_PRINT_OPTIONS.includeGrainlines)
  const [includeNotches, setIncludeNotches] = useState<boolean>(DEFAULT_EXPORT_PRINT_OPTIONS.includeNotches)
  const [includePieceLabels, setIncludePieceLabels] = useState<boolean>(DEFAULT_EXPORT_PRINT_OPTIONS.includePieceLabels)
  const [dxfVariant, setDxfVariant] = useState<'R12' | 'R2000'>('R12')
  const [pngDpi, setPngDpi] = useState<number>(300)
  const [pngBackground, setPngBackground] = useState<'transparent' | 'white'>('transparent')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [presets, setPresets] = useState(() => getExportPresets())
  const [paperless, setPaperless] = useState(false)
  const [techPackPage, setTechPackPage] = useState(false)
  const [techPackMaterials, setTechPackMaterials] = useState('')
  const [techPackCutList, setTechPackCutList] = useState('')
  const [presetNamePromptOpen, setPresetNamePromptOpen] = useState(false)
  const [blockExportOnErrors, setBlockExportOnErrors] = useState(false)
  const [includeRegistrationMarks, setIncludeRegistrationMarks] = useState(true)
  const [includePageNumbers, setIncludePageNumbers] = useState(true)
  const [includeTestSquare, setIncludeTestSquare] = useState(false)
  const [testSquareSizeMm, setTestSquareSizeMm] = useState(100)
  const [selectedSizes, setSelectedSizes] = useState<string[]>([])
  const isPdf = format === 'pdf' || format === 'pdf-graded'
  const showGradedOption = grading && (grading.sizes?.length ?? 0) > 1
  const gradingSizes = (grading?.sizes?.length ?? 0) > 0 ? grading!.sizes! : [grading?.baseSize ?? 'One']
  const showSizeToggles = showGradedOption && format === 'pdf-graded'

  const validationResult = useMemo(() => {
    if (!pieces?.length) return null
    const g = grading ?? SINGLE_SIZE_GRADING
    return validateForProduction(pieces, g)
  }, [pieces, grading])

  const hasValidationErrors = (validationResult?.issues?.filter((i) => i.severity === 'error')?.length ?? 0) > 0
  const blockExport = blockExportOnErrors && hasValidationErrors

  const applyPreset = (data: ExportPresetData) => {
    setFormat((data.format as ExportFormat) || 'pdf')
    setPaperSize((data.paperSize as PaperSize) || 'A4')
    setTiled(Boolean(data.tiled))
    setScalePercent(Number(data.scalePercent) || 100)
    setMarginMm(Number(data.marginMm) ?? DEFAULT_EXPORT_PRINT_OPTIONS.marginMm)
    setIncludeSeamAllowance(Boolean(data.includeSeamAllowance))
    setIncludeGrainlines(Boolean(data.includeGrainlines))
    setIncludeNotches(Boolean(data.includeNotches))
    setIncludePieceLabels(Boolean(data.includePieceLabels))
    if (data.paperless != null) setPaperless(Boolean(data.paperless))
    if (data.dxfVariant) setDxfVariant(data.dxfVariant as 'R12' | 'R2000')
    if (data.pngDpi != null) setPngDpi(Number(data.pngDpi) || 300)
    if (data.pngBackground) setPngBackground(data.pngBackground as 'transparent' | 'white')
    if (data.includeRegistrationMarks != null) setIncludeRegistrationMarks(Boolean(data.includeRegistrationMarks))
    if (data.includePageNumbers != null) setIncludePageNumbers(Boolean(data.includePageNumbers))
    if (data.includeTestSquare != null) setIncludeTestSquare(Boolean(data.includeTestSquare))
    if (data.testSquareSizeMm != null) setTestSquareSizeMm(Math.max(10, Math.min(200, Number(data.testSquareSizeMm) || 100)))
    if (Array.isArray(data.sizesToExport)) setSelectedSizes(data.sizesToExport)
  }

  const captureCurrentAsPresetData = (): ExportPresetData => ({
    format,
    paperSize,
    tiled,
    scalePercent,
    marginMm,
    includeSeamAllowance,
    includeGrainlines,
    includeNotches,
    includePieceLabels,
    paperless,
    dxfVariant,
    pngDpi,
    pngBackground,
    includeRegistrationMarks,
    includePageNumbers,
    includeTestSquare,
    testSquareSizeMm,
    sizesToExport: showSizeToggles ? selectedSizes : undefined,
  })

  useEffect(() => {
    if (!open) return
    setError(null)
    setBusy(false)
    setFormat('pdf')
    setPaperSize(defaultPaperSize)
    setTiled(defaultPaperSize === 'A0' ? false : true)
    setScalePercent(defaultScalePercent)
    setMarginMm(DEFAULT_EXPORT_PRINT_OPTIONS.marginMm)
    setIncludeSeamAllowance(defaultIncludeSeamAllowance)
    setIncludeGrainlines(DEFAULT_EXPORT_PRINT_OPTIONS.includeGrainlines)
    setIncludeNotches(DEFAULT_EXPORT_PRINT_OPTIONS.includeNotches)
    setIncludePieceLabels(DEFAULT_EXPORT_PRINT_OPTIONS.includePieceLabels)
    setPaperless(false)
    setTechPackPage(false)
    setTechPackMaterials('')
    setTechPackCutList('')
    setDxfVariant('R12')
    setPngDpi(300)
    setPngBackground('transparent')
    setIncludeRegistrationMarks(true)
    setIncludePageNumbers(true)
    setIncludeTestSquare(false)
    setTestSquareSizeMm(100)
    const sizes = (grading?.sizes?.length ?? 0) > 0 ? grading!.sizes! : [grading?.baseSize ?? 'One']
    setSelectedSizes(sizes)
  }, [defaultIncludeSeamAllowance, defaultPaperSize, defaultScalePercent, grading, open])

  const canExport = useMemo(() => {
    if (busy) return false
    if (blockExport) return false
    return pieces.some((p) => (p.points?.length ?? 0) > 0)
  }, [busy, blockExport, format, pieces])

  if (!open) return null

  const exportFile = async () => {
    setError(null)
    setBusy(true)
    try {
      const filenameBase = (title || 'pattern').trim() || 'pattern'
      const safe = filenameBase.replace(/[<>:"/\\\\|?*\\u0000-\\u001F]/g, '_').slice(0, 80) || 'pattern'
      const ext =
        format === 'pdf' || format === 'pdf-graded' ? 'pdf'
          : format === 'svg' ? 'svg'
            : format === 'dxf' || format === 'dxf-clo3d' ? 'dxf'
              : format === 'png' ? 'png'
                : format === 'eps' ? 'eps'
                  : format === 'ps' ? 'ps'
                    : 'obj'
      const filename = `${safe}.${ext}`

      if (format === 'pdf-graded' && grading) {
        const piecesToGrade = (basePieces ?? pieces).filter((p) => (p.points?.length ?? 0) > 0)
        const bytes = await exportGradedPdfFromPieces({
          title,
          pieces: piecesToGrade,
          grading,
          paperSize,
          scalePercent,
          marginMm,
          includeSeamAllowance,
          includeGrainlines,
          includeNotches,
          includePieceLabels,
          sizesToExport: showSizeToggles && selectedSizes.length > 0 ? selectedSizes : undefined,
        })
        if (isTauri()) {
          const dialog = await import('@tauri-apps/plugin-dialog')
          const path = await dialog.save({
            defaultPath: filename,
            filters: [{ name: 'PDF', extensions: ['pdf'] }],
          })
          if (!path) return
          await tauriWriteBinaryFile(String(path), bytes)
        } else {
          const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
          const blob = new Blob([ab], { type: 'application/pdf' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = filename
          a.click()
          URL.revokeObjectURL(url)
        }
      } else if (format === 'pdf') {
        const techPack =
          techPackPage && (techPackMaterials.trim() || techPackCutList.trim())
            ? { materials: techPackMaterials.trim() || undefined, cutList: techPackCutList.trim() || undefined }
            : undefined
        const bytes = await exportPdfFromPieces({
          title,
          pieces,
          paperSize,
          tiled,
          scalePercent,
          marginMm,
          includeSeamAllowance,
          includeGrainlines,
          includeNotches,
          includePieceLabels,
          paperless,
          notes: patternNotes,
          techPack,
          includeRegistrationMarks,
          includePageNumbers,
          includeTestSquare,
          testSquareSizeMm,
          ...(sheetWidthMm != null && sheetWidthMm > 0 ? { sheetWidthMm, gapMm } : {}),
        })

        if (isTauri()) {
          const dialog = await import('@tauri-apps/plugin-dialog')
          const path = await dialog.save({
            defaultPath: filename,
            filters: [{ name: 'PDF', extensions: ['pdf'] }],
          })
          if (!path) return
          await tauriWriteBinaryFile(String(path), bytes)
        } else {
          const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
          const blob = new Blob([ab], { type: 'application/pdf' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = filename
          a.click()
          URL.revokeObjectURL(url)
        }
      } else if (format === 'svg') {
        const svg = exportSvgFromPieces({
          title,
          pieces,
          marginMm,
          includeSeamAllowance,
          includeGrainlines,
          includeNotches,
          includePieceLabels,
          ...(sheetWidthMm != null && sheetWidthMm > 0 ? { sheetWidthMm, gapMm } : {}),
        })
        if (isTauri()) {
          const dialog = await import('@tauri-apps/plugin-dialog')
          const path = await dialog.save({
            defaultPath: filename,
            filters: [{ name: 'SVG', extensions: ['svg'] }],
          })
          if (!path) return
          await writeProjectFile(String(path), svg)
        } else {
          const blob = new Blob([svg], { type: 'image/svg+xml' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = filename
          a.click()
          URL.revokeObjectURL(url)
        }
      } else {
        if (format === 'dxf' || format === 'dxf-clo3d') {
          const dxf = exportDxfFromPieces({
            pieces,
            includeSeamAllowance: format === 'dxf-clo3d' ? true : includeSeamAllowance,
            includeGrainlines: format === 'dxf-clo3d' ? true : includeGrainlines,
            includeNotches: format === 'dxf-clo3d' ? true : includeNotches,
            variant: format === 'dxf-clo3d' ? 'R12' : dxfVariant,
          })
          if (isTauri()) {
            const dialog = await import('@tauri-apps/plugin-dialog')
            const path = await dialog.save({
              defaultPath: filename,
              filters: [{ name: 'DXF', extensions: ['dxf'] }],
            })
            if (!path) return
            await writeProjectFile(String(path), dxf)
          } else {
            const blob = new Blob([dxf], { type: 'application/dxf' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename
            a.click()
            URL.revokeObjectURL(url)
          }
        } else if (format === 'png') {
          const bytes = await exportPngFromPieces({
            title,
            pieces,
            dpi: pngDpi,
            background: pngBackground,
            marginMm,
            includeSeamAllowance,
            includeGrainlines,
            includeNotches,
            includePieceLabels,
          })
          if (isTauri()) {
            const dialog = await import('@tauri-apps/plugin-dialog')
            const path = await dialog.save({
              defaultPath: filename,
              filters: [{ name: 'PNG', extensions: ['png'] }],
            })
            if (!path) return
            await tauriWriteBinaryFile(String(path), bytes)
          } else {
            const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
            const blob = new Blob([ab], { type: 'image/png' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename
            a.click()
            URL.revokeObjectURL(url)
          }
        } else if (format === 'eps') {
          const eps = exportEpsFromPieces({ title, pieces, marginMm })
          const dialog = isTauri() ? await import('@tauri-apps/plugin-dialog') : null
          if (isTauri()) {
            const path = await dialog!.save({ defaultPath: filename, filters: [{ name: 'EPS', extensions: ['eps'] }] })
            if (!path) return
            await writeProjectFile(String(path), eps)
          } else {
            const blob = new Blob([eps], { type: 'application/postscript' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename
            a.click()
            URL.revokeObjectURL(url)
          }
        } else if (format === 'ps') {
          const ps = exportPsFromPieces({ title, pieces, marginMm })
          const dialog = isTauri() ? await import('@tauri-apps/plugin-dialog') : null
          if (isTauri()) {
            const path = await dialog!.save({ defaultPath: filename, filters: [{ name: 'PostScript', extensions: ['ps'] }] })
            if (!path) return
            await writeProjectFile(String(path), ps)
          } else {
            const blob = new Blob([ps], { type: 'application/postscript' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename
            a.click()
            URL.revokeObjectURL(url)
          }
        } else {
          const obj = exportObjFromPieces({ title, pieces })
          const dialog = isTauri() ? await import('@tauri-apps/plugin-dialog') : null
          if (isTauri()) {
            const path = await dialog!.save({ defaultPath: filename, filters: [{ name: 'OBJ', extensions: ['obj'] }] })
            if (!path) return
            await writeProjectFile(String(path), obj)
          } else {
            const blob = new Blob([obj], { type: 'text/plain' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename
            a.click()
            URL.revokeObjectURL(url)
          }
        }
      }

      onClose()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Export failed'
      const lower = msg.toLowerCase()
      const friendly =
        !pieces?.length || pieces.every((p) => !(p.points?.length))
          ? 'Add at least one piece with points, then try again.'
          : lower.includes('measurement') || lower.includes('required')
            ? 'Check that measurements and options are valid, then try again.'
            : msg
      setError(friendly)
    } finally {
      setBusy(false)
    }
  }

  const exportHeader = (
    <>
      <div className="text-panel-title">Export</div>
      <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
        {sheetWidthMm != null && sheetWidthMm > 0
          ? 'Export from layout (current arrangement). Tiled PDF uses the layout sheet width.'
          : 'Export a file to share or print.'}
      </div>
    </>
  )

  return (
    <DialogShell open={open} onClose={onClose} header={exportHeader} maxWidth="max-w-2xl" ariaLabel="Export">
      <div className="overflow-auto flex flex-col" style={{ gap: 'var(--space-4)' }}>
          <div className="flex flex-wrap items-end" style={{ gap: 'var(--space-2)' }}>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Preset</span>
              <select
                className="input-base px-3 py-2 text-small focus-outline"
                style={{ width: 192 }}
                value=""
                onChange={(e) => {
                  const id = e.target.value
                  e.target.value = ''
                  if (!id) return
                  const p = presets.find((x) => x.id === id)
                  if (p) applyPreset(p.data)
                }}
                aria-label="Apply saved preset"
              >
                <option value="">Apply preset…</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small"
              onClick={() => setPresetNamePromptOpen(true)}
            >
              Save current…
            </button>
            <PromptDialog
              open={presetNamePromptOpen}
              title="Preset name"
              defaultValue="A4 tiled with grain"
              submitLabel="Save"
              onSubmit={(name) => {
                setPresetNamePromptOpen(false)
                if (name != null && name.trim() !== '') {
                  saveExportPreset(name.trim(), captureCurrentAsPresetData())
                  setPresets(getExportPresets())
                }
              }}
              onCancel={() => setPresetNamePromptOpen(false)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="input-base w-full px-3 py-2 text-small focus-outline"
                aria-label="Export format"
              >
                <option value="pdf">PDF</option>
                {showGradedOption && (
                  <option value="pdf-graded">PDF (graded — one page per size)</option>
                )}
                <option value="svg">SVG</option>
                <option value="png">PNG</option>
                {settings.expertMode && (
                  <>
                    <option value="dxf">DXF</option>
                    <option value="dxf-clo3d">DXF (CLO3D)</option>
                    <option value="eps">EPS</option>
                    <option value="ps">PostScript</option>
                    <option value="obj">OBJ</option>
                  </>
                )}
              </select>
            </label>

            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Paper</span>
              <select
                value={paperSize}
                onChange={(e) => {
                  const v = e.target.value as PaperSize
                  setPaperSize(v)
                  if (v === 'A0') setTiled(false)
                }}
                className="input-base w-full px-3 py-2 text-small focus-outline"
                disabled={!isPdf || format === 'pdf-graded'}
                title={!isPdf ? 'Paper size is only used for PDF export' : (paperSize === 'A0' ? 'A0: single sheet (copyshop)' : (tiled ? 'Paper size for tiled export' : 'Paper size is only used for tiled export'))}
                aria-label="Paper size"
              >
                <option value="A4">A4</option>
                <option value="A1">A1</option>
                <option value="A0">A0 (single sheet / copyshop)</option>
                <option value="Letter">Letter</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
            <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input type="checkbox" className="checkbox-ds" checked={tiled} onChange={(e) => setTiled(e.target.checked)} disabled={!isPdf || format === 'pdf-graded' || paperSize === 'A0'} title={paperSize === 'A0' ? 'A0 uses single sheet' : undefined} aria-label="Tiled (multi-page)" />
              Tiled (multi-page)
            </label>
            <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input type="checkbox" className="checkbox-ds" checked={includeSeamAllowance} onChange={(e) => setIncludeSeamAllowance(e.target.checked)} aria-label="Seam allowance" />
              Seam allowance
            </label>
            <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input type="checkbox" className="checkbox-ds" checked={includeGrainlines} onChange={(e) => setIncludeGrainlines(e.target.checked)} aria-label="Grainlines" />
              Grainlines
            </label>
            <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input type="checkbox" className="checkbox-ds" checked={includeNotches} onChange={(e) => setIncludeNotches(e.target.checked)} aria-label="Notches" />
              Notches
            </label>
            <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input type="checkbox" className="checkbox-ds" checked={includePieceLabels} onChange={(e) => setIncludePieceLabels(e.target.checked)} aria-label="Piece labels" />
              Piece labels
            </label>
            {isPdf && tiled && (
              <>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includeRegistrationMarks} onChange={(e) => setIncludeRegistrationMarks(e.target.checked)} aria-label="Registration marks" />
                  Registration marks
                </label>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includePageNumbers} onChange={(e) => setIncludePageNumbers(e.target.checked)} aria-label="Page numbers" />
                  Page numbers
                </label>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includeTestSquare} onChange={(e) => setIncludeTestSquare(e.target.checked)} aria-label="Measurement test square" />
                  Measurement test square
                </label>
                {includeTestSquare && (
                  <label className="block text-small">
                    <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Test square size (mm)</span>
                    <input
                      type="number"
                      min={10}
                      max={200}
                      value={testSquareSizeMm}
                      onChange={(e) => setTestSquareSizeMm(Math.max(10, Math.min(200, Number(e.target.value) || 100)))}
                      className="input-base px-2 py-1.5 text-small font-mono focus-outline"
                      style={{ width: 96 }}
                      aria-label="Test square size in mm"
                    />
                  </label>
                )}
              </>
            )}
            {isPdf && (
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={paperless} onChange={(e) => setPaperless(e.target.checked)} aria-label="Paperless (grid for transfer to fabric)" />
                Paperless (grid for transfer to fabric)
              </label>
            )}
          </div>

          {showSizeToggles && (
            <div style={{ borderTop: '1px solid var(--color-border-subtle)', paddingTop: 'var(--space-3)' }}>
              <div className="text-small font-medium" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>Sizes to include</div>
              <div className="flex flex-wrap" style={{ gap: 'var(--space-3)' }}>
                {gradingSizes.map((sizeName) => (
                  <label key={sizeName} className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                    <input
                      type="checkbox"
                      className="checkbox-ds"
                      checked={selectedSizes.includes(sizeName)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedSizes((prev) => [...prev, sizeName].sort((a, b) => gradingSizes.indexOf(a) - gradingSizes.indexOf(b)))
                        } else {
                          setSelectedSizes((prev) => prev.filter((s) => s !== sizeName))
                        }
                      }}
                    />
                    {sizeName}
                  </label>
                ))}
              </div>
            </div>
          )}

          {format === 'pdf' && (
            <div style={{ borderTop: '1px solid var(--color-border-subtle)', paddingTop: 'var(--space-3)', marginTop: 'var(--space-3)' }}>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={techPackPage} onChange={(e) => setTechPackPage(e.target.checked)} aria-label="Tech pack page (materials, cut list)" />
                Tech pack page (materials, cut list)
              </label>
              {techPackPage && (
                <div className="grid grid-cols-1" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  <label className="block text-small">
                    <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Materials (optional)</span>
                    <textarea
                      className="input-base w-full px-3 py-2 text-small focus-outline"
                      style={{ minHeight: 60 }}
                      placeholder="e.g. 1.5 m main fabric, 0.5 m lining"
                      value={techPackMaterials}
                      onChange={(e) => setTechPackMaterials(e.target.value)}
                      rows={2}
                      aria-label="Tech pack materials"
                    />
                  </label>
                  <label className="block text-small">
                    <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Cut list (optional)</span>
                    <textarea
                      className="input-base w-full px-3 py-2 text-small focus-outline"
                      style={{ minHeight: 60 }}
                      placeholder="e.g. Front x 1, Back x 2"
                      value={techPackCutList}
                      onChange={(e) => setTechPackCutList(e.target.value)}
                      rows={2}
                      aria-label="Tech pack cut list"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {format === 'dxf' && (
            <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>DXF variant</span>
                <select
                  value={dxfVariant}
                  onChange={(e) => setDxfVariant(e.target.value as 'R12' | 'R2000')}
                  className="input-base w-full px-3 py-2 text-small focus-outline"
                  aria-label="DXF variant"
                >
                  <option value="R12">R12 (AC1009)</option>
                  <option value="R2000">R2000+ (AC1015)</option>
                </select>
              </label>
            </div>
          )}

          {format === 'png' && (
            <div className="grid grid-cols-1 sm:grid-cols-3" style={{ gap: 'var(--space-3)' }}>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>DPI</span>
                <input
                  type="number"
                  min={36}
                  max={1200}
                  value={pngDpi}
                  onChange={(e) => setPngDpi(Number(e.target.value) || 300)}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  aria-label="PNG DPI"
                />
              </label>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Background</span>
                <select
                  value={pngBackground}
                  onChange={(e) => setPngBackground(e.target.value as 'transparent' | 'white')}
                  className="input-base w-full px-3 py-2 text-small focus-outline"
                  aria-label="PNG background"
                >
                  <option value="transparent">Transparent</option>
                  <option value="white">White</option>
                </select>
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3" style={{ gap: 'var(--space-3)' }}>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Scale</span>
              <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={scalePercent}
                  onChange={(e) => setScalePercent(Number(e.target.value) || 100)}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  disabled={!isPdf}
                  aria-label="Scale percent"
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>%</span>
              </div>
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Margin ({settings.units})</span>
              <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <input
                  type="number"
                  min={0}
                  step={settings.units === 'in' ? 0.1 : 1}
                  value={marginMm ? mmToUnit(marginMm, settings.units) : 0}
                  onChange={(e) => setMarginMm(Math.max(0, unitToMm(Number(e.target.value) || 0, settings.units)))}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  disabled={!isPdf}
                  aria-label={`Margin in ${settings.units}`}
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>{settings.units}</span>
              </div>
            </label>
            {validationResult && validationResult.issues.length > 0 && (
              <div className="panel-chrome flex flex-col" style={{ padding: 'var(--space-3)', gap: 'var(--space-2)', borderColor: 'var(--color-warning)' }}>
                <div className="text-small font-medium" style={{ color: 'var(--color-text)' }}>
                  {validationResult.issues.length} validation issue{validationResult.issues.length === 1 ? '' : 's'} found
                </div>
                <ul className="list-disc list-inside text-small space-y-0.5" style={{ color: 'var(--color-text-muted)' }}>
                  {validationResult.issues.slice(0, 8).map((issue: ValidationIssue) => (
                    <li key={`${issue.pieceId ?? ''}-${issue.code}-${issue.message}`}>
                      <span style={{ color: issue.severity === 'error' ? 'var(--color-error)' : 'inherit' }}>{issue.message}</span>
                    </li>
                  ))}
                  {validationResult.issues.length > 8 && (
                    <li>… and {validationResult.issues.length - 8} more</li>
                  )}
                </ul>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={blockExportOnErrors} onChange={(e) => setBlockExportOnErrors(e.target.checked)} aria-label="Block export when there are errors" />
                  Block export when there are errors
                </label>
              </div>
            )}
            <div className="flex items-end">
              <button
                type="button"
                className="btn-primary w-full px-4 py-2 text-small disabled:opacity-50"
                disabled={!canExport}
                onClick={() => void exportFile()}
              >
                {busy ? 'Exporting…' : t('common.export')}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center justify-between panel-chrome" style={{ gap: 'var(--space-3)', padding: 'var(--space-3)', borderColor: 'var(--color-error)', background: 'var(--color-surface)' }} role="alert">
              <span className="text-small min-w-0" style={{ color: 'var(--color-error)' }}>{error}</span>
              <button type="button" className="btn-secondary px-3 py-1.5 text-small shrink-0" onClick={() => setError(null)} aria-label={t('common.dismiss')}>
                {t('common.dismiss')}
              </button>
            </div>
          )}
      </div>
    </DialogShell>
  )
}

