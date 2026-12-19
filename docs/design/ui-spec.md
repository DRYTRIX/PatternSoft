# PatternSoft UI Spec v2 — Fusion 360 / Onshape-inspired overhaul

Status: **Design locked, not yet implemented.** Supersedes the earlier "Minimal Pro CAD" UI spec
and the first front-end UX spec; both are in the git history and no longer describe the direction
being built. See [`docs/parametric-model.md`](../parametric-model.md) for the data-model half of
this overhaul (they land together: the new shell is built to expose the unified parametric model's
Parameters/Timeline, which the old shell has no concept of).

## Why a full restart instead of extending the current shell

The current shell (`EditorShell`/`ToolRail`/`InspectorTabs`, the earlier spec's "Minimal Pro CAD"
direction) was built around today's three-disconnected-systems data model — an Inspector tab for
"Properties," a separate Formula view, a separate Grading table. Once formulas/grading/direct
manipulation are one system ([`docs/parametric-model.md`](../parametric-model.md)), that information architecture stops
fitting: there needs to be one place a Parameter or a timeline feature lives, not three. Extending
the old shell would mean bolting a Parameters panel and a Timeline onto chrome designed for a
different model, then untangling it later. This spec designs the shell for the model it will
actually run on, and applies it across the whole app (not just the editor) for one consistent feel.

## Retiring

`src/components/EditorShell/EditorShell.tsx`, `ToolRail.tsx`, `InspectorTabs.tsx`,
`src/components/AppShell/QuickAccessBar.tsx` (replaced, not just restyled). Tokens in
`src/index.css`/`src/ui/tokens.css` are replaced with a new design language on the same
CSS-custom-property mechanism — see [`design-system.md`](design-system.md) (to be written alongside first
implementation, once concrete values are chosen rather than speculated here).

## Keeping (already fit the target direction)

- **`CommandPaletteContext`/`CommandPalette`** (`src/context/CommandPaletteContext.tsx`,
  `src/components/CommandPalette/`) — Ctrl/Cmd+K search over registered commands is exactly the
  Fusion/Onshape command-search pattern. Expand into an always-visible search affordance in the new
  `CommandBar` (not modal-only), and expand the command registry as new surfaces land.
- **`InspectorSlotsContext`** — contextual panel slotting; reusable for the new Inspector.
- **`PatternCanvas.tsx` + `visualEngine.ts`/`pieceRendering.ts`** — the SVG rendering layer takes a
  resolved `PatternPiece` and needs no changes; only what feeds it (a `resolvePieceGraph` call
  instead of `applyGradingToPiece`) changes, in Phase 2.

## New shell structure (`src/shell/`)

- **`CommandBar.tsx`** — replaces `QuickAccessBar` everywhere (not just the editor): app menu,
  always-visible search input, mode tabs (Draft / Detail / Grade / Layout / Export), size selector,
  save/undo/redo.
- **`Ribbon/`** — per-mode dense grouped toolbar, reusing `src/components/Icons/ToolIcons.tsx`,
  regrouped from today's one long vertical rail into named tool groups (Select/Move | Draw | Detail
  | Measure/Annotate | Constrained), matching a Fusion/Onshape ribbon's density.
- **`Timeline/TimelinePanel.tsx`** — new. The feature timeline for the active piece: ordered
  `PieceGraph.nodes` list with icon + name per node, select-to-edit, suppress/delete/reorder, and
  (Phase 6) a draggable rollback bar. Visible whenever a piece is open.
- **`Inspector/InspectorPanel.tsx`** — replaces `InspectorTabs`, built on `InspectorSlotsContext`: a
  Parameters table (name / formula / grade-rule attach) plus contextual detail for the current
  canvas/timeline selection. Hosts existing extracted panels (`BlockLibraryControls`,
  `PieceTransformControls`, `MaterialPanel`, the grade table) largely unchanged — these are content,
  not chrome, and don't need a rewrite.
- **`Canvas/`** — wraps `PatternCanvas.tsx`; renders whatever `PatternPiece` the engine resolves for
  the active size and (once Phase 6 lands) rollback position.
- **`StatusBar.tsx`** — kept, extended with active-size and rollback-position indicators.

## Whole-app application

Every document type renders inside the same shell (differing only in Ribbon contents and whether
Timeline/Inspector are shown), rather than `App.tsx` branching between `EditorShell` and a separate
`Panel`-based layout:

| Screen                                                                   | Change                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repository (`RepositoryView.tsx`, 781 lines)                             | Rebuilt in the new visual language and `CommandBar`, not just restyled — this is the app's "home" and should feel like the same app as the editor.                                                                                   |
| Settings (`SettingsView.tsx`, 533 lines)                                 | Rebuilt in the new visual language.                                                                                                                                                                                                  |
| Measurement Manager (`MeasurementManagerView.tsx`, 371 lines)            | Rebuilt in the new visual language.                                                                                                                                                                                                  |
| Generator (`GeneratorView.tsx`, 480 lines)                               | Rebuilt, and its standalone one-shot flow is additionally subsumed by `parametric-model.md`'s `generator` timeline nodes (Phase 5) — becomes an "Insert" action from within a piece's Timeline rather than a separate document type. |
| Welcome (`WelcomeView.tsx`, 93 lines)                                    | Rebuilt (small surface).                                                                                                                                                                                                             |
| Visual / Layout / Grade (formerly separate; Formula retired per Phase 8) | The primary editor surface: `CommandBar` + `Ribbon` + `Canvas` + `Timeline` + `Inspector` + `StatusBar`.                                                                                                                             |

## Non-goals for this spec

- No new tool capabilities in the shell rewrite itself (Phase 3's bar is parity with the old shell,
  functionally) — new capability (rollback, generator-as-feature, grading-as-parameter-variation)
  lands in its own later phase per [`docs/parametric-model.md`](../parametric-model.md)'s phased plan.
- No concrete pixel-level design tokens yet (colors, spacing scale, exact typography) — those are
  chosen at Phase 3 implementation time and documented in [`design-system.md`](design-system.md) then, not
  speculated here ahead of building against real content.
