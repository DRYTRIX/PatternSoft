# PatternSoft UI Spec — Redesign & Design System

> **Superseded.** The "Minimal Pro CAD" direction described here is being replaced by a new,
> Fusion 360/Onshape-inspired shell built for PatternSoft's unified parametric model — see
> `docs/UI_SPEC_V2.md` and `docs/PARAMETRIC_MODEL.md`. Kept for historical context.

This spec covers: **Phase 0** (screens/flows), **Phase 1** (design directions + chosen direction), **Phase 2** (tokens + components), and **PR plan** with file list.

---

## Phase 0 — Understand

### User-facing screens / “routes”

Navigation is **document-based** (no URL routes): the active document type determines the main content. Document types act as screens:

| Screen | Trigger | Description |
|--------|--------|-------------|
| **Repository** | Open "Repository" tab or first launch | Project list: search, folders, create/open pattern, try sample |
| **Welcome** | First launch, single doc = Repository | Welcome CTA: Create first pattern, Open projects, Try sample |
| **Visual editor** | Open a visual pattern | Main pattern canvas: pieces, tools, draft/detail/grade, inspector |
| **Formula** | Open a formula draft | Formula draft UI |
| **Layout** | Open layout for a pattern | Nesting/layout canvas, export/print options |
| **Generator** | Open Generator doc | Flounce, circle skirt, and other parametric shapes |
| **Settings** | Open Settings tab | App settings (theme, units, expert mode, etc.) |
| **Empty** | No document / no tab | “No document open” empty state with Open/New actions |

Modals/dialogs (overlays): **NewDocumentModal**, **TemplatePickerModal**, **BlockTemplateModal**, **ExportDialog**, **PrintPreviewDialog**, **ConfirmDialog**, **PromptDialog**, **FirstPatternTutorialModal**, **BiasStripCalculator**, **ThreeDPreviewDialog**, **Help** panel.

### Primary user flows

1. **Create & edit pattern**  
   Repository → New → Visual/Block/Template/Formula → Visual editor (or Formula). Edit on canvas; save via Save/Save as file/Export bundle.

2. **Open existing**  
   Repository (or File → Open from repository/file/bundle) → open doc → Visual/Formula.

3. **Export / print**  
   From Visual (Draft/Detail/Grade/Layout mode) → Export… or Print… → ExportDialog / PrintPreviewDialog.

4. **Layout for print**  
   Visual → switch to Layout mode (mode-switcher tab, "Send to Layout" action, or QuickAccessBar) → adjust placement → Export/Print. Layout is a mode of the same visual-editor window now, not a separate document — `LayoutView` is unchanged internally, just fed live `pieces`/`grading` from `VisualView` instead of being opened via `openDocument`.

5. **Settings**  
   QuickAccessBar → Settings → SettingsView.

### Editor shell (main canvas screen)

The **editor shell** (`EditorShell.tsx`) is the layout when a **pattern-editor document** (visual, formula, layout — see `isPatternEditorDocument` in `App.tsx`) is active. Repository, Settings, Generator, and Measurement Manager use the older flat `App.tsx` layout instead (optional left/right `Panel` around `main`), not this shell.

