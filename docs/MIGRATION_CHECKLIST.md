# Frontend redesign — migration checklist

Use this checklist for incremental rollout and verification after the new editor shell and design system are in place.

## Phase 1 — Foundation (done)

- [x] Design tokens in `src/ui/tokens.css` and `src/index.css`
- [x] Base UI components: Button, IconButton, Input, Panel, Tooltip, Toast (`src/ui/`)
- [x] AppShell scaffolding (`src/components/AppShell/AppShell.tsx`)
- [x] EditorShell: ToolRail, EditorShellTopBar, InspectorTabs, StatusBar integration
- [x] App uses EditorShell when `activeDocument` is visual / formula / layout

## Phase 2 — Editor experience (done)

- [x] Command palette (Ctrl/Cmd+K), fuzzy search, global + editor commands
- [x] Inspector tabs: Properties, Layers, Validation
- [x] Layers panel: piece list from VisualActionsContext, focus on click
- [x] Single tool rail in EditorShell; VisualView compact toolbar when `inEditorShell`
- [x] Status bar: clickable Snap toggle (`patternsoft-toggle-snap`)

## Phase 3 — Dashboard and flows (done)

- [x] Recent documents: `useRecentDocuments`, persist in localStorage, show in Repository view
- [x] Templates section in Repository view; “New from template…” opens template picker in one click
- [x] Export / Print from EditorShell top bar and command palette (single path)

## Phase 4 — Polish and tests (done)

- [x] Responsive: editor-shell min-width and padding (see `src/index.css`)
- [x] Component tests: Button, EditorShell exports; useRecentDocuments shape
- [x] PR plan and spec in `docs/PR_PLAN.md`, `docs/NEW_FRONTEND_UX_SPEC.md`

## Optional next steps

- [ ] Add `@testing-library/react` and jsdom for real component render tests
- [ ] Command palette: add tool shortcuts (e.g. “Select (V)”, “Add point (A)”) when in visual editor
- [ ] Inspector History tab: show undo stack or last N actions
- [ ] Zoom presets in status bar or top bar (100%, Fit) via event/callback to PatternCanvas
- [ ] Deprecate or remove duplicate menu items in QuickAccessBar where they’re redundant with palette/shell
- [ ] E2E test: open project → edit piece → seam allowance → export A4

## Rollback

- To revert the new shell: in `App.tsx`, stop wrapping editor content in `EditorShellProvider`/`EditorShell` and restore the previous layout (Panel Tools left, main, Panel Inspector right) for pattern documents.
- To revert command palette: remove `CommandPaletteProvider` from `main.tsx`, remove `CommandPalette` and `CommandPaletteCommands` from `App.tsx`, remove ⌘K button from QuickAccessBar and EditorShellTopBar.
- Design tokens and `src/ui/` components can stay; they are additive and used gradually.

## File map (quick reference)

| Area | New / key files |
|------|------------------|
| Tokens | `src/ui/tokens.css`, `src/index.css` |
| UI primitives | `src/ui/Button.tsx`, `IconButton`, `Input`, `Panel`, `Tooltip`, `Toast` |
| Editor shell | `src/components/EditorShell/*` |
| Command palette | `src/context/CommandPaletteContext.tsx`, `src/components/CommandPalette/*` |
| Dashboard | `src/hooks/useRecentDocuments.ts`, RepositoryView Recent + Templates |
| Contexts | `EditorShellContext`, `CommandPaletteContext` |
