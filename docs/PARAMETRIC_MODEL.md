# PatternSoft parametric model (v2)

Status: **Phase 1 (engine + migration scaffolding) landed.** No UI or read/write path changes yet —
see `docs/UX_ROADMAP.md`'s replacement plan for phase sequencing. This document describes the data
model and resolution engine as built; it supersedes the "Parametric & design options" section of
`docs/similar-tools-analysis.md` and will itself be superseded by an updated version as later
phases land.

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
  `docs/UX_STRATEGY.md`'s "Select → Preview → Commit, no silent overwrites."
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

Wiring this migration into the app's actual read/write paths (repository load, autosave,
version-history restore) behind an explicit "Upgrade this project?" confirmation is **Phase 2**, not
yet done — see the phased plan below.

## Known gaps (later phases)

- **`generator` nodes are not resolvable yet.** `resolvePieceGraph` throws a clear
  `ParametricResolutionError` if a graph contains one. Full per-generator param dispatch (mapping
  each of `src/services/generators/*.ts`'s differently-shaped option interfaces — some with enum
  params like circle-skirt fullness — onto the generic `params`/`options` node fields) is Phase 5
  work.
- **No rollback/insertion UI yet.** `PieceGraph.rollbackIndex` and the `suppressed` node kind exist
  and are resolver-tested, but there's no Timeline panel to drive them yet (Phase 6).
- **Not wired into the app.** `parametricEngine.ts`/`parametricMigration.ts` are standalone,
  fully-tested services with no callers yet outside their own test suites.

## Phased plan (unchanged from the approved overhaul plan)

1. **Design lock & scaffolding** ← this document + the engine/migration + tests (done).
2. Engine wired into read/write paths, old UI unchanged, behind an explicit upgrade confirmation.
3. New shell (whole app), Fusion 360/Onshape-inspired — see `docs/UI_SPEC_V2.md`.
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
