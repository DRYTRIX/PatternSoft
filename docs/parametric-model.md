# PatternSoft parametric model (v2)

Status: **Phase 1 (engine + migration scaffolding) and Phase 2 (wired into the Visual editor's
read/write paths, behind an explicit opt-in) landed.** The Visual editor's own UI and editing
behavior are unchanged — see "Phase 2: wired into the app" below for exactly what did change. This
document describes the data model and resolution engine as built; it supersedes the "Parametric &
design options" section of `docs/similar-tools-analysis.md` and will itself be superseded by an
updated version as later phases land.

## Why

Today (v1 saved-file era) there are three disconnected systems for driving pattern geometry:

- **`PatternPiece.points`** (`src/types/visual.ts`) — literal numeric coordinates, no formulas.
- **`src/services/formulaGraph.ts`** — a separate, flat `xExpr`/`yExpr` point graph (no
  curves/seam/notches/darts) backing the standalone Formula view.
- **`GradingTable`** — per-size point deltas plus an optional rule layer (`dxExpr`/`dyExpr` over
  `{step, absStep, sign}`), always an _additive delta_ on top of a literal base point.

The unified model (`src/types/pieceGraph.ts`) replaces all three with one graph: a piece is a named
list of `Parameter`s plus an ordered list of `FeatureNode`s (the future feature timeline). Resolving
a `PieceGraph` for a given size (`src/services/parametricEngine.ts`'s `resolvePieceGraph`) produces
a plain `PatternPiece` — the exact shape rendering (`visualEngine.ts`), export
(SVG/PDF/DXF/HPGL/OBJ/EPS/PS/tech-pack), and print already consume, so **nothing downstream of
resolution needs to change**.

A prior, more ambitious FreeSewing-based parametric integration was removed (commit `9005187`)
because its output didn't round-trip cleanly back into editable `PatternPiece` geometry. Lesson
applied here: the new engine resolves down to the exact same `PatternPiece` shape, verified by
golden-fixture tests (see Testing below) rather than assumed.

## The model

See `src/types/pieceGraph.ts` for the full, commented type definitions. Summary:

- **`Parameter`** — a named, formula-capable scalar (`name`, `expr`) usable by name in any node's
  expressions. Optionally carries a `gradeRuleId`: the parameter's _value itself_ varies by size
  step, and every expression referencing it recomputes automatically — this is what makes **grading
  a form of parameter variation** rather than a separate bolt-on system.
- **`FeatureNode`** — one entry in the ordered `nodes` array (the timeline). Kinds: `point`,
  `override`, `curveHandles`, `arc`, `segmentPath` (the boundary — one per piece, determines point
  order/closedness), `seamAllowance`, `grainline`, `notch`, `dart`, `internalPath`, `generator`
  (not yet resolvable — see Known gaps), `suppressed` (rollback support: marks another node as
  skipped without removing it from history).
- **`override`** is the parametric home for "drag a point on canvas": a base-size manual adjustment
  layered on top of a formula/generator-driven point, always visible/editable/deletable in the
  timeline — never a silent mutation of the point's own formula. This satisfies
  `docs/design/ux-strategy.md`'s "Select → Preview → Commit, no silent overwrites."
- **Per-size grading** (`PieceGraph.bindings`/`deltas`/`rules`) is independent of `override` nodes:
  it's the same rule-bound + manual-delta mechanics as today's `GradingTable`, just re-keyed onto
  graph node ids instead of raw point ids, and applied to _any_ resolved point regardless of
  whether it came from a literal, a formula, or an override.

### Resolution order (`resolvePieceGraph`)

Order matters and mirrors today's two-stage model on purpose, so migrated literal points resolve to
byte-identical output to today's `visualEngine.applyGradingToPiece`:

1. **Parameters** resolve into a `vars` map, with per-size grade-rule deltas applied to each
   parameter's own value.
2. **`point` nodes** resolve via `formulaGraph.ts`'s dependency-ordered fixed-point algorithm
   (reused directly, not reimplemented) into base-size coordinates.
3. **`override` nodes** apply on top, always active regardless of size.
4. **Per-size grading** (bound rules + manual deltas, keyed by node id) applies on top of that —
   the same math as `gradingRules.ts`, just keyed onto graph node ids instead of raw point ids.
5. Remaining node kinds (curves, arcs, seam allowance, grainline, notches, darts, internal paths,
   the boundary's segment path) assemble the final `PatternPiece` from the fully resolved
   coordinates.

### Migration from v1

`src/services/parametricMigration.ts`'s `migratePieceToGraph(piece, grading)` lifts a literal
`PatternPiece` + `GradingTable` into a `PieceGraph` with no loss of information: every literal
number becomes a node with its expression set to that number as a string literal (`expr.ts` already
parses bare numeric literals — no grammar change needed). Ids are preserved wherever they already
exist (point ids, notch ids, dart ids) so `GradingTable.deltas`/`bindings` — keyed by point id —
keep working unmodified; they're copied verbatim onto the resulting graph.

**Deliberate normalization, not a fidelity loss:** migration always emits the typed `seamAllowance`
node, dropping the deprecated `seamAllowanceMm`/`segmentSeamAllowances` encoding. This is safe
because `visualEngine.getEffectiveSeamAllowance` — the one function every real consumer (rendering,
export, validation) goes through — already treats both encodings as equivalent.

### Phase 2: wired into the app

Landed, scoped to the Visual editor only (Formula/Layout/Generator/Repository/etc. untouched —
they don't yet read or write the `parametric` field at all):

- **`src/services/parametricUpgrade.ts`** — `isParametricUpgraded(visual)` (checks
  `visual.version === 2`), `hasBeenAskedToUpgrade`/`markAskedToUpgrade` (a small localStorage-backed
  per-pattern-id "don't ask again" set), and `buildParametricMirror(pieces, grading)` (derives the
  `{ version: 2, parametric }` fragment to spread into a save payload — never throws; falls back to
  `{ version: 1 }` and logs a warning if migration fails for some piece, so a bug in the mirror can
  never block a real save).
- **`src/hooks/useParametricUpgrade.ts`** — drives the one-time prompt: offers it once per pattern
  id (skipped entirely if already upgraded or already asked), and on confirm takes a Version History
  backup (label `"Before parametric upgrade"`) of the pre-upgrade project **before** flipping
  `upgraded`, via the same `snapshotHistory.ts` mechanism regular "Save" and "Manual snapshot"
  actions already use — not a new backup path.
- **`src/views/VisualView.tsx`** — calls the hook, renders the prompt as a `ConfirmDialog` (no new
  dialog chrome), and once `upgraded` is true, every save (explicit Save, the "Save" version-history
  snapshot taken alongside it, and "Manual snapshot") additionally spreads
  `buildParametricMirror(pieces, grading)` into its payload. `pieces`/`grading` remain the sole
  source of truth for editing and for what's rendered — the `parametric` field is a derived,
  write-time-only mirror, proving the migration round-trips against real saved files in production
  ahead of the Phase 3 UI cut-over. Nothing reads `parametric` back yet.
- **Explicitly out of scope for Phase 2** (unchanged from before): Formula view, Layout mode,
  Generator, autosave still just calls the same save handler above so it's covered for free, but
  version-history **restore** does not touch `parametric` at all — restoring an old snapshot only
  restores `pieces`/`grading`/`layers`/`annotations`/`seams`, exactly as before.

## Known gaps (later phases)

- ~~`generator` nodes are not resolvable yet~~ — done (Phase 5): `resolvePieceGraph` runs the
  shape from `generators/catalog.ts` (`SHAPES`). Numeric `params` are formulas over the graph's
  parameters (so a graded parameter regenerates the shape per size), `options` pass through as-is
  (e.g. circle-skirt `fullness`), and output points take `outputPointIds[i]` (or
  `<node id>-p<i>`), so overrides, grading, notches and darts attach to them. Without a
  `segmentPath` the generated outline is the boundary; the generator's seam allowance, grainline,
  notches, internal lines and cut count fill in whatever the graph doesn't set itself.
- **No rollback/insertion UI yet.** `PieceGraph.rollbackIndex` and the `suppressed` node kind exist
  and are resolver-tested, but there's no Timeline panel to drive them yet (Phase 6).
- **Nothing reads `parametric` back yet.** It's written (once upgraded) but not yet the source of
  truth for anything — editing, rendering, and export all still go through `pieces`/`grading`. That
  cut-over happens as later phases land.
- **A declined prompt can currently only be re-offered by clearing the "asked" localStorage
  entry** — there's no menu action yet to revisit the decision from within the app.

## Phased plan (unchanged from the approved overhaul plan)

1. **Design lock & scaffolding** ← this document + the engine/migration + tests (done).
2. Engine wired into read/write paths, old UI unchanged, behind an explicit upgrade confirmation
   (done — Visual editor only; see "Phase 2: wired into the app" above).
3. New shell (whole app), Fusion 360/Onshape-inspired — see `docs/design/ui-spec.md`.
4. `VisualView.tsx` decomposition into the new shell's slots.
5. Generators as timeline features (`generator` node dispatch).
6. Rollback / mid-timeline insertion UI.
7. Grading-as-parameter-variation UI (Grade-mode table over Parameters, not just points).
8. Formula view retirement — migrate `type: 'formula'` records into graph-backed `visual` records.
9. Export/tech-pack audit — verify every export/print call site resolves the graph correctly.

## Testing

- `src/services/__tests__/parametricEngine.test.ts` — resolver unit tests: literal passthrough,
  formula chains (including cycle detection), override composition, rollback/suppression, per-size
  grading (point-level, Parameter-level, seam-allowance-level), and every other node kind.
- `src/services/__tests__/parametricMigration.test.ts` — golden-fixture correctness bar: for a set
  of representative real-shape pieces (multi-segment boundary, curve handles, an arc segment, darts,
  notches, internal paths, typed and deprecated seam allowance, grade rules including a
  `stepThreshold`/`dxExprAbove` plus-size case), `resolvePieceGraph(migratePieceToGraph(piece,
grading), size, sizeContext)` must deep-equal today's live
  `visualEngine.applyGradingToPiece(piece, grading, size)` for every size.
- `src/services/__tests__/parametricUpgrade.test.tsx` — `isParametricUpgraded`/asked-tracking
  round-trips, `buildParametricMirror` success and migration-failure-fallback paths.
- `src/hooks/__tests__/useParametricUpgrade.test.tsx` — the full prompt lifecycle: offered once,
  decline persists (no re-ask on remount), confirm backs up to real Version History storage
  (jsdom-backed, not mocked) and flips `upgraded`, upgrade still succeeds if the backup write fails,
  and `upgraded` re-derives when the `visual` prop itself changes.
