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
    <div className="flex items-center justify-between w-full" style={{ gap: 'var(--space-4)' }}>
      <div>
        <div className="text-panel-title" style={{ color: 'var(--color-text)' }}>Print preview</div>
        <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          {title}
        </div>
      </div>
      <button type="button" className="btn-primary px-3 py-1.5 text-small focus-outline" onClick={doPrint} aria-label="Print">
        Print…
      </button>
    </div>
  )

  return (
    <DialogShell open={open} onClose={onClose} header={printHeader} maxWidth="max-w-5xl" ariaLabel="Print preview">
      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className="border-r flex flex-col" style={{ borderColor: 'var(--color-border-subtle)', padding: 'var(--space-4)', gap: 'var(--space-3)' }}>
            <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input type="checkbox" className="checkbox-ds" checked={tiled} onChange={(e) => { setTiled(e.target.checked); setPageIndex(0) }} aria-label="Tiled (multi-page)" />
              Tiled (multi-page)
            </label>

            <div className="grid grid-cols-2" style={{ gap: 'var(--space-2)' }}>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Paper</span>
                <select
                  value={paperSize}
                  onChange={(e) => { setPaperSize(e.target.value as 'A4' | 'A1' | 'A0' | 'Letter'); setPageIndex(0) }}
                  className="input-base w-full px-3 py-2 text-small focus-outline"
                  disabled={!tiled}
                  aria-label="Paper size"
                >
                  <option value="A4">A4</option>
                  <option value="A1">A1</option>
                  <option value="A0">A0</option>
                  <option value="Letter">Letter</option>
                </select>
              </label>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Scale</span>
                <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                  <input
                    type="number"
                    min={10}
                    max={500}
                    value={scalePercent}
                    onChange={(e) => { setScalePercent(Number(e.target.value) || 100); setPageIndex(0) }}
                    className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                    disabled={!tiled}
                    aria-label="Scale percent"
                  />
                  <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>%</span>
                </div>
              </label>
            </div>

            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Margin</span>
              <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={marginMm}
                  onChange={(e) => { setMarginMm(Math.max(0, Number(e.target.value) || 0)); setPageIndex(0) }}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  aria-label="Margin mm"
                />
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>mm</span>
              </div>
            </label>

            <div className="flex flex-col border-t" style={{ gap: 'var(--space-2)', paddingTop: 'var(--space-2)', borderColor: 'var(--color-border-subtle)' }}>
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
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={includeCutLines} onChange={(e) => setIncludeCutLines(e.target.checked)} disabled={!tiled} aria-label="Cut/trim lines" />
                Cut/trim lines
              </label>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={includeRegistrationMarks} onChange={(e) => setIncludeRegistrationMarks(e.target.checked)} disabled={!tiled} aria-label="Registration marks" />
                Registration marks
              </label>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={includeTilePieceLabels} onChange={(e) => setIncludeTilePieceLabels(e.target.checked)} disabled={!tiled} aria-label="Tile and piece labels" />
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
                    className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                    aria-label="Overlap mm"
                  />
                </label>
              )}
            </div>

            {preview.kind === 'tiled' && (
              <div style={{ paddingTop: 'var(--space-2)', borderTop: '1px solid var(--color-border-subtle)' }}>
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  Pages: {totalPages} ({preview.rows}×{preview.cols})
                </div>
                <div className="flex items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-small focus-outline"
                    disabled={pageIndex <= 0}
                    onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
                    aria-label="Previous page"
                  >
                    Prev
                  </button>
                  <div className="text-small font-mono">
                    {Math.min(totalPages, pageIndex + 1)}/{totalPages}
                  </div>
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-small focus-outline"
                    disabled={pageIndex >= totalPages - 1}
                    onClick={() => setPageIndex((i) => Math.min(totalPages - 1, i + 1))}
                    aria-label="Next page"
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

