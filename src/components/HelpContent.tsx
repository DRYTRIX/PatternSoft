import { useState, useEffect } from 'react'

export type HelpTab = 'getting-started' | 'visual' | 'layout-print' | 'shortcuts'

export function HelpContent({ onStartTutorial, initialTab }: { onStartTutorial?: () => void; initialTab?: HelpTab }) {
  const [tab, setTab] = useState<HelpTab>(initialTab ?? 'getting-started')
  useEffect(() => {
    if (initialTab) setTab(initialTab)
  }, [initialTab])

  return (
    <div className="flex flex-col h-full min-h-0">
      <nav className="flex gap-1 shrink-0 mb-4 border-b" style={{ borderColor: 'var(--color-border-subtle)' }} role="tablist" aria-label="Help sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'getting-started'}
          className="px-3 py-2 text-small font-medium border-b-2 -mb-px focus-outline"
          style={{
            borderColor: tab === 'getting-started' ? 'var(--color-accent)' : 'transparent',
            color: tab === 'getting-started' ? 'var(--color-accent)' : 'var(--color-text-muted)',
          }}
          onClick={() => setTab('getting-started')}
        >
          Getting started
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'visual'}
          className="px-3 py-2 text-small font-medium border-b-2 -mb-px focus-outline"
          style={{
            borderColor: tab === 'visual' ? 'var(--color-accent)' : 'transparent',
            color: tab === 'visual' ? 'var(--color-accent)' : 'var(--color-text-muted)',
          }}
          onClick={() => setTab('visual')}
        >
          Visual editor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'layout-print'}
          className="px-3 py-2 text-small font-medium border-b-2 -mb-px focus-outline"
          style={{
            borderColor: tab === 'layout-print' ? 'var(--color-accent)' : 'transparent',
            color: tab === 'layout-print' ? 'var(--color-accent)' : 'var(--color-text-muted)',
          }}
          onClick={() => setTab('layout-print')}
        >
          Layout & print
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'shortcuts'}
          className="px-3 py-2 text-small font-medium border-b-2 -mb-px focus-outline"
          style={{
            borderColor: tab === 'shortcuts' ? 'var(--color-accent)' : 'transparent',
            color: tab === 'shortcuts' ? 'var(--color-accent)' : 'var(--color-text-muted)',
          }}
          onClick={() => setTab('shortcuts')}
        >
          Shortcuts
        </button>
      </nav>

      <div className="flex-1 overflow-auto min-h-0 text-small space-y-4" style={{ color: 'var(--color-text-muted)' }}>
        {tab === 'getting-started' && (
          <>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>What is PatternSoft?</h4>
              <p>
                PatternSoft is a pattern-making app for sewing. You can create and edit patterns visually, from a base block, or work with formula drafts. Projects live in the repository; you can also open and save project files or export bundles.
              </p>
              {onStartTutorial && (
                <button type="button" className="btn-primary mt-2 px-3 py-2 text-small" onClick={onStartTutorial}>
                  Start first-pattern tutorial
                </button>
              )}
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Opening and creating</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>New</strong> — Create a new document. Choose Visual pattern, Formula draft, Generator, or From block. For visual, you can start blank or from a template.</li>
                <li><strong>Open</strong> — From repository (Projects panel), from a project file (Ctrl/Cmd+O), or from a .patternsoftbundle.</li>
                <li><strong>Projects panel</strong> — Lists your saved patterns; open one to edit.</li>
                <li><strong>History</strong> (top bar, when a visual pattern is open) — Browse and restore saved versions of the current pattern; a version is recorded on every save.</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Document types</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>Visual pattern</strong> — Draw pieces with points and curves, add grainlines and notches. Best for drafting from scratch or tracing a background image.</li>
                <li><strong>Formula draft (beta)</strong> — Draft from measurement formulas.</li>
                <li><strong>Generator</strong> — Flounce, circle skirt (quarter, half, three-quarter), and other parametric shapes.</li>
                <li><strong>From block</strong> — Start from a base block (bodice, skirt, sleeve) and adjust key measurements.</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Export and CLO3D</h4>
              <p>
                Use <strong>Export…</strong> to save as PDF, SVG, DXF, PNG, HPGL (plotter/cutter), OBJ/EPS/PS, or a tech pack (BOM, point-of-measure chart, thumbnails). For <strong>CLO3D</strong> (virtual fashion / 3D), choose format <strong>DXF (CLO3D)</strong> to export a DXF with sewing line and seam allowance on standard layers. In CLO3D, import the .dxf file; you may need to use the program’s DXF import options (e.g. swap cutting/sewing lines, optimize curves) depending on your workflow.
              </p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Measurement Manager and Local API</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>Measurements</strong> (top bar) — A library of reusable measurement sets, independent of any one pattern; load a saved set into a size in the Visual editor.</li>
                <li><strong>Local API</strong> (Settings → Local API) — An optional local HTTP server, off by default, for reading your pattern data from another tool on the same machine (e.g. a script or a PLM integration). Bearer-token gated, bound to 127.0.0.1 only.</li>
              </ul>
            </section>
          </>
        )}

        {tab === 'layout-print' && (
          <>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Layout view</h4>
              <p>
                The layout view arranges pattern pieces on a virtual sheet for printing or export. Open it from a visual pattern via <strong>Send to Layout</strong>.
              </p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Controls</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>Sheet width</strong> — Width of the fabric or paper (e.g. 1400 mm). Pieces are auto-nested to fit.</li>
                <li><strong>Rotation allowed / Mirror allowed</strong> — When enabled, Auto place tries rotated (0°, 90°, 180°, 270°) and optionally mirrored orientations to reduce used height.</li>
                <li><strong>Gap</strong> — Spacing between pieces in mm.</li>
                <li><strong>Undo / Redo</strong> — Revert or reapply placement and rotation changes. Toolbar buttons or <span className="font-mono">Ctrl/Cmd+Z</span> (undo), <span className="font-mono">Ctrl/Cmd+Shift+Z</span> or <span className="font-mono">Ctrl/Cmd+Y</span> (redo). History is cleared when switching document or running Auto place.</li>
                <li><strong>Export / Print</strong> — Export as PDF (tiled for home printers) or open print preview. Use tiled PDF and your printer’s &quot;Poster&quot; or &quot;Tile&quot; option to print across multiple pages.</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Export formats</h4>
              <p>PDF is best for printing. Use <strong>Export presets</strong> in the Export dialog to save your preferred options (e.g. A4 tiled, with grainlines and notches).</p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Tech pack</h4>
              <p>When exporting as PDF, enable <strong>Tech pack page</strong> to add a first page with instructions (from pattern notes), optional <strong>Materials</strong>, and <strong>Cut list</strong> for a complete pack to share or print.</p>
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
              <p>Use the <strong>3D…</strong> button in the toolbar to preview the active piece in 3D (experimental). The piece needs at least three points. Useful for visualizing how the pattern might look when sewn.</p>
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
