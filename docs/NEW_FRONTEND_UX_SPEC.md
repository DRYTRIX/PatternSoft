# PatternSoft — New Frontend UX Spec

> **Superseded.** This redesign direction is being replaced by a new, Fusion 360/Onshape-inspired
> shell built for PatternSoft's unified parametric model — see `docs/UI_SPEC_V2.md` and
> `docs/PARAMETRIC_MODEL.md`. Kept for historical context.

Redesign specification: information architecture, layouts, interaction model, design system, and migration.

---

## Phase 0 — Repo understanding (bullets)

- **Screens/routes (document-based):** Repository (home), Welcome (first launch), Visual editor, Formula, Layout, Generator, Settings, Empty. No URL routes; `activeDocument.type` in `AppLayoutContext` drives content.
- **Shared UI:** QuickAccessBar, DocumentTabs, Panel, StatusBar, ToolStackPanel, ToolButton; DialogShell, ConfirmDialog, NewDocumentModal, TemplatePickerModal, BlockTemplateModal, ExportDialog, PrintPreviewDialog; PropertiesPanelContent, ProjectsPanel, ValidationPanel; EmptyState, HeadsUpInput, GradeTable.
- **Canvas:** SVG in `PatternCanvas` (zoom, pan, viewBox, rulers, grid); pointer events to inner SVG; no Konva/canvas 2D.
- **State:** React context: AppLayoutContext (docs, panels), VisualEditorContext (active tool), VisualSelectionContext (piece/points/segment/notches), UndoRedoContext, LayoutUndoContext, SaveContext, SettingsContext, StatusBarContext, HelpContext.
- **Editor commands/tools:** `VisualEditorContext` holds `activeTool`; tool logic and hit-test in `VisualView.tsx`; `snapEngine.ts` for snapping; no command palette yet.
- **Top 10 UX pain points:** (1) Tool duplication (left panel + inline toolstrip), (2) Heavy top bar (many menus/buttons), (3) Unclear hierarchy in right panel, (4) No command palette, (5) Modals for every flow, (6) Repository as default tab not a clear “dashboard”, (7) Scattered export/print, (8) Weak tool discoverability, (9) Status bar underused, (10) No clear editor-only shell.

---

## Phase 0 — Repo understanding (summary)

### Screens / routes (document-based, no URL routes)

| Screen | Trigger | Description |
|--------|--------|-------------|
| **Repository** | Open "Repository" tab / first launch | Projects dashboard: search, folders, open/create, try sample |
| **Welcome** | First launch, single doc = Repository | Welcome CTA: Create first pattern, Open projects, Try sample |
| **Visual editor** | Open a visual pattern | Main pattern canvas: pieces, tools, inspector, status |
| **Formula** | Open formula draft | Formula draft UI |
| **Layout** | Open layout for a pattern | Nesting/layout canvas, export/print |
| **Generator** | Open Generator doc | Flounce, circle skirt, and other parametric shapes |
| **Settings** | Open Settings tab | Units, theme, defaults, shortcuts |
| **Empty** | No document | "No document open" with Open/New actions |

### Shared UI components (current)

- **AppShell:** QuickAccessBar, DocumentTabs, Panel, StatusBar, ToolStackPanel, ToolButton  
- **Dialogs:** DialogShell, ConfirmDialog, PromptDialog, NewDocumentModal, TemplatePickerModal, BlockTemplateModal, ExportDialog, PrintPreviewDialog, FirstPatternTutorialModal, BiasStripCalculator, ThreeDPreviewDialog  
- **Panels:** PropertiesPanelContent, ProjectsPanel, ValidationPanel  
- **Other:** EmptyState, HeadsUpInput, GradeTable  

### Canvas / editor implementation

