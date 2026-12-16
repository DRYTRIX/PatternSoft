import { useState, useEffect } from 'react'
import { TabButton } from '../ui/TabButton'
import { t } from '../i18n'
import { BLOCKS } from '../services/blocks'

export type HelpTab = 'getting-started' | 'visual' | 'layout-print' | 'shortcuts'

export function HelpContent({ onStartTutorial, initialTab }: { onStartTutorial?: () => void; initialTab?: HelpTab }) {
  const [tab, setTab] = useState<HelpTab>(initialTab ?? 'getting-started')
  useEffect(() => {
    if (initialTab) setTab(initialTab)
  }, [initialTab])

  return (
    <div className="flex flex-col h-full min-h-0">
      <nav className="flex gap-1 shrink-0 mb-4 border-b" style={{ borderColor: 'var(--color-border-subtle)' }} role="tablist" aria-label={t('Help sections')}>
        <TabButton
          role="tab"
          aria-selected={tab === 'getting-started'}
          active={tab === 'getting-started'}
          bold
          onClick={() => setTab('getting-started')}
        >
          {t('Getting started')}
        </TabButton>
        <TabButton
          role="tab"
          aria-selected={tab === 'visual'}
          active={tab === 'visual'}
          bold
          onClick={() => setTab('visual')}
        >
          {t('Visual editor')}
        </TabButton>
        <TabButton
          role="tab"
          aria-selected={tab === 'layout-print'}
          active={tab === 'layout-print'}
          bold
          onClick={() => setTab('layout-print')}
        >
          {t('Layout & print')}
        </TabButton>
        <TabButton
          role="tab"
          aria-selected={tab === 'shortcuts'}
          active={tab === 'shortcuts'}
          bold
          onClick={() => setTab('shortcuts')}
        >
          {t('Shortcuts')}
        </TabButton>
      </nav>

      <div className="flex-1 overflow-auto min-h-0 text-small space-y-4" style={{ color: 'var(--color-text-muted)' }}>
        {tab === 'getting-started' && (
          <>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('How PatternSoft works')}</h4>
              <p>
                {t('PatternSoft drafts sewing patterns from your own measurements, lets you adjust them, and prints them full size on your home printer.')}
              </p>
              <ol className="list-decimal list-inside space-y-1 mt-2">
                <li><strong>{t('Measure')}</strong>{' '}{t('— take a few body measurements (the form shows how). Save them, so your next pattern is one click.')}</li>
                <li><strong>{t('Bust and high bust')}</strong>{' '}{t('— measure both. Standard patterns are drafted for a B cup (bust about 5 cm / 2″ more than high bust). If the difference is bigger, bodices get a')}{' '}<strong>{t('full bust adjustment')}</strong>{' '}{t('automatically: the shoulders and back fit your frame, and only the front gets extra room and a deeper dart. Keep your people in')}{' '}<strong>{t('Menu → Measurements')}</strong>.</li>
                <li><strong>{t('Draft')}</strong>{' '}{t('— pick one of {0} garments (skirts, tops, T-shirts, shirts and hoodies, dresses, trousers, shorts and leggings) and PatternSoft drafts it to fit. Trousers also need your body rise and waist-to-ankle length.', BLOCKS.length)}</li>
                <li><strong>{t('Adjust')}</strong>{' '}{t('— drag points and curves, change lengths, add darts and notches. The')}{' '}<strong>{t('Piece')}</strong>{' '}{t('panel on the right edits the selected piece.')}</li>
                <li><strong>{t('Print')}</strong> — <strong>{t('Print & export → Print at home')}</strong>{' '}{t('tiles it onto Letter or A4 pages with a test square and page names to tape together.')}</li>
              </ol>
              {onStartTutorial && (
                <button type="button" className="btn-primary mt-3 px-3 py-2 text-small" onClick={onStartTutorial}>
                  {t('Take the tour')}
                </button>
              )}
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Ways to start a pattern')}</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>{t('Draft from your measurements')}</strong>{' '}{t('— the recommended start: a pattern drafted to your body.')}</li>
                <li><strong>{t('Start from a template')}</strong>{' '}{t('— ready-made shapes and blocks you then adjust.')}</li>
                <li><strong>{t('Make a shape')}</strong>{' '}{t('— circle skirts, flounces, ruffles and other shapes from a few numbers.')}</li>
                <li><strong>{t('Blank canvas')}</strong>{' '}{t('— draw your own pieces, or trace a photo of an existing pattern.')}</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Your patterns')}</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>{t('Home')}</strong>{' '}{t("lists every pattern you've saved, with a preview. Search, sort into folders, or back them up from there.")}</li>
                <li><strong>{t('Save')}</strong> (<span className="font-mono">{t('Ctrl/Cmd+S')}</span>{t(') keeps a version each time; the clock icon in the top bar lets you go back to an earlier one.')}</li>
                <li><strong>{t('+ Add sizes')}</strong>{' '}{t("(above the canvas) — draft the same pattern in standard sizes or for someone else's saved measurements. Changes you make to the base size carry over to every size;")}{' '}<strong>{t('Sizes')}</strong>{' '}{t('(top bar) shows them nested, and Print lets you pick which size to print.')}</li>
                <li><strong>{t('+ New')}</strong>{' '}{t("(pieces list) — add a waistband (sized to the pattern's waist), bias binding (sized to the neckline), patch or in-seam pocket, flounce or sleeve to the pattern, or draw your own piece.")}</li>
                <li><strong>{t('Opening…')}</strong>{' '}{t('(piece panel, on pieces cut on the fold or with a straight centre front/back seam) — turn the fold or seam into a button opening (extension, CF line and evenly spaced buttonholes) or a zip opening (seam allowance and a notch where the zip ends). The piece is then cut twice.')}</li>
                <li><strong>{t('Facing…')}</strong>{' '}{t("(piece panel, or a piece's ⋯ menu) — click the neckline, armhole or hem and pick a width: you get a facing piece that copies the edge exactly, ends in the neighbouring seams, and follows every size.")}</li>
                <li><strong>{t('Measurements…')}</strong>{' '}{t('(above the canvas, on patterns drafted from measurements) — measured wrong, or your size changed? Type the new numbers and the pattern is redrafted. What you changed by hand (a longer hem, moved notches) is kept, and Ctrl+Z undoes it.')}</li>
                <li><strong>{t('Add fullness')}</strong>{' '}{t('(Piece panel) —')}{' '}<em>{t('Flare')}</em>{' '}{t('slashes the piece from the hem up and opens it at the hem, so the hem gets wider and the waist stays the same;')}{' '}<em>{t('Puff')}</em>{' '}{t('does the same from the top (the top widens to gather, the hem stays — puff sleeves);')}{' '}<em>{t('Gathers')}</em>{' '}{t('spreads it evenly (×1.5 light, ×2 full) for gathering back to fit. The fold or centre seam stays where it is.')}</li>
                <li><strong>{t('Lengthen or shorten')}</strong>{' '}{t('(Piece panel) — cut-and-spread at the hip line or the middle of a piece; matching pieces (front and back) change together.')}</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('For advanced users')}</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>{t('Expert mode')}</strong>{' '}{t('(Settings) shows formula drafts, the construction timeline and grading rules.')}</li>
                <li><strong>{t('Export file…')}</strong>{' '}{t('saves PDF, SVG, DXF (including')}{' '}<strong>{t('DXF for CLO3D')}</strong>{t(', with sewing and cutting lines on standard layers), PNG, HPGL for cutters and plotters, and tech packs.')}</li>
                <li><strong>{t('Local API')}</strong>{' '}{t('(Settings) — an optional local HTTP server, off by default, to read pattern data from other tools on this computer.')}</li>
              </ul>
            </section>
          </>
        )}

        {tab === 'layout-print' && (
          <>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Printing at home')}</h4>
              <ol className="list-decimal list-inside space-y-1">
                <li>{t('Choose')}{' '}<strong>{t('Print & export → Print at home')}</strong> (<span className="font-mono">{t('Ctrl/Cmd+P')}</span>{t('). Pick Letter or A4 — or A0 if a copy shop prints it on one big sheet.')}</li>
                <li>{t('The page map shows how many pages you need and how they fit together. Pieces are arranged to use as little paper as possible.')}</li>
                <li>{t("In your printer's window choose")}{' '}<strong>{t('Actual size')}</strong> / <strong>100%</strong>{t(', never “Fit to page”.')}</li>
                <li>{t('Print the page with the')}{' '}<strong>{t('test square')}</strong>{' '}{t("first and measure it. If it's off, your printer is scaling the page.")}</li>
                <li>{t("Trim each page along its left and top line and tape it to its neighbours: pages are named A1, A2… across and B1, B2… on the next row, with the neighbour's name printed at each edge.")}</li>
              </ol>
              <p className="mt-2">{t('On the printed pattern you')}{' '}<strong>{t('cut on the solid line')}</strong>{' '}{t('and')}{' '}<strong>{t('sew on the dashed line')}</strong>{' '}{t('(the seam allowance is the space between them).')}</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Cutting layout')}</h4>
              <p>
                <strong>{t('Cutting layout')}</strong>{' '}{t('(top bar) shows your pieces on fabric of your width, so you know how much to buy. Pick your fabric width (45″ / 60″ or 112 / 140 / 150 cm) and read off the length you need.')}
              </p>
              <ul className="list-disc list-inside space-y-1 mt-2">
                <li><strong>{t('Folded in half')}</strong>{' '}{t('(the usual way): selvedges together, every piece cut through both layers. Pieces marked “on fold” sit against the fold; a “Cut 2” piece is laid once and gives a mirrored pair.')}</li>
                <li><strong>{t('Single layer')}</strong>{t(': for slippery fabric or one-way prints. Every copy is laid out separately, and fold pieces are opened out to their full width.')}</li>
                <li><strong>{t('Keep grainlines along the fabric')}</strong>{' '}{t('(on by default) only turns pieces end-over-end, so every grainline runs parallel to the selvedge and the garment hangs straight.')}</li>
                <li>{t('Drag pieces to rearrange them;')}{' '}<strong>{t('Arrange again')}</strong>{' '}{t('packs them tightly again (locked pieces stay put). Overlapping pieces turn red.')}</li>
                <li>{t('Dashed lines inside each piece are the stitching lines; the outline is where you cut.')}</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Cutting list')}</h4>
              <p>{t('Printing at home adds a first page with the cutting list (tick each piece off as you cut it), the fabric you need at 112 and 150 cm (45″ and 60″), and a map of how the pages fit. Turn it off under')}{' '}<strong>{t('Extra page')}</strong>{' '}{t('in the print dialog.')}</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Other formats')}</h4>
              <p><strong>{t('Print & export → Export file…')}</strong>{' '}{t('saves a PDF (tiled or one large sheet), SVG, DXF and more. Save your favourite settings as an')}{' '}<strong>{t('export preset')}</strong>.</p>
            </section>
          </>
        )}

        {tab === 'visual' && (
          <>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Tools')}</h4>
              <ul className="space-y-1">
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>{t('Select (V)')}</span>{' '}{t('— Select and move points, adjust curves.')}</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>{t('Add point (A)')}</span>{' '}{t('— Click on a segment or empty space to add points and build the outline.')}</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>{t('Curve (C)')}</span>{' '}{t('— Convert segments to curves; click a segment or point to edit.')}</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>{t('Grainline (G)')}</span>{' '}{t('— Draw grainline on the active piece.')}</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>{t('Notch (N)')}</span>{' '}{t('— Add notches on edges.')}</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>{t('Measure (M)')}</span>{' '}{t('— Draw a line; use it to calibrate a background image scale (draw a line, enter its real length in your units).')}</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>{t('Annotate / Rectangle / Line')}</span>{' '}{t('— Add annotations and shapes.')}</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Tracing over an image')}</h4>
              <p>{t('To trace a pattern from a photo or PDF: use')}{' '}<strong>{t('Import background image or PDF')}</strong>{' '}{t('in the toolbar to load the image. Position and resize it as needed. Switch to the')}{' '}<strong>{t('Measure (M)')}</strong>{' '}{t('tool, draw a line along a known length on the image (e.g. 10 cm), then enter that real length in the prompt. The canvas scale will lock so you can draw pieces on top at the correct size. Remove the background anytime with the remove button next to the import control.')}</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Workflow')}</h4>
              <p>{t('Draw your piece with Add point, then refine with Curve. Use layers and the piece list to organize and show/hide pieces.')}</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('3D preview')}</h4>
              <p><strong>{t('3D view')}</strong>{' '}{t('(next to Check pattern) shows the garment on a dress form made to the size you are looking at: drag to turn it, scroll to zoom, switch between Close-up and Whole figure, pick a fabric colour, or hide the form. The width of the pieces at each height decides how the garment hangs, so extra width falls in folds, and a gathered waist shows fine gathers. Collars, hoods, neckbands, cuffs, pockets and buttons are shown; facings, pocket bags and other pieces that sit inside are listed under Not shown. It recognises pieces by their edge names (Waist, Hem, Side seam, Armhole, Sleeve cap…), as drafted from measurements.')}</p>
              <p className="mt-2">{t('To move a dart, click it and use')}{' '}<strong>{t('Move dart…')}</strong>{' '}{t('in the Dart card, then click where it should go: the shaping stays the same. The Dart card also sets width, length, tilt and which way it is pressed.')}</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Plus-size grading')}</h4>
              <p>{t('When adding a grade rule, you can set an')}{' '}<strong>{t('Above step')}</strong>{' '}{t('and optional')}{' '}<strong>{t('dx above')}</strong> / <strong>{t('dy above')}</strong>{' '}{t('expressions. For sizes beyond that step (e.g. XL and above), those expressions are used instead, so you can apply larger increments for plus sizes.')}</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Tips')}</h4>
              <ul className="list-disc list-inside space-y-1">
                <li>{t('Set your preferred units in')}{' '}<strong>{t('Settings')}</strong>{' '}{t('(mm, cm, or in). Background calibration uses that unit.')}</li>
                <li>{t('Zoom with the mouse wheel; pan with the middle mouse button.')}</li>
              </ul>
            </section>
          </>
        )}

        {tab === 'shortcuts' && (
          <div className="space-y-4">
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Global')}</h4>
              <ul className="space-y-1">
                <li><span className="font-mono">{t('Ctrl/Cmd+S')}</span>{' '}{t('— Save')}</li>
                <li><span className="font-mono">{t('Ctrl/Cmd+O')}</span>{' '}{t('— Open project file')}</li>
                <li><span className="font-mono">{t('Ctrl/Cmd+P')}</span>{' '}{t('— Print (tiled)')}</li>
                <li><span className="font-mono">{t('Ctrl/Cmd+N')}</span>{' '}{t('— New document (choose type)')}</li>
                <li><span className="font-mono">?</span>{' '}{t('— Open this help')}</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Visual editor tools')}</h4>
              <ul className="space-y-1">
                <li><span className="font-mono">V</span>{' '}{t('— Select')}</li>
                <li><span className="font-mono">A</span>{' '}{t('— Add point')}</li>
                <li><span className="font-mono">C</span>{' '}{t('— Curve')}</li>
                <li><span className="font-mono">G</span>{' '}{t('— Grainline')}</li>
                <li><span className="font-mono">N</span>{' '}{t('— Notch')}</li>
                <li><span className="font-mono">M</span>{' '}{t('— Measure (or flip the active piece horizontally, if it already has points)')}</li>
                <li><span className="font-mono">O</span>{' '}{t('— Offset / seam allowance')}</li>
                <li><span className="font-mono">W</span>{' '}{t('— Walk seam (measure length along a chain of points)')}</li>
                <li><span className="font-mono">T</span>{' '}{t('— Annotate')}</li>
                <li><span className="font-mono">R</span>{' '}{t('— Rectangle')}</li>
                <li><span className="font-mono">D</span>{' '}{t('— Constrained point')}</li>
                <li><span className="font-mono">Esc</span>{' '}{t('— Clear selection / cancel tools')}</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Precision input')}</h4>
              <ul className="space-y-1">
                <li>{t('When drawing a')}{' '}<strong>{t('line')}</strong>{t(', a floating input appears; type')}{' '}<span className="font-mono">50</span>{' '}{t('or')}{' '}<span className="font-mono">50, 90°</span>{' '}{t('(length mm, angle) then Enter to commit.')}</li>
                <li><span className="font-mono">Shift</span>{' '}{t('— Lock angle (when dragging)')}</li>
                <li><span className="font-mono">Ctrl</span>{' '}{t('— Snap override')}</li>
                <li><span className="font-mono">Alt</span>{' '}{t('— Duplicate (context-dependent)')}</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Editing')}</h4>
              <ul className="space-y-1">
                <li><span className="font-mono">{t('Shift+Click')}</span>{' '}{t('— Multi-select points')}</li>
                <li><span className="font-mono">{t('Delete')}</span>{' '}{t('— Delete selected points or notch (base size only)')}</li>
                <li><span className="font-mono">{t('Ctrl/Cmd+Z')}</span>{' '}{t('— Undo')}</li>
                <li><span className="font-mono">{t('Ctrl/Cmd+Shift+Z')}</span>{' '}{t('— Redo')}</li>
                <li><span className="font-mono">{t('Ctrl/Cmd+Y')}</span>{' '}{t('— Redo')}</li>
                <li><span className="font-mono">{t('Ctrl/Cmd+C')}</span>{' '}{t('— Copy selected points')}</li>
                <li><span className="font-mono">{t('Ctrl/Cmd+V')}</span>{' '}{t('— Paste points')}</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>{t('Canvas')}</h4>
              <ul className="space-y-1">
                <li><span className="font-mono">{t('Mouse wheel')}</span>{' '}{t('— Zoom')}</li>
                <li><span className="font-mono">{t('Middle mouse')}</span>{' '}{t('— Pan')}</li>
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
