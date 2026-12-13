import { useState, useEffect } from 'react'
import { TabButton } from '../ui/TabButton'

export type HelpTab = 'getting-started' | 'visual' | 'layout-print' | 'shortcuts'

export function HelpContent({ onStartTutorial, initialTab }: { onStartTutorial?: () => void; initialTab?: HelpTab }) {
  const [tab, setTab] = useState<HelpTab>(initialTab ?? 'getting-started')
  useEffect(() => {
    if (initialTab) setTab(initialTab)
  }, [initialTab])

  return (
    <div className="flex flex-col h-full min-h-0">
      <nav className="flex gap-1 shrink-0 mb-4 border-b" style={{ borderColor: 'var(--color-border-subtle)' }} role="tablist" aria-label="Help sections">
        <TabButton
          role="tab"
          aria-selected={tab === 'getting-started'}
          active={tab === 'getting-started'}
          bold
          onClick={() => setTab('getting-started')}
        >
          Getting started
        </TabButton>
        <TabButton
          role="tab"
          aria-selected={tab === 'visual'}
          active={tab === 'visual'}
          bold
          onClick={() => setTab('visual')}
        >
          Visual editor
        </TabButton>
        <TabButton
          role="tab"
          aria-selected={tab === 'layout-print'}
          active={tab === 'layout-print'}
          bold
          onClick={() => setTab('layout-print')}
        >
          Layout & print
        </TabButton>
        <TabButton
          role="tab"
          aria-selected={tab === 'shortcuts'}
          active={tab === 'shortcuts'}
          bold
          onClick={() => setTab('shortcuts')}
        >
          Shortcuts
        </TabButton>
      </nav>

      <div className="flex-1 overflow-auto min-h-0 text-small space-y-4" style={{ color: 'var(--color-text-muted)' }}>
        {tab === 'getting-started' && (
          <>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>How PatternSoft works</h4>
              <p>
                PatternSoft drafts sewing patterns from your own measurements, lets you adjust them, and prints them
                full size on your home printer.
              </p>
              <ol className="list-decimal list-inside space-y-1 mt-2">
                <li><strong>Measure</strong> — take a few body measurements (the form shows how). Save them, so your next pattern is one click.</li>
                <li><strong>Bust and high bust</strong> — measure both. Standard patterns are drafted for a B cup (bust about 5 cm / 2″ more than high bust). If the difference is bigger, bodices get a <strong>full bust adjustment</strong> automatically: the shoulders and back fit your frame, and only the front gets extra room and a deeper dart. Keep your people in <strong>Menu → Measurements</strong>.</li>
                <li><strong>Draft</strong> — pick one of 28 garments (skirts, tops, T-shirts, shirts and hoodies, dresses, trousers, shorts and leggings) and PatternSoft drafts it to fit. Trousers also need your body rise and waist-to-ankle length.</li>
                <li><strong>Adjust</strong> — drag points and curves, change lengths, add darts and notches. The <strong>Piece</strong> panel on the right edits the selected piece.</li>
                <li><strong>Print</strong> — <strong>Print &amp; export → Print at home</strong> tiles it onto Letter or A4 pages with a test square and page names to tape together.</li>
              </ol>
              {onStartTutorial && (
                <button type="button" className="btn-primary mt-3 px-3 py-2 text-small" onClick={onStartTutorial}>
                  Take the tour
                </button>
              )}
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Ways to start a pattern</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>Draft from your measurements</strong> — the recommended start: a pattern drafted to your body.</li>
                <li><strong>Start from a template</strong> — ready-made shapes and blocks you then adjust.</li>
                <li><strong>Make a shape</strong> — circle skirts, flounces, ruffles and other shapes from a few numbers.</li>
                <li><strong>Blank canvas</strong> — draw your own pieces, or trace a photo of an existing pattern.</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Your patterns</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>Home</strong> lists every pattern you've saved, with a preview. Search, sort into folders, or back them up from there.</li>
                <li><strong>Save</strong> (<span className="font-mono">Ctrl/Cmd+S</span>) keeps a version each time; the clock icon in the top bar lets you go back to an earlier one.</li>
                <li><strong>+ Add sizes</strong> (above the canvas) — draft the same pattern in standard sizes or for someone else's saved measurements. Changes you make to the base size carry over to every size; <strong>Sizes</strong> (top bar) shows them nested, and Print lets you pick which size to print.</li>
                <li><strong>+ New</strong> (pieces list) — add a waistband (sized to the pattern's waist), bias binding (sized to the neckline), patch or in-seam pocket, flounce or sleeve to the pattern, or draw your own piece.</li>
                <li><strong>Opening…</strong> (piece panel, on pieces cut on the fold or with a straight centre front/back seam) — turn the fold or seam into a button opening (extension, CF line and evenly spaced buttonholes) or a zip opening (seam allowance and a notch where the zip ends). The piece is then cut twice.</li>
                <li><strong>Facing…</strong> (piece panel, or a piece's ⋯ menu) — click the neckline, armhole or hem and pick a width: you get a facing piece that copies the edge exactly, ends in the neighbouring seams, and follows every size.</li>
                <li><strong>Measurements…</strong> (above the canvas, on patterns drafted from measurements) — measured wrong, or your size changed? Type the new numbers and the pattern is redrafted. What you changed by hand (a longer hem, moved notches) is kept, and Ctrl+Z undoes it.</li>
                <li><strong>Add fullness</strong> (Piece panel) — <em>Flare</em> slashes the piece from the hem up and opens it at the hem, so the hem gets wider and the waist stays the same; <em>Puff</em> does the same from the top (the top widens to gather, the hem stays — puff sleeves); <em>Gathers</em> spreads it evenly (×1.5 light, ×2 full) for gathering back to fit. The fold or centre seam stays where it is.</li>
                <li><strong>Lengthen or shorten</strong> (Piece panel) — cut-and-spread at the hip line or the middle of a piece; matching pieces (front and back) change together.</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>For advanced users</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>Expert mode</strong> (Settings) shows formula drafts, the construction timeline and grading rules.</li>
                <li><strong>Export file…</strong> saves PDF, SVG, DXF (including <strong>DXF for CLO3D</strong>, with sewing and cutting lines on standard layers), PNG, HPGL for cutters and plotters, and tech packs.</li>
                <li><strong>Local API</strong> (Settings) — an optional local HTTP server, off by default, to read pattern data from other tools on this computer.</li>
              </ul>
            </section>
          </>
        )}

        {tab === 'layout-print' && (
          <>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Printing at home</h4>
              <ol className="list-decimal list-inside space-y-1">
                <li>Choose <strong>Print &amp; export → Print at home</strong> (<span className="font-mono">Ctrl/Cmd+P</span>). Pick Letter or A4 — or A0 if a copy shop prints it on one big sheet.</li>
                <li>The page map shows how many pages you need and how they fit together. Pieces are arranged to use as little paper as possible.</li>
                <li>In your printer's window choose <strong>Actual size</strong> / <strong>100%</strong>, never “Fit to page”.</li>
                <li>Print the page with the <strong>test square</strong> first and measure it. If it's off, your printer is scaling the page.</li>
                <li>Trim each page along its left and top line and tape it to its neighbours: pages are named A1, A2… across and B1, B2… on the next row, with the neighbour's name printed at each edge.</li>
              </ol>
              <p className="mt-2">On the printed pattern you <strong>cut on the solid line</strong> and <strong>sew on the dashed line</strong> (the seam allowance is the space between them).</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Cutting layout</h4>
              <p>
                <strong>Cutting layout</strong> (top bar) shows your pieces on fabric of your width, so you know how much to buy.
                Pick your fabric width (45″ / 60″ or 112 / 140 / 150 cm) and read off the length you need.
              </p>
              <ul className="list-disc list-inside space-y-1 mt-2">
                <li><strong>Folded in half</strong> (the usual way): selvedges together, every piece cut through both layers. Pieces marked “on fold” sit against the fold; a “Cut 2” piece is laid once and gives a mirrored pair.</li>
                <li><strong>Single layer</strong>: for slippery fabric or one-way prints. Every copy is laid out separately, and fold pieces are opened out to their full width.</li>
                <li><strong>Keep grainlines along the fabric</strong> (on by default) only turns pieces end-over-end, so every grainline runs parallel to the selvedge and the garment hangs straight.</li>
                <li>Drag pieces to rearrange them; <strong>Arrange again</strong> packs them tightly again (locked pieces stay put). Overlapping pieces turn red.</li>
                <li>Dashed lines inside each piece are the stitching lines; the outline is where you cut.</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Cutting list</h4>
              <p>Printing at home adds a first page with the cutting list (tick each piece off as you cut it), the fabric you need at 112 and 150 cm (45″ and 60″), and a map of how the pages fit. Turn it off under <strong>Extra page</strong> in the print dialog.</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Other formats</h4>
              <p><strong>Print &amp; export → Export file…</strong> saves a PDF (tiled or one large sheet), SVG, DXF and more. Save your favourite settings as an <strong>export preset</strong>.</p>
            </section>
          </>
        )}

        {tab === 'visual' && (
          <>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Tools</h4>
              <ul className="space-y-1">
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>Select (V)</span> — Select and move points, adjust curves.</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>Add point (A)</span> — Click on a segment or empty space to add points and build the outline.</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>Curve (C)</span> — Convert segments to curves; click a segment or point to edit.</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>Grainline (G)</span> — Draw grainline on the active piece.</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>Notch (N)</span> — Add notches on edges.</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>Measure (M)</span> — Draw a line; use it to calibrate a background image scale (draw a line, enter its real length in your units).</li>
                <li><span className="font-mono font-medium" style={{ color: 'var(--color-text)' }}>Annotate / Rectangle / Line</span> — Add annotations and shapes.</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Tracing over an image</h4>
              <p>To trace a pattern from a photo or PDF: use <strong>Import background image or PDF</strong> in the toolbar to load the image. Position and resize it as needed. Switch to the <strong>Measure (M)</strong> tool, draw a line along a known length on the image (e.g. 10 cm), then enter that real length in the prompt. The canvas scale will lock so you can draw pieces on top at the correct size. Remove the background anytime with the remove button next to the import control.</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Workflow</h4>
              <p>Draw your piece with Add point, then refine with Curve. Use layers and the piece list to organize and show/hide pieces.</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>3D preview</h4>
              <p><strong>3D view</strong> (next to Check pattern) shows the garment on a dress form made to the size you are looking at: drag to turn it, scroll to zoom, switch between Close-up and Whole figure, pick a fabric colour, or hide the form. The width of the pieces at each height decides how the garment hangs, so extra width falls in folds, and a gathered waist shows fine gathers. Collars, hoods, neckbands, cuffs, pockets and buttons are shown; facings, pocket bags and other pieces that sit inside are listed under Not shown. It recognises pieces by their edge names (Waist, Hem, Side seam, Armhole, Sleeve cap…), as drafted from measurements.</p>
              <p className="mt-2">To move a dart, click it and use <strong>Move dart…</strong> in the Dart card, then click where it should go: the shaping stays the same. The Dart card also sets width, length, tilt and which way it is pressed.</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Plus-size grading</h4>
              <p>When adding a grade rule, you can set an <strong>Above step</strong> and optional <strong>dx above</strong> / <strong>dy above</strong> expressions. For sizes beyond that step (e.g. XL and above), those expressions are used instead, so you can apply larger increments for plus sizes.</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Tips</h4>
              <ul className="list-disc list-inside space-y-1">
                <li>Set your preferred units in <strong>Settings</strong> (mm, cm, or in). Background calibration uses that unit.</li>
                <li>Zoom with the mouse wheel; pan with the middle mouse button.</li>
              </ul>
            </section>
          </>
        )}

        {tab === 'shortcuts' && (
          <div className="space-y-4">
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Global</h4>
              <ul className="space-y-1">
                <li><span className="font-mono">Ctrl/Cmd+S</span> — Save</li>
                <li><span className="font-mono">Ctrl/Cmd+O</span> — Open project file</li>
                <li><span className="font-mono">Ctrl/Cmd+P</span> — Print (tiled)</li>
                <li><span className="font-mono">Ctrl/Cmd+N</span> — New document (choose type)</li>
                <li><span className="font-mono">?</span> — Open this help</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Visual editor tools</h4>
              <ul className="space-y-1">
                <li><span className="font-mono">V</span> — Select</li>
                <li><span className="font-mono">A</span> — Add point</li>
                <li><span className="font-mono">C</span> — Curve</li>
                <li><span className="font-mono">G</span> — Grainline</li>
                <li><span className="font-mono">N</span> — Notch</li>
                <li><span className="font-mono">M</span> — Measure (or flip the active piece horizontally, if it already has points)</li>
                <li><span className="font-mono">O</span> — Offset / seam allowance</li>
                <li><span className="font-mono">W</span> — Walk seam (measure length along a chain of points)</li>
                <li><span className="font-mono">T</span> — Annotate</li>
                <li><span className="font-mono">R</span> — Rectangle</li>
                <li><span className="font-mono">D</span> — Constrained point</li>
                <li><span className="font-mono">Esc</span> — Clear selection / cancel tools</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Precision input</h4>
              <ul className="space-y-1">
                <li>When drawing a <strong>line</strong>, a floating input appears; type <span className="font-mono">50</span> or <span className="font-mono">50, 90°</span> (length mm, angle) then Enter to commit.</li>
                <li><span className="font-mono">Shift</span> — Lock angle (when dragging)</li>
                <li><span className="font-mono">Ctrl</span> — Snap override</li>
                <li><span className="font-mono">Alt</span> — Duplicate (context-dependent)</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Editing</h4>
              <ul className="space-y-1">
                <li><span className="font-mono">Shift+Click</span> — Multi-select points</li>
                <li><span className="font-mono">Delete</span> — Delete selected points or notch (base size only)</li>
                <li><span className="font-mono">Ctrl/Cmd+Z</span> — Undo</li>
                <li><span className="font-mono">Ctrl/Cmd+Shift+Z</span> — Redo</li>
                <li><span className="font-mono">Ctrl/Cmd+Y</span> — Redo</li>
                <li><span className="font-mono">Ctrl/Cmd+C</span> — Copy selected points</li>
                <li><span className="font-mono">Ctrl/Cmd+V</span> — Paste points</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Canvas</h4>
              <ul className="space-y-1">
                <li><span className="font-mono">Mouse wheel</span> — Zoom</li>
                <li><span className="font-mono">Middle mouse</span> — Pan</li>
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