- **Canvas:** SVG-based. `PatternCanvas` in `src/components/PatternCanvas/PatternCanvas.tsx` — zoom (wheel, +/-), pan (middle mouse, arrows), viewBox, rulers, grid, pointer events forwarded to inner SVG for tools.
- **Rendering:** `pieceRendering.ts`, `visualEngine.ts` for path D, seam allowance, notches, grainline; pieces drawn as SVG paths.
- **State:** React context: `AppLayoutContext` (documents, panels), `VisualEditorContext` (active tool), `VisualSelectionContext` (piece, points, segment, notches, grainline), `UndoRedoContext` / `LayoutUndoContext`, `SaveContext`, `SettingsContext`, `StatusBarContext`, `HelpContext`.
- **Editor commands/tools:** Tools live in `VisualEditorContext` (activeTool). Tool handlers are inside `VisualView.tsx` (pointer/keyboard logic, hit-test, applySnap from `snapEngine.ts`). No separate command palette; shortcuts in QuickAccessBar and VisualView.

### Top 10 UX pain points

1. **Tool duplication** — Tools appear in both left Panel (ToolStackPanel) and inline horizontal toolstrip in VisualView; two sources of truth, confusing.
2. **Heavy top bar** — QuickAccessBar has File/Edit/View/Draft/Detail/Grade/Layout/Export/Tools/Help menus plus many buttons (New, Open, Settings, Tools, Fullscreen, Print, Help, Save, Save as file, Export bundle); overwhelming.
3. **Unclear information hierarchy** — Right panel switches between "Inspector" and "Properties" by doc type; content (PropertiesPanelContent) mixes selection props, grading, notes, validation in one scroll.
4. **No command palette** — Power users cannot run actions by keyword (e.g. "export", "undo"); only menu + toolbar.
5. **Modals for every flow** — New, Open, Template, Block, Export, Print, Confirm, Prompt, Tutorial, Bias calc; many clicks to reach common actions.
6. **Repository as default tab** — App opens on Repository; "projects dashboard" is not clearly the home; recent/templates not prominent.
7. **Scattered export/print** — Export and Print live in menu, in VisualView toolbar, and in Layout; no single clear path.
8. **Weak discoverability of tools** — Toolstrip is long (15+ tools), no grouping; shortcuts exist but not shown in a consistent way (e.g. command palette).
9. **Status bar underused** — Only message + coords/zoom/snap; no clickable snap toggle or zoom presets.
10. **No clear "editor mode"** — Visual/Formula/Layout all use the same shell; editor-specific chrome (tool rail, inspector tabs) not standardized.

---

## Phase 1 — New UX architecture

### App structure

- **App entry:** Projects dashboard (open/recent/templates). Repository view is the home; add "Recent" and "Templates" sections for quick access.
- **Main editor workspace:** Single layout for Visual / Formula / Layout: left tool rail, top bar, center canvas, right inspector (Properties / Layers / History or Validation), bottom status bar.
- **Export/print workflow:** From editor top bar or command palette: "Export…" → ExportDialog (A4 tiling, A0, size layers); "Print…" → PrintPreviewDialog. Same flow from Layout view.
- **Settings:** Dedicated document/tab (current); add "Shortcuts" and "Defaults" subsections.

### Navigation model

- **Primary:** Top-level = Document tabs (Repository, open patterns, Settings). No sidebar for "app" nav; only panels (left = tools, right = inspector).
- **Left panel (editor only):** Tool rail — icon-only or icon+label, grouped (Select/Move | Draw | Detail | Measure/Annotate). Collapsible to icons only.
- **Right panel (editor only):** Inspector with tabs: **Properties** (selection, grading, piece metadata), **Layers** (piece list, visibility, order), **History** or **Validation** (undo stack summary or validation list).
- **Top bar:** Global: app logo, document tabs, **command palette trigger (Ctrl/Cmd+K)**, undo/redo, zoom, export, print, panel toggles, save, user/settings. Editor: same plus optional "View size" when grading.

### Action placement

- **Global top bar:** New, Open (dropdown), Save, Undo, Redo, Zoom (dropdown or stepper), Export, Print, Command palette, Panel toggles, Settings.
- **Context menus:** Right-click on canvas (piece, point, segment): context actions (e.g. delete point, add notch).
- **Inspector:** Contextual fields by selection (point → coords/angle; segment → length/radius; piece → name, seam allowance, grading).
- **Command palette:** All major actions (New, Open, Save, Export, Print, Switch tool, Toggle snap, Zoom fit, etc.).

### Default keyboard shortcuts and command palette

