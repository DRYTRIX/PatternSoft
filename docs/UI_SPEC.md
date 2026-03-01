# PatternSoft UI Spec — Redesign & Design System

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
| **Parametric** | Open a parametric pattern | Measurement-based draft UI |
| **Formula** | Open a formula draft | Formula draft UI |
| **Layout** | Open layout for a pattern | Nesting/layout canvas, export/print options |
| **Generator** | Open Generator doc | Flounce, circle skirt, parametric shapes |
| **Settings** | Open Settings tab | App settings (theme, units, expert mode, etc.) |
| **Empty** | No document / no tab | “No document open” empty state with Open/New actions |

Modals/dialogs (overlays): **NewDocumentModal**, **TemplatePickerModal**, **BlockTemplateModal**, **ExportDialog**, **PrintPreviewDialog**, **ConfirmDialog**, **PromptDialog**, **FirstPatternTutorialModal**, **BiasStripCalculator**, **ThreeDPreviewDialog**, **Help** panel.

### Primary user flows

1. **Create & edit pattern**  
   Repository → New → Visual/Parametric/Block/Template → Visual editor (or Parametric/Formula). Edit on canvas; save via Save/Save as file/Export bundle.

2. **Open existing**  
   Repository (or File → Open from repository/file/bundle) → open doc → Visual/Parametric/Layout.

3. **Export / print**  
   From Visual or Layout → Export… or Print… → ExportDialog / PrintPreviewDialog.

4. **Layout for print**  
   Visual → Layout (menu or doc switch) → adjust placement → Export/Print.

5. **Settings**  
   QuickAccessBar → Settings → SettingsView.

### Editor shell (main canvas screen)

The **editor shell** is the layout when a **pattern document** (visual, parametric, formula, layout) is active:

- **App.tsx** structure:
  - **Top:** QuickAccessBar (menu + actions) + DocumentTabs (open docs).
  - **Center row:** Optional left **Panel** (Tools when visual/formula/layout; Projects when repository) | **main** (padding from `--panel-padding`) | optional right **Panel** (Inspector/Properties).
  - **Bottom:** StatusBar (message, cursor/zoom/snap/units).

- **VisualView** (visual editor) adds:
  - **Inline toolbar:** Undo/Redo, Save, Draft/Detail/Grade tabs, **horizontal toolstrip** (Select, Add point, Curve, Grainline, Notch, Measure, etc.), view size, Add point, Validate/Export/Print/3D.
  - **Content row:** Canvas (flex-1) | right column (piece list + inline inspector: piece actions, annotations, seams, construction, grading).
- **Left Panel** when in visual/formula/layout shows **ToolStackPanel** (vertical tool list); tools are **duplicated** in VisualView’s horizontal toolstrip.

### Shared UI components (used across the app)

| Component | Location | Role |
|-----------|----------|------|
| **QuickAccessBar** | AppShell | Top bar: menu (File/Edit/View/…), New/Open/Settings/Tools/Help, Save, panel toggles |
| **DocumentTabs** | AppShell | Tab row for open documents |
| **Panel** | AppShell | Left/right collapsible panel (Tools, Projects, Inspector/Properties) |
| **StatusBar** | AppShell | Footer: message, cursor/zoom/snap/units |
| **ToolStackPanel** | AppShell | Left panel: vertical list of visual tools (when visual doc open) |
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
| **ParametricView** | ✅ | — | — | ✅ |
| **FormulaView** | ✅ | — | — | ✅ |
| **GeneratorView** | ✅ | — | — | ✅ |
| **SettingsView** | ✅ | — | — | ✅ |
| **WelcomeView** | ✅ | — | — | ✅ |
| **NewDocumentModal** | ✅ | — | — | ✅ |
| **TemplatePickerModal** | ✅ | — | ✅ load/error | ✅ |
| **PrintPreviewDialog** | ✅ | — | — | ✅ |
| **ConfirmDialog** | ✅ | — | — | ✅ |

### Global

- [ ] Contrast: semantic colors meet WCAG AA where required.
- [ ] Keyboard: dialogs (Escape, focus trap); DocumentTabs (Enter/Space); toolstrip (focus + shortcuts).
- [ ] StatusBar: `aria-live="polite"` for message (already in place).
- [ ] Responsive: panels collapse to icon-only or hide; main content does not overflow; min viewport ~1024px documented.
