import { sizeText } from '../utils/pieceLabel'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { GradingTable, PatternPiece } from '../types/visual'
import { buildTiledPrintSvgsFromPieces, printPatternTiledFromPieces, type PrintPaperSize } from '../services/printPattern'
import { formatFabricLength } from '../services/layout/cutting'
import { useSettings } from '../context/SettingsContext'
import { LengthInput } from '../ui/LengthInput'
import { DialogShell } from './DialogShell'
import { markUsed } from '../services/census'
import { correctedScalePercent, testSquareSpec } from '../services/printTiling'
import { parseLengthToMm } from '../utils/lengthInput'
import { decimal, t, tn } from '../i18n'

const PAPERS: { id: PrintPaperSize; label: string; hint: string }[] = [
  { id: 'Letter', label: 'Letter', hint: t('Home printer') },
  { id: 'Tabloid', label: 'Tabloid', hint: t('Large printer') },
  { id: 'A4', label: 'A4', hint: t('Home printer') },
  { id: 'A3', label: 'A3', hint: t('Large printer') },
  { id: 'A0', label: 'A0', hint: t('Copy shop') },
]

function Check({ checked, onChange, children, hint }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; hint?: string }) {
  return (
    <label className="flex items-start text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
      <input type="checkbox" className="checkbox-ds mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {children}
        {hint && (
          <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {hint}
          </span>
        )}
      </span>
    </label>
  )
}

/**
 * "Print at home": tiles the full-size pattern over Letter/A4 pages (or one A0 for a copy
 * shop) with page names, a test square and assembly marks, and shows how the pages fit.
 */