- **Command palette:** `Ctrl/Cmd+K` — fuzzy search over: Open, New, Save, Export, Print, Undo, Redo, tool names, "Toggle snap", "Zoom 100%", "Zoom fit", "Toggle left panel", "Toggle right panel".
- **Global:** `Ctrl/Cmd+N` New, `Ctrl/Cmd+O` Open, `Ctrl/Cmd+S` Save, `Ctrl/Cmd+P` Print, `Ctrl/Cmd+Z` Undo, `Ctrl/Cmd+Shift+Z` Redo, `?` Help.
- **Editor tools:** V Select, A Add point, C Curve, G Grainline, N Notch, M Measure, T Annotate, R Rectangle, L Line, O Offset, D Dist+Angle. Esc to Select.
- **View:** `+`/`-` zoom, `0` zoom 100%, `F` fit all.

---

## Phase 2 — Interaction model

### Tool modes

| Mode | Id | Selection | Primary action |
|------|----|-----------|----------------|
| Select/Move | select | Piece, point, segment, notch, grainline | Select, drag to move; nudge with arrows |
| Point | addPoint | — | Add point on segment |
| Curve | curve | Segment | Adjust curve handles |
| Seam allowance | offset | Piece | Set SA in inspector or offset tool |
| Notch | notch | Segment / point | Add/edit notch |
| Text/Label | annotate | — | Add annotation text |
| Measure | measure | — | Measure between points |
| Shapes | rectangle, line | — | Drag to draw |
| Constrained | constrainedPoint, perpendicular, bisect, compass, dart | Segment/point | Constrained construction |

### Selection model

- **Single:** One piece, or one point, or one segment, or one notch, or grainline. Inspector shows that entity.
- **Multi:** Shift+click to add points/notches; piece selection remains single (current). Future: multi-piece for group move.
- **Lasso:** Not implemented; optional for multi-point select.

### Snapping strategy

- **Grid:** Optional grid snap (grid size from settings); applied after other snaps if no snap target.
- **Points:** Endpoint snap (existing); exclude dragged point.
- **Midpoints:** Segment midpoint (existing).
- **Angles:** Optional angle snap (e.g. 15°); from settings.
- **Intersection / perpendicular / tangent:** From `snapEngine.ts`; expose in UI as "Snap to: points, midpoints, grid, angles" in status bar or settings.

### Transform UX

- **Handles:** Point drag, curve handle drag (existing). Selection box with corner/edge handles for multi-point or piece move (future).
- **Numeric inputs:** Inspector shows X, Y, length, angle, radius; edit to transform (existing in PropertiesPanelContent). HeadsUpInput for inline canvas edit (existing).

### Undo/redo

- **Command stack:** Per-document (visual: UndoRedoContext; layout: LayoutUndoContext). Snapshot-based or command-based; keep existing.
- **UI:** Undo/Redo in top bar; optional "History" tab in inspector listing last N actions.

### Contextual inspector

- **Nothing selected:** Empty state: "Select a piece, point, or segment."
- **Point:** X, Y, angle at vertex; delete point.
- **Segment:** Length, radius (if arc); line/arc toggle; delete segment.
- **Piece:** Name, seam allowance, grainline, notches summary; grading; layers.
- **Notch:** Type, position, flip.
- **Grainline:** Angle, length.

---

## Phase 3 — Design system (foundation)

### Design tokens (CSS vars)

- **Spacing:** 4, 8, 12, 16, 24, 32, 40, 48 px (base 8).
- **Font scale:** 12, 14, 16, 18, 20 px; weights 400, 500, 600.
- **Radii:** 4, 8, 12, 9999 (full).
- **Elevation:** shadow-sm, shadow-md, shadow-lg; optional surface-1/2/3 for stacking.
- **Semantic colors:** text, text-muted, border, border-subtle, surface, surface-elevated, accent, accent-hover, accent-subtle, focus-ring, success, warning, error, disabled.
- **Focus ring:** 2px solid var(--color-focus-ring), offset 2px; high-contrast 3px.

### Component library (new `/ui` or `/components/ui`)

