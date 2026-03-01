# PatternSoft Frontend Redesign — PR Plan

5–8 PRs for incremental rollout. Each PR is independently reviewable and rollback-safe.

---

## PR #1 — Design tokens + base UI components + AppShell scaffolding

**Scope:** Introduce design tokens (CSS vars) in a single tokens layer; add reusable components Button, IconButton, Input, Panel, Tooltip, Toast; add AppShell scaffolding (layout wrapper only, no behavior change). No removal of existing styles.

**Files touched:**
- **New:** `src/ui/tokens.css` — design tokens (spacing, font, radii, elevation, semantic colors, focus).
- **New:** `src/ui/Button.tsx`, `src/ui/IconButton.tsx`, `src/ui/Input.tsx`, `src/ui/Panel.tsx`, `src/ui/Tooltip.tsx`, `src/ui/Toast.tsx`, `src/ui/index.ts`.
- **New:** `src/components/AppShell/AppShell.tsx` — scaffolding (optional shell with slots).
- **Modified:** `src/index.css` — import `tokens.css`; keep existing vars for backward compatibility.
- **Modified:** `src/components/AppShell/index.ts` — export AppShell.

**Risks:** Token names might conflict with existing `--color-*` in index.css; use a prefix (e.g. `--ps-*`) or keep same names and merge. New components not yet used everywhere.

**Rollback:** Revert PR; remove `src/ui/*` and AppShell scaffolding; restore index.css.

---

## PR #2 — EditorShell layout wired to existing editor view

**Scope:** New EditorShell component: left tool rail, top bar (file/undo/redo/zoom/export/print/command-palette trigger), center canvas slot, right inspector with tabs (Properties / Layers / History), bottom status bar. Wire VisualView (and optionally LayoutView) to render inside EditorShell so the new layout is used when a pattern editor is active. Keep existing logic (PatternCanvas, contexts) unchanged; only layout and chrome change.

**Files touched:**
- **New:** `src/components/EditorShell/EditorShell.tsx` — layout with ToolRail, TopBar, CanvasSlot, InspectorTabs, StatusBar.
- **New:** `src/components/EditorShell/ToolRail.tsx`, `EditorShellTopBar.tsx`, `InspectorTabs.tsx` (or inline in EditorShell).
- **New:** `src/components/EditorShell/index.ts`.
- **Modified:** `src/App.tsx` — when `activeDocument?.type` is visual/layout/formula, wrap MainContent area in EditorShell and pass canvas + inspector content as children/slots.
- **Modified:** `src/views/VisualView.tsx` — render canvas + existing toolbar content into EditorShell slots (or App.tsx composes EditorShell with VisualView as child).

**Risks:** EditorShell might need to read many contexts (undo, selection, tools, status bar); keep context usage in shell minimal and pass props/callbacks from App or VisualView. Right panel content (PropertiesPanelContent) might need to be split into tabs.

**Rollback:** Revert PR; App again renders Panel + main + Panel without EditorShell; VisualView unchanged.

---

## PR #3 — Command palette (Ctrl/Cmd+K)

**Scope:** Add command palette: fuzzy search over actions (New, Open, Save, Export, Print, Undo, Redo, tool names, Toggle snap, Zoom fit, panel toggles). Trigger from top bar button and Ctrl/Cmd+K. Use new Dialog/Modal from design system.

**Files touched:**
- **New:** `src/components/CommandPalette.tsx` (or `src/ui/CommandPalette.tsx`).
- **Modified:** EditorShell top bar — add palette trigger; register global shortcut.
- **Modified:** `src/App.tsx` or main — keyboard listener for Ctrl/Cmd+K.

**Risks:** Shortcut might conflict with browser/OS; use preventDefault. Palette needs access to all actions (open doc, save, etc.) via context or props.

**Rollback:** Remove CommandPalette and shortcut; top bar trigger only.

---

## PR #4 — Inspector tabs (Properties / Layers / History or Validation)

**Scope:** Right panel in EditorShell shows tabs: Properties (current PropertiesPanelContent), Layers (piece list, visibility, order), History (undo list or placeholder) or Validation (ValidationPanel). Refactor PropertiesPanelContent if needed to be a single tab content.

**Files touched:**
- **New:** `src/components/EditorShell/InspectorTabs.tsx` (or extend existing) with tab state.
- **New:** `src/components/Panels/LayersPanelContent.tsx` — piece list for current pattern.
- **Modified:** `src/components/EditorShell/EditorShell.tsx` — use InspectorTabs; pass Properties, Layers, Validation as tab panels.
- **Modified:** `src/components/Panels/PropertiesPanelContent.tsx` — optional extract of validation block to Validation tab.

**Risks:** Layers panel needs piece list from visual/layout context; ensure data flow.

**Rollback:** Single panel again (Properties only); hide tabs.

---

## PR #5 — Consolidate tools in EditorShell; remove duplicate toolstrip from VisualView