export function PrintPreviewDialog({
  open,
  onClose,
  title,
  pieces,
  grading,
  sizeName: initialSizeName,
  sizes,
  defaultPaperSize,
  defaultScalePercent,
}: {
  open: boolean
  onClose: () => void
  title: string
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  /** All sizes of the pattern; when there are several, the dialog lets you pick one. */
  sizes?: string[]
  defaultPaperSize: PrintPaperSize
  defaultScalePercent: number
}) {
  const { settings, updateSettings } = useSettings()
  const [squareText, setSquareText] = useState('')
  const [squareError, setSquareError] = useState<string | null>(null)
  const units = settings.units
  const [paperSize, setPaperSize] = useState<PrintPaperSize>(defaultPaperSize)
  const [sizeNames, setSizeNames] = useState<string[]>([initialSizeName])
  const sizeName = sizeNames[sizeNames.length - 1] ?? initialSizeName
  const [scalePercent, setScalePercent] = useState<number>(defaultScalePercent)
  const [marginMm, setMarginMm] = useState(10)
  const [overlapMm, setOverlapMm] = useState(0)
  const [includeSeamAllowance, setIncludeSeamAllowance] = useState(true)
  const [includeGrainlines, setIncludeGrainlines] = useState(true)
  const [includeNotches, setIncludeNotches] = useState(true)
  const [includePieceLabels, setIncludePieceLabels] = useState(true)
  const [includeTestSquare, setIncludeTestSquare] = useState(true)
  const [includeCover, setIncludeCover] = useState(true)
  const [includeAssembly, setIncludeAssembly] = useState(true)
  const [includeLayout, setIncludeLayout] = useState(true)
  const [includeTrimBorder, setIncludeTrimBorder] = useState(true)
  const [includeCornerMarks, setIncludeCornerMarks] = useState(true)
  const [includePageNames, setIncludePageNames] = useState(true)
  const [pageIndex, setPageIndex] = useState(0)
  const [printError, setPrintError] = useState<string | null>(null)
  const [showPageOptions, setShowPageOptions] = useState(false)

  useEffect(() => {
    if (!open) return
    setPaperSize(defaultPaperSize)
    setSizeNames([initialSizeName])
    setScalePercent(defaultScalePercent)
    setPageIndex(0)
    setPrintError(null)
  }, [defaultPaperSize, defaultScalePercent, initialSizeName, open])

  const options = useMemo(
    () => ({
      pieces,
      grading,
      sizeName,
      sizeNames,
      paperSize,
      scalePercent,
      marginMm,
      overlapMm,
      includeSeamAllowance,
      includeGrainlines,
      includeNotches,
      includePieceLabels,
      includeCutLines: includeTrimBorder,
      includeRegistrationMarks: includeCornerMarks,
      includeTilePieceLabels: includePageNames,
      includeTestSquare,
      includeCoverPage: includeCover && paperSize !== 'A0' && paperSize !== 'A1',
      includeAssemblyPage: includeAssembly,
      includeCuttingLayoutPage: includeLayout,
      units,
      title,
    }),
    [
      pieces,
      grading,
      sizeName,
      sizeNames,
      paperSize,
      scalePercent,
      marginMm,
      overlapMm,
      includeSeamAllowance,
      includeGrainlines,
      includeNotches,
      includePieceLabels,
      includeAssembly,
      includeLayout,
      includeTrimBorder,
      includeCornerMarks,
      includePageNames,
      includeTestSquare,
      includeCover,
      units,
      title,
    ]
  )
  const preview = useMemo(() => (open ? buildTiledPrintSvgsFromPieces(options) : null), [open, options])

  if (!open || !preview) return null

  const totalPages = preview.svgs.length
  // Help pages first (as printed), then the pattern pages.
  const extras = [
    { name: t('Cutting list'), svg: preview.coverSvg },
    { name: t('Taping the pages'), svg: preview.assemblySvg },
    { name: t('Fabric layout'), svg: preview.cuttingLayoutSvg },
  ].filter((x): x is { name: string; svg: string } => !!x.svg)
  const printedPages = totalPages + extras.length
  // Negative indices are the help pages: -extras.length … -1.
  const page = Math.max(-extras.length, Math.min(pageIndex, totalPages - 1))
  const pageName = page < 0 ? extras[extras.length + page].name : t('Page {0}', preview.pageNames[page] ?? '')
  const pageSvg = page < 0 ? extras[extras.length + page].svg : (preview.svgs[page] ?? '')
  const multi = preview.sizes.length > 1
  const isCopyShop = paperSize === 'A0' || paperSize === 'A1'
  const square = testSquareSpec(units)
  /** Use a new scale now, and remember it: the printer will print the same way next time. */
  const applyScale = (percent: number) => {
    setScalePercent(percent)
    setPageIndex(0)
    updateSettings({ export: { ...settings.export, scalePercent: percent } })
  }
  const correctScale = () => {
    const measured = parseLengthToMm(squareText, units)
    const next = measured == null ? null : correctedScalePercent(scalePercent, square.sizeMm, measured)
    if (next == null) {
      setSquareError(t('That is too far off to be the printer. Check that the print window is set to Actual size or 100%, then measure again.'))
      return
    }
    applyScale(next)
    setSquareText('')
  }

  const doPrint = () => {
    try {
      setPrintError(null)
      printPatternTiledFromPieces({ ...options, title })
      markUsed('exports', 'print')
    } catch (e) {
      setPrintError(e instanceof Error ? e.message : t('Could not open the print window.'))
    }
  }

  const header = (
    <div className="flex items-center justify-between w-full" style={{ gap: 'var(--space-4)' }}>
      <div>
        <h2 className="text-panel-title" style={{ color: 'var(--color-text)' }}>
          {t('Print your pattern')}
        </h2>
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          {title} · {multi ? t('Sizes {0}', preview.sizes.join(', ')) : sizeText(sizeName)} · {totalPages} {paperSize}{' '}
          {totalPages === 1 ? t('page') : t('pages')}
          {totalPages > 1 && t(' ({0} rows × {1})', preview.rows, preview.cols)}
          {extras.length > 0 && tn(extras.length, ' + {0} help page', ' + {0} help pages')}
        </p>
      </div>
      <button type="button" className="btn-primary px-4 py-2 text-small focus-outline" onClick={doPrint}>
        {t('Print')}{' '}{printedPages} {printedPages === 1 ? t('page') : t('pages')}…
      </button>
    </div>
  )

  return (
    <DialogShell open={open} onClose={onClose} header={header} maxWidth="max-w-6xl" ariaLabel={t('Print your pattern')}>
      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]" style={{ gap: 'var(--space-5)' }}>
        {/* Settings */}
        <div className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
          {(sizes?.length ?? 0) > 1 && (
            <section>
              <h3 className="section-label" style={{ marginBottom: 'var(--space-2)' }}>{t('Sizes')}</h3>
              <div className="flex flex-wrap" style={{ gap: 6 }} role="group" aria-label={t('Sizes to print')}>
                {sizes!.map((sz) => {
                  const on = sizeNames.includes(sz)
                  return (
                    <button
                      key={sz}
                      type="button"
                      className="toggle-chip"
                      aria-pressed={on}
                      onClick={() => {
                        // Keep at least one size; keep the list in the pattern's size order.
                        const next = on ? sizeNames.filter((x) => x !== sz) : sizes!.filter((x) => x === sz || sizeNames.includes(x))
                        if (!next.length) return
                        setSizeNames(next)
                        setPageIndex(0)
                      }}
                    >
                      {sz}
                    </button>
                  )
                })}
              </div>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 6 }}>
                {multi
                  ? t('Printed nested: each size has its own line, with a key on every page.')
                  : t('Pick more than one to print them nested on the same pages.')}
              </p>
            </section>
          )}
          <section>
            <h3 className="section-label" style={{ marginBottom: 'var(--space-2)' }}>{t('Paper')}</h3>
            <div className="grid grid-cols-3" style={{ gap: 'var(--space-2)' }} role="radiogroup" aria-label={t('Paper size')}>
              {PAPERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={paperSize === p.id}
                  onClick={() => {
                    setPaperSize(p.id)
                    setPageIndex(0)
                  }}
                  className="text-left focus-outline"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--input-radius)',
                    border: `1px solid ${paperSize === p.id ? 'var(--color-accent)' : 'var(--color-border)'}`,
                    background: paperSize === p.id ? 'var(--color-accent-subtle)' : 'transparent',
                  }}
                >
                  <span className="block text-small font-medium">{p.label}</span>
                  <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    {p.hint}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            <h3 className="section-label">{t('On the pattern')}</h3>
            <Check checked={includeSeamAllowance} onChange={setIncludeSeamAllowance} hint={t('Cut on the solid line, sew on the dashed line.')}>
              {t('Seam allowance')}
            </Check>
            <Check checked={includePieceLabels} onChange={setIncludePieceLabels}>
              {t('Piece names, size and cut count')}
            </Check>
            <Check checked={includeNotches} onChange={setIncludeNotches}>
              {t('Notches')}
            </Check>
            <Check checked={includeGrainlines} onChange={setIncludeGrainlines}>
              {t('Grainlines')}
            </Check>
            <Check
              checked={includeTestSquare}
              onChange={setIncludeTestSquare}
              hint={
                includeTestSquare && preview.testSquarePage
                  ? t('On page {0}.', preview.testSquarePage)
                  : includeTestSquare
                    ? t('No free space found on any page.')
                    : undefined
              }
            >
              {t('Test square')}
            </Check>
          </section>

          <section className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            <h3 className="section-label">{t('Help pages')}</h3>
            {isCopyShop ? (
              <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                {t('Fabric needed:')}{' '}{preview.fabric.map((f) => (f.lengthMm == null ? t('{0} wide: too narrow', f.widthLabel) : t('{0} of {1} wide', formatFabricLength(f.lengthMm, units), f.widthLabel))).join(' · ')}
              </p>
            ) : (
              <Check
                checked={includeCover}
                onChange={setIncludeCover}
                hint={t('Fabric needed: {0}', preview.fabric.map((f) => (f.lengthMm == null ? t('{0} wide: too narrow', f.widthLabel) : t('{0} of {1} wide', formatFabricLength(f.lengthMm, units), f.widthLabel))).join(' · '))}
              >
                {t('Cutting list & fabric needed')}
              </Check>
            )}
            {!isCopyShop && totalPages > 1 && (
              <Check checked={includeAssembly} onChange={setIncludeAssembly} hint={t('A map of the pages: which edges to trim and the order to tape them.')}>
                {t('How to tape the pages together')}
              </Check>
            )}
            {!isCopyShop && (
              <Check checked={includeLayout} onChange={setIncludeLayout} hint={t('The pieces on folded fabric, for each common width.')}>
                {t('How to lay out the fabric')}
              </Check>
            )}
          </section>

          <section className="text-small">
            <button
              type="button"
              className="flex items-center focus-outline"
              style={{ gap: 6, color: 'var(--color-text-muted)' }}
              aria-expanded={showPageOptions}
              aria-controls="print-page-options"
              onClick={() => setShowPageOptions((v) => !v)}
            >
              <span aria-hidden style={{ display: 'inline-block', transform: showPageOptions ? 'rotate(90deg)' : 'none', transition: 'transform 120ms' }}>
                ›
              </span>
              {t('Page options')}
            </button>
            <div id="print-page-options" hidden={!showPageOptions} className="flex flex-col" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
              <label className="flex items-center justify-between" style={{ gap: 'var(--space-2)' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>{t('Scale')}</span>
                <span className="flex items-center" style={{ gap: 6 }}>
                  <input
                    type="number"
                    min={10}
                    max={500}
                    step={0.1}
                    value={scalePercent}
                    onChange={(e) => {
                      setScalePercent(Number(e.target.value) || 100)
                      setPageIndex(0)
                    }}
                    className="input-base text-small font-mono"
                    style={{ width: 72, padding: '4px 8px' }}
                    aria-label={t('Scale percent')}
                  />
                  %
                </span>
              </label>
              <label className="flex items-center justify-between" style={{ gap: 'var(--space-2)' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>{t('Printer margin')}</span>
                <LengthInput valueMm={marginMm} units={units} ariaLabel={t('Printer margin')} onCommit={(v) => setMarginMm(Math.min(30, v))} />
              </label>
              <label className="flex items-center justify-between" style={{ gap: 'var(--space-2)' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>{t('Overlap pages by')}</span>
                <LengthInput valueMm={overlapMm} units={units} ariaLabel={t('Page overlap')} onCommit={(v) => setOverlapMm(Math.min(40, v))} />
              </label>
              <Check checked={includeTrimBorder} onChange={setIncludeTrimBorder}>
                {t('Trim line around each page')}
              </Check>
              <Check checked={includeCornerMarks} onChange={setIncludeCornerMarks}>
                {t('Corner marks')}
              </Check>
              <Check checked={includePageNames} onChange={setIncludePageNames}>
                {t('Page names and neighbours')}
              </Check>
            </div>
          </section>

          <section
            className="text-small"
            style={{
              padding: 'var(--space-3)',
              borderRadius: 'var(--input-radius)',
              background: 'var(--color-accent-subtle)',
              lineHeight: 1.5,
            }}
          >
            <h3 className="font-medium" style={{ marginBottom: 'var(--space-1)' }}>
              {t('Before you print')}
            </h3>
            <ol className="list-decimal" style={{ paddingLeft: 18, color: 'var(--color-text)' }}>
              <li>
                {t('In the print window choose')}{' '}<strong>{t('Actual size')}</strong>{' '}{t('or')}{' '}<strong>100%</strong>{' '}{t('— not “Fit to page”.')}
              </li>
              {includeTestSquare && preview.testSquarePage && !isCopyShop && (
                <li>
                  {t('Print page')}{' '}<strong>{preview.testSquarePage}</strong>{' '}{t('first and measure the test square.')}
                  <span className="flex items-center flex-wrap" style={{ gap: 6, marginTop: 6 }}>
                    <label htmlFor="print-square-measured" style={{ color: 'var(--color-text-muted)' }}>
                      {t('It measured')}
                    </label>
                    <input
                      id="print-square-measured"
                      inputMode="decimal"
                      className="input-base text-small font-mono"
                      style={{ width: 72, padding: '3px 8px' }}
                      value={squareText}
                      placeholder={square.caption.split(' ')[0]}
                      onChange={(e) => {
                        setSquareText(e.target.value)
                        setSquareError(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') correctScale()
                      }}
                    />
                    <span style={{ color: 'var(--color-text-muted)' }}>{units}</span>
                    <button type="button" className="btn-secondary text-small" style={{ padding: '3px 10px' }} onClick={correctScale} disabled={!squareText.trim()}>
                      {t('Correct the scale')}
                    </button>
                  </span>
                  {squareError && (
                    <span className="block text-xs" role="alert" style={{ color: 'var(--color-warning)', marginTop: 4 }}>
                      {squareError}
                    </span>
                  )}
                  {scalePercent !== 100 && (
                    <span className="block text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 4 }}>
                      {t('Printing at {0}% to make up for your printer.', decimal(scalePercent))}{' '}
                      <button type="button" className="underline" onClick={() => applyScale(100)}>
                        {t('Back to 100%')}
                      </button>
                    </span>
                  )}
                </li>
              )}
              {totalPages > 1 && (
                <li>
                  {overlapMm > 0
                    ? t('Trim each page on its left and top line, then lay it over its neighbour so the line meets the dashed one.')
                    : t('Trim each page on its left and top line, then butt it against its neighbour and tape.')}{' '}
                  {t('Pages are named like a spreadsheet: A1, A2… across, B1, B2… on the next row.')}
                </li>
              )}
            </ol>
          </section>
          {printError && (
            <p className="text-small" role="alert" style={{ color: 'var(--color-error)' }}>
              {printError}
            </p>
          )}
        </div>

        {/* Preview */}
        <div className="grid min-w-0" style={{ gap: 'var(--space-4)', gridTemplateColumns: printedPages > 1 ? 'minmax(0,1fr) 260px' : 'minmax(0,1fr)' }}>
          <div className="flex flex-col min-w-0" style={{ gap: 'var(--space-2)' }}>
            <p className="section-label">{totalPages > 1 ? t('How the pages fit together — click a page') : t('Preview')}</p>
            <div
              className="paper-grid print-overview"
              style={{
                aspectRatio: totalPages > 1 ? `${preview.cols * preview.paper.w} / ${preview.rows * preview.paper.h}` : `${preview.paper.w} / ${preview.paper.h}`,
                maxHeight: 'min(62vh, 560px)',
                width: '100%',
                margin: '0 auto',
                padding: 'var(--space-3)',
                borderRadius: 'var(--input-radius)',
                border: '1px solid var(--color-border-subtle)',
                cursor: totalPages > 1 ? 'pointer' : 'default',
              }}
              data-selected-page={page}
              onClick={(e) => {
                const g = (e.target as Element).closest('[data-page]')
                if (g) setPageIndex(Number(g.getAttribute('data-page')))
              }}
              dangerouslySetInnerHTML={{
                __html: totalPages > 1 ? preview.overviewSvg : preview.svgs[0].replace(/^<\?xml[^>]*>\s*/, '').replace('<svg ', '<svg style="width:100%;height:100%;display:block" '),
              }}
            />
            <style>{`.print-overview [data-page="${page}"] rect { fill-opacity: 0.14; }`}</style>
          </div>
          {printedPages > 1 && (
            <div className="flex flex-col min-w-0" style={{ gap: 'var(--space-2)' }}>
              <div className="flex items-center justify-between">
                <p className="section-label">{pageName}</p>
                <div className="flex items-center" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={page <= -extras.length}
                    onClick={() => setPageIndex(page - 1)}
                    aria-label={t('Previous page')}
                  >
                    ‹
                  </button>
                  <span className="text-xs font-mono" style={{ color: 'var(--color-text-muted)' }}>
                    {page + 1 + extras.length}/{printedPages}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={page >= totalPages - 1}
                    onClick={() => setPageIndex(page + 1)}
                    aria-label={t('Next page')}
                  >
                    ›
                  </button>
                </div>
              </div>
              <div
                style={{
                  background: '#fff',
                  boxShadow: 'var(--shadow-md)',
                  aspectRatio: `${preview.paper.w} / ${preview.paper.h}`,
                  border: '1px solid var(--color-border-subtle)',
                }}
                dangerouslySetInnerHTML={{
                  __html: pageSvg.replace(/^<\?xml[^>]*>\s*/, '').replace('<svg ', '<svg style="width:100%;height:100%;display:block" '),
                }}
              />
            </div>
          )}
        </div>
      </div>
    </DialogShell>
  )
}
