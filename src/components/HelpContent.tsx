import { useState } from 'react'

type HelpTab = 'getting-started' | 'visual' | 'shortcuts'

export function HelpContent() {
  const [tab, setTab] = useState<HelpTab>('getting-started')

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
                PatternSoft is a pattern-making app for sewing. You can create and edit patterns visually, use parametric (measurement-based) drafts, or work with formula drafts. Projects live in the repository; you can also open and save project files or export bundles.
              </p>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Opening and creating</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>New</strong> — Create a new document. Choose Visual pattern, Parametric pattern, or Formula draft. For visual, you can start blank or from a template.</li>
                <li><strong>Open</strong> — From repository (Projects panel), from a project file (Ctrl/Cmd+O), or from a .patternsoftbundle.</li>
                <li><strong>Projects panel</strong> — Lists your saved patterns; open one to edit.</li>
              </ul>
            </section>
            <section>
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Document types</h4>
              <ul className="list-disc list-inside space-y-1">
                <li><strong>Visual pattern</strong> — Draw pieces with points and curves, add grainlines and notches. Best for drafting from scratch or tracing a background image.</li>
                <li><strong>Parametric pattern</strong> — FreeSewing-style drafts driven by measurements. Pick a design, set measurements, generate the pattern.</li>
                <li><strong>Formula draft (beta)</strong> — Draft from measurement formulas.</li>
              </ul>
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
              <h4 className="text-small font-medium mb-2" style={{ color: 'var(--color-text)' }}>Workflow</h4>
              <p>Draw your piece with Add point, then refine with Curve. Use <strong>Import background</strong> to add an image or PDF; draw a line with the Measure tool and enter its real length (in your chosen units in Settings) to set scale. Use layers and groups to organize pieces.</p>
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
                <li><span className="font-mono">M</span> — Measure</li>
                <li><span className="font-mono">Esc</span> — Clear selection / cancel tools</li>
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