- **AppShell:** Shell layout (optional new shell for editor).
- **Toolbar:** Horizontal bar with slots (left, center, right).
- **ToolButton:** Icon + optional label, pressed state, shortcut in tooltip.
- **Panel:** Collapsible left/right panel with title and help.
- **InspectorRow:** Label + control (input, select) for inspector.
- **Button,** **IconButton:** Primary, secondary, ghost, destructive; sizes.
- **Input,** **Select:** Text and select with error state.
- **Tabs:** Underline or pill tabs.
- **Dialog,** **Toast,** **Tooltip,** **Dropdown,** **Checkbox:** Consistent tokens and a11y.

### States

- Hover, active, disabled for all interactive components.
- Validation: error state on inputs; inline message.
- Empty / loading / error for panels and lists; skeletons optional.

### Accessibility

- Keyboard navigation: tab order, Enter/Space for buttons, Escape to close.
- ARIA: labels, roles, aria-expanded, aria-pressed, aria-current.
- Contrast: meet WCAG AA; high-contrast mode support.
- Focus management: trap in modals; restore focus on close; visible focus ring.

---

## Phase 4 — Editor shell layout

- **Left tool rail:** Grouped tools (Select | Point, Curve, Rectangle, Line | Grainline, Notch, Offset | Measure, Annotate | Constrained, Perp, Bisect, Compass, Dart); tooltips with shortcuts; collapsible to icons.
- **Top bar:** Project/file name, undo/redo, zoom control, export, print, command palette, panel toggles.
- **Center:** Canvas only; minimal chrome; clear selection overlays (handles, outline).
- **Right inspector:** Tabs — Properties | Layers | History (or Validation). Content from existing PropertiesPanelContent + piece list + validation/history.
- **Bottom status bar:** Cursor position (X, Y), snap state (on/off, click to toggle), units, warnings (e.g. validation count).

Wire to existing editor logic: same `PatternCanvas`, `VisualEditorContext`, `VisualSelectionContext`, `useUndoRedo`; no rewrite of geometry/snap engine.

---

## Phase 5 — One complete flow (chosen)

**Option A: Open project → edit piece → seam allowance → export A4**

1. **Open:** Dashboard → Recent or Open from file → open visual pattern → EditorShell with canvas and inspector.
2. **Edit:** Select piece, use Point/Curve tools; inspector shows segment length, point coords.
3. **Seam allowance:** Select piece, in Inspector → Properties set seam allowance (or use Offset tool); apply.
4. **Export:** Top bar "Export" or Ctrl/Cmd+K "Export…" → ExportDialog → A4 tiling, size layers → Export.

Screens/dialogs: Dashboard (RepositoryView), EditorShell (VisualView inside), ExportDialog. Ensure one path: Export always from top bar or palette, same dialog.

---

## Phase 6 — Cleanup and migration

- **Remove/deprecate:** Old QuickAccessBar menu bloat; duplicate toolstrip in VisualView once EditorShell tool rail is canonical. Deprecate inline VisualView toolbar in favor of EditorShell top bar + tool rail.
- **Migration checklist:** (1) New tokens and UI components in place. (2) EditorShell wraps Visual, Formula, Layout. (3) Command palette added. (4) Export/Print from shell. (5) Remove duplicate tools from VisualView. (6) Repository "Recent" + "Templates". (7) Inspector tabs (Properties/Layers/History). (8) Status bar snap toggle.
- **Tests:** Component tests for Button, Panel, ToolButton, EditorShell (layout structure); optional E2E for "open → edit → export".
- **Responsive:** Min width ~1024px for editor; panels collapse to icons; tabs scroll on small.

---

## File map (spec → code)

| Spec item | Current location | New/refactor |
|-----------|------------------|---------------|
| Tools | VisualEditorContext, ToolStackPanel, VisualView toolstrip | EditorShell tool rail; single source |
| Inspector | PropertiesPanelContent | EditorShell right panel with tabs |
| Top bar | QuickAccessBar | EditorShell top bar + command palette |
| Canvas | PatternCanvas | Unchanged; slot in EditorShell |
| Status bar | StatusBar | EditorShell status bar; snap toggle |
| Undo/redo | UndoRedoContext, useUndoRedo | EditorShell top bar |
| Snap | snapEngine, settings | Status bar toggle; settings |
