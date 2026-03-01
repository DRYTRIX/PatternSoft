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
  const isPdf = format === 'pdf' || format === 'pdf-graded'
  const showGradedOption = grading && (grading.sizes?.length ?? 0) > 1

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
  })

  useEffect(() => {
    if (!open) return
    setError(null)
    setBusy(false)
    setFormat('pdf')
    setPaperSize(defaultPaperSize)
    setTiled(true)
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
  }, [defaultIncludeSeamAllowance, defaultPaperSize, defaultScalePercent, open])

  const canExport = useMemo(() => {
    if (busy) return false
    return pieces.some((p) => (p.points?.length ?? 0) > 0)
  }, [busy, format, pieces])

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
        Export a file to share or print.
      </div>
    </>
  )

  return (
    <DialogShell open={open} onClose={onClose} header={exportHeader} maxWidth="max-w-2xl" ariaLabel="Export">
      <div className="space-y-4 overflow-auto">
          <div className="flex flex-wrap items-end gap-2">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Preset</span>
              <select
                className="input-base px-3 py-2 text-small w-48"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="input-base w-full px-3 py-2 text-small"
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
                onChange={(e) => setPaperSize(e.target.value as PaperSize)}
                className="input-base w-full px-3 py-2 text-small"
                disabled={(!isPdf || format === 'pdf-graded') || !tiled}
                title={!isPdf ? 'Paper size is only used for PDF export' : (tiled ? 'Paper size for tiled export' : 'Paper size is only used for tiled export')}
                aria-label="Paper size"
              >
                <option value="A4">A4</option>
                <option value="A1">A1</option>
                <option value="A0">A0</option>
                <option value="Letter">Letter</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input type="checkbox" checked={tiled} onChange={(e) => setTiled(e.target.checked)} disabled={!isPdf || format === 'pdf-graded'} />
              Tiled (multi-page)
            </label>
            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input
                type="checkbox"
                checked={includeSeamAllowance}
                onChange={(e) => setIncludeSeamAllowance(e.target.checked)}
              />
              Seam allowance
            </label>
            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input
                type="checkbox"
                checked={includeGrainlines}
                onChange={(e) => setIncludeGrainlines(e.target.checked)}
              />
              Grainlines
            </label>
            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input
                type="checkbox"
                checked={includeNotches}
                onChange={(e) => setIncludeNotches(e.target.checked)}
              />
              Notches
            </label>
            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input
                type="checkbox"
                checked={includePieceLabels}
                onChange={(e) => setIncludePieceLabels(e.target.checked)}
              />
              Piece labels
            </label>
            {isPdf && (
              <label className="flex items-center gap-2 text-small cursor-pointer">
                <input
                  type="checkbox"
                  checked={paperless}
                  onChange={(e) => setPaperless(e.target.checked)}
                />
                Paperless (grid for transfer to fabric)
              </label>
            )}
          </div>

          {format === 'pdf' && (
            <div className="border-t pt-3 mt-3" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <label className="flex items-center gap-2 text-small cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={techPackPage}
                  onChange={(e) => setTechPackPage(e.target.checked)}
                />
                Tech pack page (materials, cut list)
              </label>
              {techPackPage && (
                <div className="grid grid-cols-1 gap-2 mt-2">
                  <label className="block text-small">
                    <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Materials (optional)</span>
                    <textarea
                      className="input-base w-full px-3 py-2 text-small min-h-[60px]"
                      placeholder="e.g. 1.5 m main fabric, 0.5 m lining"
                      value={techPackMaterials}
                      onChange={(e) => setTechPackMaterials(e.target.value)}
                      rows={2}
                    />
                  </label>
                  <label className="block text-small">
                    <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Cut list (optional)</span>
                    <textarea
                      className="input-base w-full px-3 py-2 text-small min-h-[60px]"
                      placeholder="e.g. Front x 1, Back x 2"
                      value={techPackCutList}
                      onChange={(e) => setTechPackCutList(e.target.value)}
                      rows={2}
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {format === 'dxf' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>DXF variant</span>
                <select
                  value={dxfVariant}
                  onChange={(e) => setDxfVariant(e.target.value as 'R12' | 'R2000')}
                  className="input-base w-full px-3 py-2 text-small"
                >
                  <option value="R12">R12 (AC1009)</option>
                  <option value="R2000">R2000+ (AC1015)</option>
                </select>
              </label>
            </div>
          )}

          {format === 'png' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>DPI</span>
                <input
                  type="number"
                  min={36}
                  max={1200}
                  value={pngDpi}
                  onChange={(e) => setPngDpi(Number(e.target.value) || 300)}
                  className="input-base w-full px-3 py-2 text-small font-mono"
                />
              </label>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Background</span>
                <select
                  value={pngBackground}
                  onChange={(e) => setPngBackground(e.target.value as 'transparent' | 'white')}
                  className="input-base w-full px-3 py-2 text-small"
                >
                  <option value="transparent">Transparent</option>
                  <option value="white">White</option>
                </select>
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Scale</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={scalePercent}
                  onChange={(e) => setScalePercent(Number(e.target.value) || 100)}
                  className="input-base w-full px-3 py-2 text-small font-mono"
                  disabled={!isPdf}
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>%</span>
              </div>
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Margin ({settings.units})</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step={settings.units === 'in' ? 0.1 : 1}
                  value={marginMm ? mmToUnit(marginMm, settings.units) : 0}
                  onChange={(e) => setMarginMm(Math.max(0, unitToMm(Number(e.target.value) || 0, settings.units)))}
                  className="input-base w-full px-3 py-2 text-small font-mono"
                  disabled={!isPdf}
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>{settings.units}</span>
              </div>
            </label>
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
            <div className="flex items-center justify-between gap-3 panel-chrome p-3" style={{ borderColor: 'var(--color-error)', background: 'var(--color-surface)' }}>
              <span className="text-small" style={{ color: 'var(--color-error)' }}>{error}</span>
              <button type="button" className="btn-secondary px-3 py-1.5 text-small shrink-0" onClick={() => setError(null)} aria-label={t('common.dismiss')}>
                {t('common.dismiss')}
              </button>
            </div>
          )}
      </div>
    </DialogShell>
  )
}

