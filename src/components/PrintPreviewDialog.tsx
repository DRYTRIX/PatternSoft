import { useEffect, useMemo, useState } from 'react'
import type { GradingTable, PatternPiece } from '../types/visual'
import { buildPrintSvgFromPieces, buildTiledPrintSvgsFromPieces, printPatternFromPieces, printPatternTiledFromPieces } from '../services/printPattern'
import { DEFAULT_EXPORT_PRINT_OPTIONS } from '../services/exportPrintOptions'
import { DialogShell } from './DialogShell'

export function PrintPreviewDialog({
  open,
  onClose,
  title,
  pieces,
  grading,
  sizeName,
  defaultPaperSize,
  defaultScalePercent,
}: {
  open: boolean
  onClose: () => void
  title: string
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  defaultPaperSize: 'A4' | 'A1' | 'A0' | 'Letter'
  defaultScalePercent: number
}) {
  const [tiled, setTiled] = useState(true)
  const [paperSize, setPaperSize] = useState<'A4' | 'A1' | 'A0' | 'Letter'>(defaultPaperSize)
  const [scalePercent, setScalePercent] = useState<number>(defaultScalePercent)
  const [marginMm, setMarginMm] = useState<number>(DEFAULT_EXPORT_PRINT_OPTIONS.marginMm)
  const [includeSeamAllowance, setIncludeSeamAllowance] = useState<boolean>(DEFAULT_EXPORT_PRINT_OPTIONS.includeSeamAllowance)
  const [includeGrainlines, setIncludeGrainlines] = useState<boolean>(DEFAULT_EXPORT_PRINT_OPTIONS.includeGrainlines)
  const [includeNotches, setIncludeNotches] = useState<boolean>(DEFAULT_EXPORT_PRINT_OPTIONS.includeNotches)
  const [includePieceLabels, setIncludePieceLabels] = useState<boolean>(DEFAULT_EXPORT_PRINT_OPTIONS.includePieceLabels)
  const [includeCutLines, setIncludeCutLines] = useState<boolean>(false)
  const [includeRegistrationMarks, setIncludeRegistrationMarks] = useState<boolean>(true)
  const [includeTilePieceLabels, setIncludeTilePieceLabels] = useState<boolean>(true)
  const [overlapMm, setOverlapMm] = useState<number>(15)
  const [pageIndex, setPageIndex] = useState(0)

  useEffect(() => {
    if (!open) return
    setPaperSize(defaultPaperSize)
    setScalePercent(defaultScalePercent)
    setTiled(true)
    setMarginMm(DEFAULT_EXPORT_PRINT_OPTIONS.marginMm)
    setIncludeSeamAllowance(DEFAULT_EXPORT_PRINT_OPTIONS.includeSeamAllowance)
    setIncludeGrainlines(DEFAULT_EXPORT_PRINT_OPTIONS.includeGrainlines)
    setIncludeNotches(DEFAULT_EXPORT_PRINT_OPTIONS.includeNotches)
    setIncludePieceLabels(DEFAULT_EXPORT_PRINT_OPTIONS.includePieceLabels)
    setIncludeCutLines(false)
    setIncludeRegistrationMarks(true)
    setIncludeTilePieceLabels(true)
    setOverlapMm(15)
    setPageIndex(0)
  }, [defaultPaperSize, defaultScalePercent, open])

  const preview = useMemo(() => {
    if (!tiled) {
      const svg = buildPrintSvgFromPieces({
        pieces,
        grading,
        sizeName,
        marginMm,
        includeSeamAllowance,
        includeGrainlines,
        includeNotches,
        includePieceLabels,
      })
      return { kind: 'single' as const, svg }
    }
    const res = buildTiledPrintSvgsFromPieces({
      pieces,
      grading,
      sizeName,
      paperSize,
      scalePercent,
      marginMm,
      includeSeamAllowance,
      includeGrainlines,
      includeNotches,
      includePieceLabels,
      includeCutLines,
      includeRegistrationMarks,
      includeTilePieceLabels,
      overlapMm,
    })
    return { kind: 'tiled' as const, ...res }
  }, [
    grading,
    includeCutLines,
    includeGrainlines,
    includeNotches,
    includePieceLabels,
    includeSeamAllowance,
    includeRegistrationMarks,
    includeTilePieceLabels,
    marginMm,
    overlapMm,
    paperSize,
    pieces,
    scalePercent,
    sizeName,
    tiled,
  ])

  if (!open) return null

  const doPrint = () => {
    if (tiled) {
      printPatternTiledFromPieces({
        title,
        pieces,
        grading,
        sizeName,
        paperSize,
        scalePercent,
        marginMm,
        includeSeamAllowance,
        includeGrainlines,
        includeNotches,
        includePieceLabels,
        includeCutLines,
        includeRegistrationMarks,
        includeTilePieceLabels,
        overlapMm,
      })
    } else {
      printPatternFromPieces({
        title,
        pieces,
        grading,
        sizeName,
        marginMm,
        includeSeamAllowance,
        includeGrainlines,
        includeNotches,
        includePieceLabels,
      })
    }
  }

  const currentSvg = preview.kind === 'single'
    ? preview.svg
    : preview.svgs[Math.max(0, Math.min(pageIndex, preview.svgs.length - 1))] ?? ''
  const totalPages = preview.kind === 'tiled' ? preview.svgs.length : 1

  const printHeader = (
    <div className="flex items-center justify-between gap-4 w-full">
      <div>
        <div className="text-panel-title">Print preview</div>
        <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          {title}
        </div>
      </div>
      <button type="button" className="btn-primary px-3 py-1.5 text-small" onClick={doPrint}>
        Print…
      </button>
    </div>
  )

  return (
    <DialogShell open={open} onClose={onClose} header={printHeader} maxWidth="max-w-5xl" ariaLabel="Print preview">
      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className="border-r p-4 space-y-3" style={{ borderColor: 'var(--color-border-subtle)' }}>
            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input type="checkbox" checked={tiled} onChange={(e) => { setTiled(e.target.checked); setPageIndex(0) }} />
              Tiled (multi-page)
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Paper</span>
                <select
                  value={paperSize}
                  onChange={(e) => { setPaperSize(e.target.value as 'A4' | 'A1' | 'A0' | 'Letter'); setPageIndex(0) }}
                  className="input-base w-full px-3 py-2 text-small"
                  disabled={!tiled}
                >
                  <option value="A4">A4</option>
                  <option value="A1">A1</option>
                  <option value="A0">A0</option>
                  <option value="Letter">Letter</option>
                </select>
              </label>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Scale</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={10}
                    max={500}
                    value={scalePercent}
                    onChange={(e) => { setScalePercent(Number(e.target.value) || 100); setPageIndex(0) }}
                    className="input-base w-full px-3 py-2 text-small font-mono"
                    disabled={!tiled}
                  />
                  <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>%</span>
                </div>
              </label>
            </div>

            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Margin</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={marginMm}
                  onChange={(e) => { setMarginMm(Math.max(0, Number(e.target.value) || 0)); setPageIndex(0) }}
                  className="input-base w-full px-3 py-2 text-small font-mono"
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>mm</span>
              </div>
            </label>

            <div className="grid grid-cols-1 gap-2 pt-2 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <label className="flex items-center gap-2 text-small cursor-pointer">
                <input type="checkbox" checked={includeSeamAllowance} onChange={(e) => setIncludeSeamAllowance(e.target.checked)} />
                Seam allowance
              </label>
              <label className="flex items-center gap-2 text-small cursor-pointer">
                <input type="checkbox" checked={includeGrainlines} onChange={(e) => setIncludeGrainlines(e.target.checked)} />
                Grainlines
              </label>
              <label className="flex items-center gap-2 text-small cursor-pointer">
                <input type="checkbox" checked={includeNotches} onChange={(e) => setIncludeNotches(e.target.checked)} />
                Notches
              </label>
              <label className="flex items-center gap-2 text-small cursor-pointer">
                <input type="checkbox" checked={includePieceLabels} onChange={(e) => setIncludePieceLabels(e.target.checked)} />
                Piece labels
              </label>
              <label className="flex items-center gap-2 text-small cursor-pointer">
                <input type="checkbox" checked={includeCutLines} onChange={(e) => setIncludeCutLines(e.target.checked)} disabled={!tiled} />
                Cut/trim lines
              </label>
              <label className="flex items-center gap-2 text-small cursor-pointer">
                <input type="checkbox" checked={includeRegistrationMarks} onChange={(e) => setIncludeRegistrationMarks(e.target.checked)} disabled={!tiled} />
                Registration marks
              </label>
              <label className="flex items-center gap-2 text-small cursor-pointer">
                <input type="checkbox" checked={includeTilePieceLabels} onChange={(e) => setIncludeTilePieceLabels(e.target.checked)} disabled={!tiled} />
                Tile &amp; piece labels
              </label>
              {tiled && (
                <label className="block text-small">
                  <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Overlap (mm)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={overlapMm}
                    onChange={(e) => setOverlapMm(Math.max(0, Math.min(30, Number(e.target.value) || 0)))}
                    className="input-base w-full px-3 py-2 text-small font-mono"
                  />
                </label>
              )}
            </div>

            {preview.kind === 'tiled' && (
              <div className="pt-2 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  Pages: {totalPages} ({preview.rows}×{preview.cols})
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-small"
                    disabled={pageIndex <= 0}
                    onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
                  >
                    Prev
                  </button>
                  <div className="text-small font-mono">
                    {Math.min(totalPages, pageIndex + 1)}/{totalPages}
                  </div>
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-small"
                    disabled={pageIndex >= totalPages - 1}
                    onClick={() => setPageIndex((i) => Math.min(totalPages - 1, i + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 min-w-0">
            <div
              className="panel-chrome p-3 overflow-auto max-h-[70vh]"
              style={{ background: 'var(--color-surface)' }}
              dangerouslySetInnerHTML={{ __html: currentSvg }}
            />
          </div>
        </div>
    </DialogShell>
  )
}

