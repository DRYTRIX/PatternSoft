import { useEffect, useMemo, useState } from 'react'
import { LengthInput } from '../ui/LengthInput'
import { Button } from '../ui/Button'
import type { GradingTable, PatternPiece } from '../types/visual'
import type { PaperSize } from '../services/export/pdf'
import { isTauri, writeProjectFile } from '../services/repository'
import { tauriWriteBinaryFile } from '../services/tauriBinary'
import { exportSvgFromPieces } from '../services/export/svg'
import { exportDxfFromPieces } from '../services/export/dxf'
import { exportHpglFromPieces } from '../services/export/hpgl'
import { buildTechPackData } from '../services/export/specSheet'
import { exportPngFromPieces } from '../services/export/png'
import { exportEpsFromPieces } from '../services/export/ps'
import { DEFAULT_EXPORT_PRINT_OPTIONS } from '../services/exportPrintOptions'
import { getExportPresets, saveExportPreset, type ExportPresetData, type ExportPresetRecord } from '../services/exportPresets'
import { validateForProduction } from '../services/validation'
import { ValidationPanel } from './ValidationPanel'
import { SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import { useSettings } from '../context/SettingsContext'
import { PromptDialog } from './PromptDialog'
import { DialogShell } from './DialogShell'
import { mmToUnit, unitToMm } from '../utils/units'
import { markUsed } from '../services/census'
import { safeFileStem } from '../utils/fileName'
import { t } from '../i18n'

type ExportFormat = 'pdf' | 'pdf-graded' | 'svg' | 'dxf' | 'dxf-clo3d' | 'png' | 'eps' | 'obj' | 'hpgl' | 'techpack'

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
  const [dxfLayerScheme, setDxfLayerScheme] = useState<'named' | 'astm'>('named')
  const [pngDpi, setPngDpi] = useState<number>(300)
  const [pngBackground, setPngBackground] = useState<'transparent' | 'white'>('transparent')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [presets, setPresets] = useState<ExportPresetRecord[]>([])
  const [paperless, setPaperless] = useState(false)
  const [techPackPage, setTechPackPage] = useState(false)
  const [techPackMaterials, setTechPackMaterials] = useState('')
  const [techPackCutList, setTechPackCutList] = useState('')
  const [presetNamePromptOpen, setPresetNamePromptOpen] = useState(false)
  const [blockExportOnErrors, setBlockExportOnErrors] = useState(false)
  const [includeRegistrationMarks, setIncludeRegistrationMarks] = useState(true)
  const [includePageNumbers, setIncludePageNumbers] = useState(true)
  // On by default: home printers often shrink to fit, and a test square catches it before cutting.
  const [includeTestSquare, setIncludeTestSquare] = useState(true)
  const [testSquareSizeMm, setTestSquareSizeMm] = useState(settings.units === 'in' ? 50.8 : 50)
  const [includeCuttingList, setIncludeCuttingList] = useState(true)
  const [selectedSizes, setSelectedSizes] = useState<string[]>([])
  const isPdf = format === 'pdf' || format === 'pdf-graded'
  const showGradedOption = grading && (grading.sizes?.length ?? 0) > 1
  const gradingSizes = (grading?.sizes?.length ?? 0) > 0 ? grading!.sizes! : [grading?.baseSize ?? 'One']
  const showSizeToggles = showGradedOption && format === 'pdf-graded'
  // Seam allowance/grainlines/notches are only read by these exporters; dxf-clo3d forces them
  // on regardless of the checkboxes, so showing (disabled) controls for it would be misleading.
  const showLayerToggles = format === 'pdf' || format === 'pdf-graded' || format === 'svg' || format === 'png' || format === 'dxf' || format === 'hpgl'
  // Piece labels has no HPGL/DXF equivalent — only the raster/vector page formats draw them.
  const showPieceLabelsToggle = format === 'pdf' || format === 'pdf-graded' || format === 'svg' || format === 'png'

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
    setMarginMm(data.marginMm != null ? Number(data.marginMm) : DEFAULT_EXPORT_PRINT_OPTIONS.marginMm)
    setIncludeSeamAllowance(Boolean(data.includeSeamAllowance))
    setIncludeGrainlines(Boolean(data.includeGrainlines))
    setIncludeNotches(Boolean(data.includeNotches))
    setIncludePieceLabels(Boolean(data.includePieceLabels))
    if (data.paperless != null) setPaperless(Boolean(data.paperless))
    if (data.dxfVariant) setDxfVariant(data.dxfVariant as 'R12' | 'R2000')
    if (data.dxfLayerScheme) setDxfLayerScheme(data.dxfLayerScheme as 'named' | 'astm')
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
    dxfLayerScheme,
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
    setIncludeTestSquare(true)
    setTestSquareSizeMm(settings.units === 'in' ? 50.8 : 50)
    setIncludeCuttingList(true)
    const sizes = (grading?.sizes?.length ?? 0) > 0 ? grading!.sizes! : [grading?.baseSize ?? 'One']
    setSelectedSizes(sizes)
    getExportPresets().then(setPresets).catch(() => setPresets([]))
  }, [defaultIncludeSeamAllowance, defaultPaperSize, defaultScalePercent, grading, open, settings.units])

  const canExport = useMemo(() => {
    if (busy) return false
    if (blockExport) return false
    return pieces.some((p) => (p.points?.length ?? 0) > 0)
  }, [busy, blockExport, pieces])

  if (!open) return null

  const exportFile = async () => {
    setError(null)
    setBusy(true)
    try {
      const filenameBase = (title || 'pattern').trim() || 'pattern'
      const safe = safeFileStem(filenameBase)
      const ext =
        format === 'pdf' || format === 'pdf-graded' || format === 'techpack' ? 'pdf'
          : format === 'svg' ? 'svg'
            : format === 'dxf' || format === 'dxf-clo3d' ? 'dxf'
              : format === 'png' ? 'png'
                : format === 'eps' ? 'eps'
                  : format === 'hpgl' ? 'plt'
                    : 'obj'
      const filename = `${safe}.${ext}`
      markUsed(
        'exports',
        format === 'pdf' ? (tiled ? 'pdf_tiled' : 'pdf')
          : format === 'pdf-graded' ? 'pdf'
            : format === 'dxf-clo3d' ? 'dxf'
              : format,
      )

      if (format === 'pdf-graded' && grading) {
        const piecesToGrade = (basePieces ?? pieces).filter((p) => (p.points?.length ?? 0) > 0)
        const { exportGradedPdfFromPieces } = await import('../services/export/pdf')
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
      } else if (format === 'techpack') {
        const g = grading ?? SINGLE_SIZE_GRADING
        const data = buildTechPackData(pieces, g, title)
        const { exportTechPackPdf } = await import('../services/export/techPackPdf')
        const bytes = await exportTechPackPdf({ data, pieces, notes: patternNotes })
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
        const { exportPdfFromPieces } = await import('../services/export/pdf')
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
          units: settings.units,
          includeCuttingList: tiled && includeCuttingList,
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
            layerScheme: format === 'dxf-clo3d' ? 'named' : dxfLayerScheme,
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
            const path = await dialog!.save({ defaultPath: filename, filters: [{ name: 'EPS / PostScript', extensions: ['eps'] }] })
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
        } else if (format === 'hpgl') {
          const hpgl = exportHpglFromPieces({ pieces, includeSeamAllowance, includeGrainlines, includeNotches })
          const dialog = isTauri() ? await import('@tauri-apps/plugin-dialog') : null
          if (isTauri()) {
            const path = await dialog!.save({ defaultPath: filename, filters: [{ name: 'HP-GL', extensions: ['plt', 'hpgl'] }] })
            if (!path) return
            await writeProjectFile(String(path), hpgl)
          } else {
            const blob = new Blob([hpgl], { type: 'text/plain' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = filename
            a.click()
            URL.revokeObjectURL(url)
          }
        } else {
          const { exportObjFromPieces } = await import('../services/export/obj')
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
      const msg = e instanceof Error ? e.message : t('Export failed')
      const lower = msg.toLowerCase()
      const friendly =
        !pieces?.length || pieces.every((p) => !(p.points?.length))
          ? t('Add at least one piece with points, then try again.')
          : lower.includes('measurement') || lower.includes('required')
            ? t('Check that measurements and options are valid, then try again.')
            : msg
      setError(friendly)
    } finally {
      setBusy(false)
    }
  }

  const exportHeader = (
    <>
      <div className="text-panel-title">{t('Export')}</div>
      <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
        {sheetWidthMm != null && sheetWidthMm > 0
          ? t('Export from layout (current arrangement). Tiled PDF uses the layout sheet width.')
          : t('Export a file to share or print.')}
      </div>
    </>
  )

  return (
    <DialogShell open={open} onClose={onClose} header={exportHeader} maxWidth="max-w-2xl" ariaLabel={t('Export')}>
      <div className="overflow-auto flex flex-col" style={{ gap: 'var(--space-4)' }}>
          <div className="flex flex-wrap items-end" style={{ gap: 'var(--space-2)' }}>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Preset')}</span>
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
                aria-label={t('Apply saved preset')}
              >
                <option value="">{t('Apply preset…')}</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <Button
              onClick={() => setPresetNamePromptOpen(true)}
            >
              {t('Save current…')}
            </Button>
            <PromptDialog
              open={presetNamePromptOpen}
              title={t('Preset name')}
              defaultValue="A4 tiled with grain"
              submitLabel={t('Save')}
              onSubmit={(name) => {
                setPresetNamePromptOpen(false)
                if (name != null && name.trim() !== '') {
                  void saveExportPreset(name.trim(), captureCurrentAsPresetData()).then(() => getExportPresets()).then(setPresets)
                }
              }}
              onCancel={() => setPresetNamePromptOpen(false)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Format')}</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="input-base w-full px-3 py-2 text-small focus-outline"
                aria-label={t('Export format')}
              >
                <option value="pdf">PDF</option>
                {showGradedOption && (
                  <option value="pdf-graded">{t('PDF (graded — one page per size)')}</option>
                )}
                <option value="svg">SVG</option>
                <option value="png">PNG</option>
                <option value="techpack">{t('Tech pack (PDF)')}</option>
                {settings.expertMode && (
                  <>
                    <option value="dxf">DXF</option>
                    <option value="dxf-clo3d">{t('DXF (CLO3D)')}</option>
                    <option value="hpgl">{t('HP-GL (plotter)')}</option>
                    <option value="eps">{t('EPS / PostScript')}</option>
                    <option value="obj">OBJ</option>
                  </>
                )}
              </select>
            </label>

            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Paper')}</span>
              <select
                value={paperSize}
                onChange={(e) => {
                  const v = e.target.value as PaperSize
                  setPaperSize(v)
                  if (v === 'A0') setTiled(false)
                }}
                className="input-base w-full px-3 py-2 text-small focus-outline"
                disabled={!isPdf || format === 'pdf-graded'}
                title={!isPdf ? t('Paper size is only used for PDF export') : (paperSize === 'A0' ? t('A0: single sheet (copyshop)') : (tiled ? t('Paper size for tiled export') : t('Paper size is only used for tiled export')))}
                aria-label={t('Paper size')}
              >
                <option value="A4">A4</option>
                <option value="A3">A3</option>
                <option value="A1">A1</option>
                <option value="A0">{t('A0 (single sheet / copyshop)')}</option>
                <option value="Letter">Letter</option>
                <option value="Tabloid">Tabloid</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
            <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input type="checkbox" className="checkbox-ds" checked={tiled} onChange={(e) => setTiled(e.target.checked)} disabled={!isPdf || format === 'pdf-graded' || paperSize === 'A0'} title={paperSize === 'A0' ? t('A0 uses single sheet') : undefined} aria-label={t('Tiled (multi-page)')} />
              {t('Tiled (multi-page)')}
            </label>
            {showLayerToggles && (
              <>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includeSeamAllowance} onChange={(e) => setIncludeSeamAllowance(e.target.checked)} aria-label={t('Seam allowance')} />
                  {t('Seam allowance')}
                </label>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includeGrainlines} onChange={(e) => setIncludeGrainlines(e.target.checked)} aria-label={t('Grainlines')} />
                  {t('Grainlines')}
                </label>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includeNotches} onChange={(e) => setIncludeNotches(e.target.checked)} aria-label={t('Notches')} />
                  {t('Notches')}
                </label>
              </>
            )}
            {showPieceLabelsToggle && (
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={includePieceLabels} onChange={(e) => setIncludePieceLabels(e.target.checked)} aria-label={t('Piece labels')} />
                {t('Piece labels')}
              </label>
            )}
            {isPdf && tiled && (
              <>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includeRegistrationMarks} onChange={(e) => setIncludeRegistrationMarks(e.target.checked)} aria-label={t('Registration marks')} />
                  {t('Registration marks')}
                </label>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includePageNumbers} onChange={(e) => setIncludePageNumbers(e.target.checked)} aria-label={t('Page numbers')} />
                  {t('Page numbers')}
                </label>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includeCuttingList} onChange={(e) => setIncludeCuttingList(e.target.checked)} aria-label={t('Cover page with cutting list')} />
                  {t('Cover page (cutting list, fabric needed)')}
                </label>
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={includeTestSquare} onChange={(e) => setIncludeTestSquare(e.target.checked)} aria-label={t('Measurement test square')} />
                  {t('Test square, to check the print scale')}
                </label>
                {includeTestSquare && (
                  <label className="flex items-center text-small" style={{ gap: 'var(--space-2)' }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>{t('Square size')}</span>
                    <LengthInput
                      valueMm={testSquareSizeMm}
                      units={settings.units}
                      minMm={10}
                      width={96}
                      ariaLabel={t('Test square size')}
                      onCommit={(mm) => setTestSquareSizeMm(Math.max(10, Math.min(200, mm)))}
                    />
                  </label>
                )}
              </>
            )}
            {isPdf && (
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={paperless} onChange={(e) => setPaperless(e.target.checked)} aria-label={t('Paperless (grid for transfer to fabric)')} />
                {t('Paperless (grid for transfer to fabric)')}
              </label>
            )}
          </div>

          {showSizeToggles && (
            <div style={{ borderTop: '1px solid var(--color-border-subtle)', paddingTop: 'var(--space-3)' }}>
              <div className="text-small font-medium" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>{t('Sizes to include')}</div>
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
                <input type="checkbox" className="checkbox-ds" checked={techPackPage} onChange={(e) => setTechPackPage(e.target.checked)} aria-label={t('Tech pack page (materials, cut list)')} />
                {t('Tech pack page (materials, cut list)')}
              </label>
              {techPackPage && (
                <div className="grid grid-cols-1" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  <label className="block text-small">
                    <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Materials (optional)')}</span>
                    <textarea
                      className="input-base w-full px-3 py-2 text-small focus-outline"
                      style={{ minHeight: 60 }}
                      placeholder={t('e.g. 1.5 m main fabric, 0.5 m lining')}
                      value={techPackMaterials}
                      onChange={(e) => setTechPackMaterials(e.target.value)}
                      rows={2}
                      aria-label={t('Tech pack materials')}
                    />
                  </label>
                  <label className="block text-small">
                    <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Cut list (optional)')}</span>
                    <textarea
                      className="input-base w-full px-3 py-2 text-small focus-outline"
                      style={{ minHeight: 60 }}
                      placeholder={t('e.g. Front x 1, Back x 2')}
                      value={techPackCutList}
                      onChange={(e) => setTechPackCutList(e.target.value)}
                      rows={2}
                      aria-label={t('Tech pack cut list')}
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {format === 'dxf' && (
            <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('DXF variant')}</span>
                <select
                  value={dxfVariant}
                  onChange={(e) => setDxfVariant(e.target.value as 'R12' | 'R2000')}
                  className="input-base w-full px-3 py-2 text-small focus-outline"
                  aria-label={t('DXF variant')}
                >
                  <option value="R12">{t('R12 (AC1009)')}</option>
                  <option value="R2000">{t('R2000+ (AC1015)')}</option>
                </select>
              </label>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Layer scheme')}</span>
                <select
                  value={dxfLayerScheme}
                  onChange={(e) => setDxfLayerScheme(e.target.value as 'named' | 'astm')}
                  className="input-base w-full px-3 py-2 text-small focus-outline"
                  aria-label={t('DXF layer scheme')}
                  title={
                    dxfLayerScheme === 'astm'
                      ? t('Numbered layers per ASTM D6673 / AAMA (1=boundary, 4=notch, 7=grainline, 14=sew line) — for cut-room CAM/nesting software')
                      : t('Named layers (PATTERN/SEAM_ALLOW/GRAINLINE/NOTCH)')
                  }
                >
                  <option value="named">{t('Named (PATTERN/SEAM_ALLOW/…)')}</option>
                  <option value="astm">{t('ASTM/AAMA numbered layers')}</option>
                </select>
              </label>
            </div>
          )}

          {format === 'png' && (
            <div className="grid grid-cols-1 sm:grid-cols-3" style={{ gap: 'var(--space-3)' }}>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('DPI')}</span>
                <input
                  type="number"
                  min={36}
                  max={1200}
                  value={pngDpi}
                  onChange={(e) => setPngDpi(Number(e.target.value) || 300)}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  aria-label={t('PNG DPI')}
                />
              </label>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Background')}</span>
                <select
                  value={pngBackground}
                  onChange={(e) => setPngBackground(e.target.value as 'transparent' | 'white')}
                  className="input-base w-full px-3 py-2 text-small focus-outline"
                  aria-label={t('PNG background')}
                >
                  <option value="transparent">{t('Transparent')}</option>
                  <option value="white">{t('White')}</option>
                </select>
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3" style={{ gap: 'var(--space-3)' }}>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Scale')}</span>
              <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={scalePercent}
                  onChange={(e) => setScalePercent(Number(e.target.value) || 100)}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  disabled={!isPdf}
                  aria-label={t('Scale percent')}
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>%</span>
              </div>
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Margin ({0})', settings.units)}</span>
              <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <input
                  type="number"
                  min={0}
                  step={settings.units === 'in' ? 0.1 : 1}
                  value={marginMm ? mmToUnit(marginMm, settings.units) : 0}
                  onChange={(e) => setMarginMm(Math.max(0, unitToMm(Number(e.target.value) || 0, settings.units)))}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  disabled={!isPdf}
                  aria-label={t('Margin in {0}', settings.units)}
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>{settings.units}</span>
              </div>
            </label>
            {validationResult && validationResult.issues.length > 0 && (
              <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
                <ValidationPanel result={validationResult} showValidateButton={false} />
                <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                  <input type="checkbox" className="checkbox-ds" checked={blockExportOnErrors} onChange={(e) => setBlockExportOnErrors(e.target.checked)} aria-label={t('Block export when there are errors')} />
                  {t('Block export when there are errors')}
                </label>
              </div>
            )}
            <div className="flex items-end">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={!canExport}
                onClick={() => void exportFile()}
              >
                {busy ? t('Exporting…') : t('Export')}
              </Button>
            </div>
          </div>

          {error && (
            <div className="flex items-center justify-between panel-chrome" style={{ gap: 'var(--space-3)', padding: 'var(--space-3)', borderColor: 'var(--color-error)', background: 'var(--color-surface)' }} role="alert">
              <span className="text-small min-w-0" style={{ color: 'var(--color-error)' }}>{error}</span>
              <span className="shrink-0">
                <Button size="sm" onClick={() => setError(null)} aria-label={t('Dismiss')}>
                  {t('Dismiss')}
                </Button>
              </span>
            </div>
          )}
      </div>
    </DialogShell>
  )
}