- **EditorShell structure:**
  - **No top bar of its own.** `EditorShellTopBar` (Undo/Redo, Save, Export, Print, Commands, panel toggles) was removed — every action it offered was already reachable one row up in `QuickAccessBar` and/or inline in the active document view's own toolbar (see below), so it was a fully redundant stacked bar, not a distinct one.
  - **Center row:** `ToolRail` (left, vertical tool icons — the single tool-rail implementation; `AppShell`'s earlier `ToolStackPanel` was a byte-for-byte duplicate and has been removed) | **main** (padding from `--panel-padding`) | `InspectorTabs` (right — Properties / Piece / Pieces / Validation).
  - **Bottom:** StatusBar (message, cursor/zoom/snap/units).
  - Above `EditorShell` itself, `App.tsx` still renders `QuickAccessBar` (menu + actions) and `DocumentTabs` (open docs).

- **VisualView** (visual editor), rendered inside `EditorShell`'s main area, keeps its own Draft/Detail/Grade/**Layout** mode tabs and horizontal tool strip (view-size selector, Actions menu, Import SVG, Snap/Pts — all specific to visual editing, not available elsewhere). Its former large inline right-hand column (piece properties, material/fabric, annotations, seams, grading, grade rules) is portaled wholesale into `InspectorTabs`' new "Piece" tab instead of rendering beside the canvas — same component, same live state and handlers, relocated via `InspectorSlotsContext` (a stable DOM-node ref InspectorTabs publishes) rather than duplicated. The canvas now fills the full row width in this mode. `InspectorTabs`' former "Layers" tab was actually a piece switcher (`LayersPanelContent` → `focusPiece`), not layer management, and duplicated VisualView's own inline piece list — renamed "Pieces" and de-duplicated (the inline copy remains only in kiosk mode, which has no Inspector). `InspectorTabs` reads live editing state through `useVisualValidation`/`VisualActionsContext` rather than the last-saved `activeDocument.pattern`, so it no longer lags behind unsaved edits.
- **Layout mode**: selecting "Layout" in the mode tabs (or "Send to Layout", or QuickAccessBar's Layout menu) sets shared `canvasViewMode` state (`InspectorSlotsContext`) to `'layout'`; VisualView then renders `LayoutView` in place of its own canvas+Inspector row, passing a `PatternRecord` synthesized from its live `pieces`/`grading`. `LayoutView`'s own props contract is unchanged. The global Undo/Redo in `QuickAccessBar`/command palette follows `canvasViewMode` (not `activeDocument.type`) to pick between the visual and layout undo stacks, since entering Layout mode no longer changes the document type.
- **Version history drawer**: `QuickAccessBar` has a "History" button (visible when a visual document is active) that opens `VersionHistoryPanel` in a `DialogShell`-based drawer, fed by `InspectorSlotsContext`'s `historyDrawerOpen` state — it's a per-pattern timeline, not a property of the current selection, so it doesn't live in the tabbed Inspector. Block-library actions ("Save as block"/"Insert block") stay inline in VisualView's own piece toolbar — they're two compact actions, not a browsable library section.

### Shared UI components (used across the app)

| Component | Location | Role |
|-----------|----------|------|
| **QuickAccessBar** | AppShell | Top bar: menu (File/Edit/View/…), New/Open/Settings/Tools/Help, Save, panel toggles |
| **DocumentTabs** | AppShell | Tab row for open documents |
| **Panel** | AppShell | Left/right collapsible panel (Tools, Projects, Inspector/Properties) |
| **StatusBar** | AppShell | Footer: message, cursor/zoom/snap/units |
| **ToolRail** | EditorShell | Left panel in the editor shell: vertical list of visual tools (single implementation — see note above) |
| **InspectorTabs** | EditorShell | Right panel in the editor shell: Properties / Piece / Pieces / Validation tabs |
| **DialogShell** | components | Modal container: backdrop, focus trap, Escape, panel-chrome |
| **ConfirmDialog** | components | Alert dialog with confirm/cancel (uses DialogShell) |
| **EmptyState** | components | Empty/placeholder: title, description, primary/secondary actions; compact variant |
| **NewDocumentModal** | components | “New document” type picker (uses DialogShell) |
| **ExportDialog** | components | Export format/options (uses DialogShell) |
| **PropertiesPanelContent** | Panels | Right panel content: selection props, grading, notes, piece metadata |
| **ProjectsPanel** | Panels | Left panel: project list, search, open/add |
| **ValidationPanel** | components | Validation errors/warnings in inspector |

Styles: **index.css** — design tokens (colors, spacing, radii, shadows, typography), utility classes (`btn-primary`, `btn-secondary`, `input-base`, `panel-chrome`, `focus-outline`, etc.).

---

## Phase 1 — Design direction (3 concepts)

### A) Minimal “Pro CAD”

- **Layout:** Top bar (file/project, undo/redo, zoom, export); **left vertical tool rail** (icon-only or icon+label); **right inspector** (context-sensitive); **bottom status** (cursor, snap, units). Canvas fills center; no decorative frames.
- **Typography:** Neutral sans (e.g. Inter); scale 12 / 14 / 16 / 18 / 20; monospace for coordinates and dimensions.
- **Spacing:** 4–8–12–16–24–32–40–48 px from 8px base.
- **Colors:** Neutral gray bg/surface; single accent (teal) for actions and selection; semantic success/warning/error; low saturation.
- **Icons:** Outline, 20px tools, 16px panel actions; consistent stroke.
- **Buttons:** Secondary = ghost/border; primary = solid accent; tool active = accent underline or subtle fill.
- **Empty/dialog/toast:** Minimal copy; one primary action; toasts small, top-right or status bar.

### B) Friendly “Maker / Sewing Studio”

- **Layout:** Same top/left/right/bottom structure but with more padding, rounded panels, and optional “welcome” hints.
- **Typography:** Slightly warmer sans; same scale; labels a bit larger for accessibility.
- **Spacing:** Slightly more generous (e.g. 8–16–24–32–48).
- **Colors:** Warmer neutrals; same teal accent; optional soft background tint.
- **Icons:** Rounded stroke or mixed with subtle fill for primary actions.
- **Buttons:** More rounded; primary has soft shadow; tool active = pill or filled icon.
- **Empty/dialog/toast:** Friendlier copy; illustrations or icons in empty states; toasts with optional illustration.

### C) Compact “Power User”

- **Layout:** Denser top bar (combined menu + actions); narrow left tool rail (icon-only); right inspector in tabs or collapsible sections; status bar single line.
- **Typography:** Slightly smaller base (e.g. 13px); same scale ratios; monospace for numbers.
- **Spacing:** Tighter (4–6–8–12–16–24–32).
- **Colors:** Same semantic system; higher contrast for density.
- **Icons:** 18px tools, 14px panel; outline only.
- **Buttons:** Smaller padding; secondary = text or minimal border; tool active = left border or dot.
- **Empty/dialog/toast:** Short copy; keyboard-first hints; toasts minimal.

---

### Chosen direction: **A) Minimal “Pro CAD”**

**Why it fits PatternSoft:**

- **Audience:** Pattern designers and technical users who expect precision and efficiency (Figma/CAD-lite). Pro CAD aligns with that.
- **Canvas-first:** Most time is spent on the canvas; minimal chrome and a clear left tool rail + right inspector match established pro tools.
- **Consistency:** The codebase and existing style guide already use Inter, teal accent, and minimal shadows; extending that is easier and avoids visual drift.
- **Accessibility & scalability:** Neutral palette and clear hierarchy work well with high-contrast and future theming; spacing scale supports responsive behavior.

Implementation will follow **Minimal Pro CAD**: left vertical tool rail, top bar (file/undo/redo/zoom/export), right inspector, bottom status bar, tokens and components as defined below.

---

## Phase 2 — Design system (tokens + components)

### Design tokens (CSS variables in `src/index.css`)

- **Spacing:** `--space-1` … `--space-8` (4–48px), `--panel-padding`, `--dialog-padding`, `--panel-padding-tight`.
- **Typography:** `--text-xs` … `--text-xl`; classes: `.text-window-title`, `.text-panel-title`, `.text-body`, `.text-small`, `.font-mono`.
- **Radii:** `--radius-sm`, `--input-radius`, `--panel-radius`, `--radius-full`.
- **Borders:** `--border-width`, `--color-border`, `--color-border-subtle`.
- **Shadows:** `--shadow-sm`, `--shadow-md`, `--shadow-lg` (dropdowns/dialogs only).
- **Semantic colors:** `--color-app-bg`, `--color-surface`, `--color-surface-elevated`, `--color-panel`, `--color-text`, `--color-text-muted`, `--color-accent`, `--color-accent-hover`, `--color-accent-subtle`, `--color-focus-ring`, `--color-disabled`, `--color-success`, `--color-warning`, `--color-error`, `--color-info`.
- **Dark / dark-dim / high-contrast:** Overrides in `index.css` for all of the above.

### Component standards

- **Button:** `btn-primary`, `btn-secondary`, `btn-destructive`; focus-visible ring `--color-focus-ring`; disabled opacity + optional `--color-disabled`.
- **IconButton:** Same as button; square or rounded; 32–40px touch target; icon 16–20px.
- **ToolButton:** Icon 20px + optional label; active = `--color-accent-subtle` bg + `--color-accent` text; `aria-pressed`; tooltip with shortcut e.g. “Select (V)”.
- **Input:** `input-base`; focus border + ring; error state; label/helper via tokens.
- **Select / Dropdown:** Trigger + popover `panel-chrome dropdown-menu`; `--shadow-lg`; keyboard Escape.
- **Tabs:** Underline or pill; active `--color-accent`; `aria-selected`.
- **Panel:** `panel-chrome`; header `--space-7` height, `--space-3` padding; body `--panel-padding`.
- **Divider:** `--color-border-subtle`, 1px.
- **Modal:** DialogShell; `--dialog-padding`, `--shadow-md`, `--panel-radius`.
- **Toast:** StatusBar = single message; future toasts: small panel-chrome, aria-live.
- **Tooltip:** `title` for native; shortcut in text.
- **Checkbox:** `checkbox-ds`; accent-color.
- **Table rows:** Zebra or hover via `--color-surface-elevated` / subtle border.

### Interaction standards

- **Hover/active/disabled:** Buttons use hover bg (e.g. gray-200 / white/10); disabled `disabled:opacity-50` and optional disabled color.
- **Validation:** Error state on inputs; inline message `--color-error`.
- **Loading:** Skeleton or spinner; use tokens for bg/color.
- **Keyboard focus:** `focus-visible` outline 2px `--color-focus-ring`; high-contrast 3px.
- **Reduced motion:** `prefers-reduced-motion` respect for dialogs/transitions where applicable.

---

## PR plan (4–6 PRs)

| PR | Scope | Key files |
|----|--------|-----------|
| **1** | Tokens + theme | `src/index.css` |
| **2** | Component refactors (tokens + ToolButton) | `ToolStackPanel`, `Panel`, `DocumentTabs`, `DialogShell`, `QuickAccessBar`, `ConfirmDialog`, `NewDocumentModal`, new `ToolButton.tsx` |
| **3** | Editor shell redesign | `App.tsx`, `VisualView.tsx`, `Panel.tsx`, `EmptyState` usage |
| **4** | Key screens: Repository + Export | `RepositoryView.tsx`, `ExportDialog.tsx` |
| **5** | Quality bar | A11y (contrast, focus, aria), empty/loading/error states, responsive, UI migration checklist |

### Suggested commit messages

- **PR 1:** `feat(ui): extend design tokens and theme overrides for Pro CAD direction`
- **PR 2:** `refactor(ui): shared ToolButton and token-based shell components`
- **PR 3:** `feat(ui): editor shell redesign — tool rail, top bar, inspector, status bar`
- **PR 4:** `feat(ui): redesign Repository and Export screens with design system`
- **PR 5:** `fix(ui): accessibility, empty/loading/error states, responsive, migration checklist`

---

## Files changed (summary)

### PR 1 — Tokens + theme
- **`src/index.css`**
  - Button disabled: `:disabled` opacity 0.6, cursor not-allowed; hover only when not disabled.
  - High-contrast: `btn-destructive:focus-visible` outline.
  - Reduced motion: `@media (prefers-reduced-motion: reduce)` for dialog transitions.
  - New tokens: `--panel-width`, `--panel-width-max`.
  - New utility: `.btn-tool` and `.btn-tool-horizontal` for tool buttons (ToolStackPanel + future toolstrip).

### PR 2 — Component refactors + ToolButton
- **New: `src/components/AppShell/ToolButton.tsx`** — Shared tool button: icon, label, shortcut tooltip, `pressed`, `variant` (vertical | horizontal). Uses `.btn-tool` and design tokens.
- **`src/components/AppShell/ToolStackPanel.tsx`** — Uses `ToolButton` for each tool; same behavior, token-based styling.
- **`src/components/AppShell/Panel.tsx`** — Panel width/min/max use `var(--panel-width)` and `var(--panel-width-max)`.
- **`src/components/AppShell/index.ts`** — Export `ToolButton`.
- **`DocumentTabs`**, **`QuickAccessBar`**, **`DialogShell`**, **`ConfirmDialog`**, **`NewDocumentModal`** — Already use design tokens; no code change in this PR (audited).

(VisualView toolstrip uses `ToolButton` with `variant="horizontal"` as of Phase 3.)

### PR 3 — Editor shell (Phase 3)
- **`src/views/VisualView.tsx`** — Toolstrip refactored to use shared `ToolButton` (variant="horizontal"); added `VISUAL_TOOL_ICONS`, `VISUAL_TOOL_SHORTCUTS`, `VISUAL_TOOL_TITLES`; toolbar row uses `minHeight: var(--space-7)` and token-based spacing.
- **`src/components/AppShell/ToolButton.tsx`** — Added optional `title` prop for custom tooltip (used by VisualView for Rectangle, Line, Offset, Perp, Bisect, Compass, Dart).

---

## Phase 5 — UI migration checklist

Use this to roll the redesign across remaining screens. For each screen:

1. **Tokens:** Replace ad-hoc colors with semantic tokens (`--color-*`), spacing with `--space-*`, radii with `--radius-*` / `--input-radius` / `--panel-radius`.
2. **Components:** Use `btn-primary` / `btn-secondary` / `btn-destructive`, `input-base`, `panel-chrome`, `focus-outline`, `checkbox-ds` where applicable.
3. **Empty / loading / error:** Use `EmptyState` for empty and “select something” states; loading: `role="status"` and `aria-live="polite"`; error: `role="alert"` and `--color-error`.
4. **Accessibility:** `aria-label` or visible labels on controls; `focus-visible` outline; high-contrast and reduced-motion tested.
5. **Responsive:** App shell supports collapsible left/right panels; main content uses `min-w-0` to allow shrink; target minimum viewport ~1024px for editor.

### Per-screen checklist

| Screen | Tokens | EmptyState | Loading/Error | A11y (labels, focus) |
|--------|--------|------------|---------------|------------------------|
| **Repository** | ✅ | ✅ | ✅ | ✅ |
| **ExportDialog** | ✅ | n/a | ✅ error | ✅ |
| **Visual editor** | ✅ | — | — | ✅ toolstrip |
| **LayoutView** | ✅ | ✅ (wrong type) | — | ✅ |
| **FormulaView** | ✅ | — | — | ✅ |
| **GeneratorView** | ✅ | — | — | ✅ |
| **SettingsView** | ✅ | — | — | ✅ |
| **WelcomeView** | ✅ | — | — | ✅ |
| **NewDocumentModal** | ✅ | — | — | ✅ |
| **TemplatePickerModal** | ✅ | — | ✅ load/error | ✅ |
| **PrintPreviewDialog** | ✅ | — | — | ✅ |
| **ConfirmDialog** | ✅ | — | — | ✅ |

### Global

- [x] Contrast: semantic colors meet WCAG AA where required. Spot-checked the text-muted/border/error token pairs against each theme's surface/panel backgrounds; found and fixed one real failure — `.dark`'s `--color-text-muted` reused the light theme's `--color-gray-500` (3.7:1 on `#111827`, below the 4.5:1 normal-text minimum) instead of the lighter gray `dark-dim` already uses (`#94A3B8`, ~7.3:1). `--color-border-subtle` is low-contrast by design but only used for decorative `.panel-chrome` dividers, not a required-to-perceive control boundary, so it's exempt from the 3:1 non-text criterion.
- [x] Keyboard: dialogs (Escape, focus trap); DocumentTabs (Enter/Space); toolstrip (focus + shortcuts). All dialogs route through `DialogShell` (Escape, `role="dialog"`/`aria-modal`, full Tab focus trap, focus restore on close) except `CommandPalette`, which had Escape/`role`/`aria-modal` but no trap — added the same trap pattern directly to it. `DocumentTabs` already had `role="tab"`/`onKeyDown` for Enter/Space.
- [x] StatusBar: `aria-live="polite"` for message (already in place).
- [x] Responsive: panels collapse to icon-only or hide; main content does not overflow; min viewport ~1024px documented. Already enforced/documented in `src/index.css` (`.editor-shell-root` min-width 800px at the ≥1024px breakpoint, with a comment noting the ~1024px target).