**Scope:** Tool rail in EditorShell is the single source for tool selection. Remove the horizontal toolstrip and duplicate tool buttons from VisualView; keep only canvas and any tool-specific overlays. Tool state still from VisualEditorContext.

**Files touched:**
- **Modified:** `src/views/VisualView.tsx` — remove inline toolstrip and redundant toolbar section that duplicates ToolStackPanel; keep Undo/Redo, Zoom, Export, Print in EditorShell top bar or keep minimal bar (e.g. View size, Validate) if not moved to shell.
- **Modified:** `src/components/EditorShell/ToolRail.tsx` — ensure all tools from VISUAL_TOOLS_ORDER with correct shortcuts and labels.

**Risks:** VisualView might have tool-specific UI (e.g. compass state); ensure that still works when tool is selected from rail.

**Rollback:** Restore toolstrip in VisualView; tool rail remains secondary.

---

## PR #6 — Status bar improvements (snap toggle, zoom presets)

**Scope:** Status bar shows cursor, snap state, units; make "Snap: On/Off" clickable to toggle; add zoom presets (100%, Fit) in status bar or top bar. Use existing StatusBarContext and settings.

**Files touched:**
- **Modified:** `src/components/EditorShell/EditorShellStatusBar.tsx` or `src/components/AppShell/StatusBar.tsx` — clickable snap toggle; optional zoom buttons.
- **Modified:** Settings or context — persist snap-on-by-default if needed.

**Risks:** None significant.

**Rollback:** Revert to non-clickable status text.

---

## PR #7 — Projects dashboard (Recent + Templates) and Export/Print from shell

**Scope:** Repository view: add "Recent" section (recently opened files from localStorage or backend); promote "Templates" as a section. Ensure Export and Print are reachable from EditorShell top bar and command palette only (single path); remove or simplify duplicate Export/Print from old QuickAccessBar when in editor.

**Files touched:**
- **Modified:** `src/views/RepositoryView.tsx` — layout with Recent + Templates + All projects.
- **Modified:** `src/context/AppLayoutContext.tsx` or new hook — recent documents list.
- **Modified:** `src/components/EditorShell/EditorShellTopBar.tsx` — Export, Print buttons.
- **Modified:** `src/components/AppShell/QuickAccessBar.tsx` — when editor is active, fewer buttons (or hide Export/Print from here when EditorShell is shown).

**Risks:** Recent list persistence and clearing.

**Rollback:** Repository view without Recent; Export/Print back in QuickAccessBar.

---

## PR #8 — Cleanup: deprecate old panel chrome, add UI tests, responsive tweaks

**Scope:** Remove or deprecate any redundant layout code; add component-level tests for Button, Panel, ToolButton, EditorShell (e.g. Vitest + React Testing Library); ensure editor shell and panels behave at 1024px and 1280px (collapse, scroll).

**Files touched:**
- **New:** `src/ui/__tests__/Button.test.tsx`, `Panel.test.tsx`, `EditorShell.test.tsx` (or in components).
- **Modified:** `src/components/AppShell/Panel.tsx` — use design system Panel from ui if migrated.
- **Modified:** EditorShell and Panel — min-width, overflow, responsive classes.
- **Deleted or deprecated:** Unused toolbar fragments, duplicate styles.

**Risks:** Test maintenance; possible flakiness.

**Rollback:** Revert tests and responsive changes; keep deprecated code.

---

## PR #3–#6 — Additional files (continued implementation)

### PR #3 — Command palette
- **New:** `src/context/CommandPaletteContext.tsx` — open state, registerCommands, Ctrl/Cmd+K and Escape.
- **New:** `src/components/CommandPalette/CommandPalette.tsx` — modal with search, fuzzy filter, keyboard nav.
- **New:** `src/components/CommandPalette/CommandPaletteCommands.tsx` — builds command list from app context and registers with palette.
- **New:** `src/components/CommandPalette/index.ts` — barrel.
- **Modified:** `src/main.tsx` — wrap App in CommandPaletteProvider.
- **Modified:** `src/App.tsx` — render CommandPalette when open, CommandPaletteCommands, pass setCommandPaletteOpen to EditorShell.
- **Modified:** `src/components/AppShell/QuickAccessBar.tsx` — ⌘K button, listener for `patternsoft-open-file`.
- **Modified:** `src/components/EditorShell/EditorShellTopBar.tsx` — already had onCommandPalette slot; EditorShell receives it from App.

### PR #4 — Layers panel
- **New:** `src/components/Panels/LayersPanelContent.tsx` — piece list from useVisualActions, click to focus piece.
- **Modified:** `src/components/EditorShell/InspectorTabs.tsx` — use LayersPanelContent in Layers tab.

