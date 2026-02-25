import { useEffect, useMemo, useRef, useState } from 'react'
import type { PatternPiece } from '../types/visual'
import { exportPdfFromPieces, type PaperSize } from '../services/export/pdf'
import { isTauri, writeProjectFile } from '../services/repository'
import { tauriWriteBinaryFile } from '../services/tauriBinary'
import { exportSvgFromPieces } from '../services/export/svg'
import { exportDxfFromPieces } from '../services/export/dxf'
import { exportPngFromPieces } from '../services/export/png'
import { exportEpsFromPieces, exportPsFromPieces } from '../services/export/ps'
import { exportObjFromPieces } from '../services/export/obj'
import { DEFAULT_EXPORT_PRINT_OPTIONS } from '../services/exportPrintOptions'

type ExportFormat = 'pdf' | 'svg' | 'dxf' | 'png' | 'eps' | 'ps' | 'obj'

export function ExportDialog({
  open,
  onClose,
  title,
  pieces,
  defaultPaperSize,
  defaultScalePercent,
  defaultIncludeSeamAllowance,
}: {
  open: boolean
  onClose: () => void
  title: string
  pieces: PatternPiece[]
  defaultPaperSize: PaperSize
  defaultScalePercent: number
  defaultIncludeSeamAllowance: boolean
}) {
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
  const isPdf = format === 'pdf'

  const dialogRef = useRef<HTMLDivElement>(null)
  const previousActiveRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    previousActiveRef.current = document.activeElement as HTMLElement | null
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
        previousActiveRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    const raf = requestAnimationFrame(() => {
      const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      firstFocusable?.focus()
    })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKeyDown)
      previousActiveRef.current?.focus()
    }
  }, [onClose, open])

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
    setDxfVariant('R12')
    setPngDpi(300)
    setPngBackground('transparent')
  }, [defaultIncludeSeamAllowance, defaultPaperSize, defaultScalePercent, open])

  const canExport = useMemo(() => {
    if (busy) return false
    return pieces.some((p) => (p.points?.length ?? 0) > 0)
  }, [busy, format, pieces])

  if (!open) return null

  const close = () => {
    onClose()
    previousActiveRef.current?.focus()
  }

  const exportFile = async () => {
    setError(null)
    setBusy(true)
    try {
      const filenameBase = (title || 'pattern').trim() || 'pattern'
      const safe = filenameBase.replace(/[<>:"/\\\\|?*\\u0000-\\u001F]/g, '_').slice(0, 80) || 'pattern'
      const ext =
        format === 'pdf' ? 'pdf'
          : format === 'svg' ? 'svg'
            : format === 'dxf' ? 'dxf'
              : format === 'png' ? 'png'
                : format === 'eps' ? 'eps'
                  : format === 'ps' ? 'ps'
                    : 'obj'
      const filename = `${safe}.${ext}`

      if (format === 'pdf') {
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
        if (format === 'dxf') {
          const dxf = exportDxfFromPieces({
            pieces,
            includeSeamAllowance,
            includeGrainlines,
            includeNotches,
            variant: dxfVariant,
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

      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      style={{ background: 'rgba(0,0,0,0.35)' }}
    >
      <div ref={dialogRef} className="panel-chrome w-full max-w-2xl overflow-auto" style={{ background: 'var(--color-surface)' }}>
        <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <div>
            <div className="text-panel-title">Export</div>
            <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Export a file to share or print.
            </div>
          </div>
          <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={close}>
            Close
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="input-base w-full px-3 py-2 text-small"
              >
                <option value="pdf">PDF</option>
                <option value="svg">SVG</option>
                <option value="dxf">DXF</option>
                <option value="png">PNG</option>
                <option value="eps">EPS</option>
                <option value="ps">PostScript</option>
                <option value="obj">OBJ</option>
              </select>
            </label>

            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Paper</span>
              <select
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value as PaperSize)}
                className="input-base w-full px-3 py-2 text-small"
                disabled={!isPdf || !tiled}
                title={!isPdf ? 'Paper size is only used for PDF export' : (tiled ? 'Paper size for tiled export' : 'Paper size is only used for tiled export')}
              >
                <option value="A4">A4</option>
                <option value="Letter">Letter</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input type="checkbox" checked={tiled} onChange={(e) => setTiled(e.target.checked)} disabled={!isPdf} />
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
          </div>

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
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Margin</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={marginMm}
                  onChange={(e) => setMarginMm(Math.max(0, Number(e.target.value) || 0))}
                  className="input-base w-full px-3 py-2 text-small font-mono"
                  disabled={!isPdf}
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>mm</span>
              </div>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                className="btn-primary w-full px-4 py-2 text-small disabled:opacity-50"
                disabled={!canExport}
                onClick={() => void exportFile()}
              >
                {busy ? 'Exporting…' : 'Export'}
              </button>
            </div>
          </div>

          {error && (
            <div className="text-small" style={{ color: 'var(--color-error)' }}>
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