### PR #5 — Compact toolbar in VisualView
- **New:** `src/context/EditorShellContext.tsx` — inEditorShell flag.
- **Modified:** `src/App.tsx` — wrap EditorShell content in EditorShellProvider inEditorShell.
- **Modified:** `src/views/VisualView.tsx` — useEditorShell(); when inEditorShell show compact toolbar (Draft/Detail/Grade, View size, Actions dropdown, Import SVG, Snap/Pts); else show full toolbar.

### PR #6 — Status bar snap toggle
- **Modified:** `src/components/AppShell/StatusBar.tsx` — Snap: On/Off as button dispatching `patternsoft-toggle-snap`.
- **Modified:** `src/views/VisualView.tsx` — listen for `patternsoft-toggle-snap`, toggle setSnapToGrid.

### PR #7 — Projects dashboard (Recent + Templates)
- **New:** `src/hooks/useRecentDocuments.ts` — recent list in localStorage, addRecent, clearRecent, max 10.
- **Modified:** `src/App.tsx` — use useRecentDocuments, addRecent when activeDocument changes (non-repo/non-settings).
- **Modified:** `src/views/RepositoryView.tsx` — Recent section (recentPatterns from recent ∩ patterns), Templates section with “New from template…” (calls onAddPattern).

### PR #8 — Cleanup, UI tests, responsive
- **Modified:** `src/index.css` — responsive: .editor-shell-main padding at max-width 1023px, .editor-shell-root min-width 800px at 1024px+.
- **Modified:** `src/components/EditorShell/EditorShell.tsx` — add classes editor-shell-root, editor-shell-main; min-w-0 on middle row.
- **New:** `src/ui/__tests__/Button.test.tsx` — Button export test.
- **New:** `src/components/EditorShell/__tests__/EditorShell.test.tsx` — EditorShell export test.
- **New:** `src/hooks/__tests__/useRecentDocuments.test.ts` — RecentDocumentEntry shape test.

---

## PR #1 + PR #2 — Files created and modified

### New files (PR #1)

| File | Reason |
|------|--------|
| `src/ui/tokens.css` | Design tokens: elevation, component heights, focus ring, reduced-motion. |
| `src/ui/Button.tsx` | Reusable Button with variant/size, focus ring, a11y. |
| `src/ui/IconButton.tsx` | Icon-only button with variant/size and required aria-label. |
| `src/ui/Input.tsx` | Text input using tokens, error state, fullWidth. |
| `src/ui/Panel.tsx` | Collapsible panel with title, help, side; uses tokens. |
| `src/ui/Tooltip.tsx` | Hover/focus tooltip with delay and side. |
| `src/ui/Toast.tsx` | Fixed-position toast with optional auto-close. |
| `src/ui/index.ts` | Barrel export for ui components. |
| `src/components/AppShell/AppShell.tsx` | Layout scaffolding with slots for topBar, tabs, left, main, right, statusBar. |

### New files (PR #2)

| File | Reason |
|------|--------|
| `src/components/EditorShell/EditorShell.tsx` | Editor layout: top bar, tool rail, canvas slot, inspector; respects panel toggles. |
| `src/components/EditorShell/ToolRail.tsx` | Left tool rail with all visual tools and shortcuts from VisualEditorContext. |
| `src/components/EditorShell/EditorShellTopBar.tsx` | Top bar: undo, redo, save, export, print, command-palette trigger, panel toggles. |
| `src/components/EditorShell/InspectorTabs.tsx` | Right inspector with tabs Properties / Layers / Validation. |
| `src/components/EditorShell/index.ts` | Barrel export for EditorShell. |

### Modified files

| File | Reason |
|------|--------|
| `src/index.css` | Import `./ui/tokens.css` for design tokens. |
| `src/components/AppShell/index.ts` | Export AppShell and ToolStackPanel. |
| `src/App.tsx` | When `isPatternEditorDocument`, render EditorShell (tool rail + main + inspector) instead of Panel+main+Panel; remove ToolStackPanel from left when in editor. |
| `src/ui/Panel.tsx` | CollapseIcon: remove unused `side` param. |
| `src/components/EditorShell/InspectorTabs.tsx` | Remove unused ReactNode import (build fix). |

---

## Summary table

| PR  | Title                                      | Main deliverable                    |
|-----|--------------------------------------------|-------------------------------------|
| 1   | Design tokens + base UI + AppShell scaffold| Tokens, Button/Input/Panel/Toast, AppShell |
| 2   | EditorShell layout                         | New editor layout wired to VisualView |
| 3   | Command palette                            | Ctrl/Cmd+K, fuzzy actions           |
| 4   | Inspector tabs                             | Properties / Layers / History or Validation |
| 5   | Single tool rail                           | Remove duplicate toolstrip from VisualView |
| 6   | Status bar snap + zoom                     | Clickable snap, zoom presets        |
| 7   | Dashboard Recent/Templates + single Export/Print | Repository + shell actions   |
| 8   | Cleanup + tests + responsive               | Deprecations, Vitest tests, 1024px  |
