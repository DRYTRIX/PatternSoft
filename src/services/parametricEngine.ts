/**
 * Resolves a PieceGraph (unified parametric model — see `types/pieceGraph.ts`) down to a
 * plain PatternPiece for a given size, so rendering (`visualEngine.ts`), export, and print
 * need no changes: they keep consuming the exact same PatternPiece shape they do today.
 *
 * Resolution order matters and mirrors today's two-stage model on purpose (formula/override
 * resolution, THEN size grading on top) so that migrated literal points — see
 * `parametricMigration.ts` — resolve to byte-identical output to today's
 * `visualEngine.applyGradingToPiece`:
 *   1. Parameters resolve into a `vars` map (with per-size grade-rule deltas applied).
 *   2. `point` nodes resolve via formulaGraph's dependency-ordered algorithm (reused, not
 *      reimplemented) into base-size coordinates.
 *   3. `override` nodes (manual drag adjustments) apply on top, always active regardless of size.
 *   4. Per-size grading (bound rules + manual deltas, keyed by node id) applies on top of that —
 *      the same math as `gradingRules.ts`, just keyed onto graph node ids instead of raw point ids.
 *   5. Remaining node kinds (curves, arcs, seam allowance, grainline, notches, darts, internal
 *      paths, the boundary's segment path) assemble the final PatternPiece from the fully
 *      resolved point coordinates.
 *
 * `generator` nodes run one of the shape generators (`generators/catalog.ts`) between steps 1
 * and 2: numeric params are formulas over the parameters, options pass through (e.g. circle-skirt
 * fullness), and the generated outline's points get the node's stable `outputPointIds`, so
 * overrides, grading, notches and darts can attach to them like to any point. A graph without a
 * `segmentPath` takes the generator's outline as its boundary, and the generator's own seam
 * allowance, grainline, notches, internal lines and cut count fill in whatever the graph doesn't set.
 */
import type {
  Dart,
  GrainLine,
  Notch,
  PatternPiece,
  PathPoint,
  InternalPath,
} from '../types/visual'
import type { FeatureNode, NodeId, PieceGraph } from '../types/pieceGraph'
import { evaluateExpression, ExprError } from './expr'
import { evaluatePointGraph, type FormulaPointInput } from './formulaGraph'
import { SHAPES, finish, num, type Values } from './generators/catalog'

export class ParametricResolutionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParametricResolutionError'
  }
}

function getSizeStep(
  baseSize: string,
  sizes: string[],
  sizeName: string
): number {
  const baseIdx = sizes.findIndex((s) => s === baseSize)
  const idx = sizes.findIndex((s) => s === sizeName)
  if (baseIdx < 0 || idx < 0) return 0
  return idx - baseIdx
}

function computeRuleDeltaMm(
  graph: PieceGraph,
  ruleId: string,
  step: number
): { dx: number; dy: number } {
  const rule = (graph.rules ?? []).find((r) => r.id === ruleId)
  if (!rule) return { dx: 0, dy: 0 }
  const vars = {
    step,
    absStep: Math.abs(step),
    sign: step === 0 ? 0 : step > 0 ? 1 : -1,
  }
  const useAbove =
    rule.stepThreshold != null &&
    step > rule.stepThreshold &&
    ((rule.dxExprAbove ?? '').trim() !== '' ||
      (rule.dyExprAbove ?? '').trim() !== '')
  const dxExpr = useAbove
    ? (rule.dxExprAbove ?? '').trim()
    : (rule.dxExpr ?? '').trim()
  const dyExpr = useAbove
    ? (rule.dyExprAbove ?? '').trim()
    : (rule.dyExpr ?? '').trim()
  const dx = dxExpr ? evaluateExpression(dxExpr, vars) : 0
  const dy = dyExpr ? evaluateExpression(dyExpr, vars) : 0
  return { dx: Number.isFinite(dx) ? dx : 0, dy: Number.isFinite(dy) ? dy : 0 }
}

function gradingDeltaForNode(
  graph: PieceGraph,
  nodeId: NodeId,
  sizeName: string,
  baseSize: string,
  step: number
): { dx: number; dy: number } {
  if (sizeName === baseSize || step === 0) return { dx: 0, dy: 0 }
  let dx = 0
  let dy = 0
  for (const ruleId of graph.bindings?.[nodeId] ?? []) {
    const d = computeRuleDeltaMm(graph, ruleId, step)
    dx += d.dx
    dy += d.dy
  }
  const manual = graph.deltas?.[sizeName]?.[nodeId]
  if (manual) {
    dx += manual.dx
    dy += manual.dy
  }
  return { dx, dy }
}

/** Sizing context needed to compute a grade step. Omit for base-size-only resolution. */
export interface SizeContext {
  baseSize: string
  sizes: string[]
}

interface PointExtras {
  curve?: PathPoint['curve']
  arc?: PathPoint['arc']
  /** Where a generator put the point: its curve handles move along with any later override or grading. */
  generatedAt?: { x: number; y: number }
}

/** The stable id of a generator's i-th output point. */
export function generatorPointId(node: Extract<FeatureNode, { kind: 'generator' }>, i: number): NodeId {
  return node.outputPointIds[i] ?? `${node.id}-p${i}`
}

/** Runs a generator node: the finished piece (grainline, cut count and seam allowance included). */
export function runGenerator(node: Extract<FeatureNode, { kind: 'generator' }>, vars: Record<string, number>, name: string): PatternPiece {
  const spec = SHAPES.find((sp) => sp.kind === node.generatorKind)
  if (!spec) throw new ParametricResolutionError(`Unknown generator "${node.generatorKind}".`)
  const values: Values = { ...spec.defaults }
  for (const [k, expr] of Object.entries(node.params)) {
    try {
      values[k] = evaluateExpression(expr, vars)
    } catch (e) {
      throw new ParametricResolutionError(`Generator "${spec.label}", "${k}": ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  for (const [k, v] of Object.entries(node.options ?? {})) values[k] = v
  let built: PatternPiece
  try {
    built = spec.build(values, name)
  } catch (e) {
    throw new ParametricResolutionError(`Generator "${spec.label}" failed: ${e instanceof Error ? e.message : String(e)}`)
  }
  const cut = spec.cut === 0 ? (built.cutCount ?? 1) : Math.max(1, Math.round(num(values, 'cut') || spec.cut))
  return finish(built, cut, num(values, 'seam'))
}

export function resolvePieceGraph(
  graph: PieceGraph,
  sizeName: string,
  sizeContext?: SizeContext
): PatternPiece {
  const baseSize = sizeContext?.baseSize ?? sizeName
  const sizes = sizeContext?.sizes ?? [sizeName]
  const step = getSizeStep(baseSize, sizes, sizeName)

  const activeNodes = graph.nodes.slice(
    0,
    graph.rollbackIndex ?? graph.nodes.length
  )
  const suppressedIds = new Set(
    activeNodes
      .filter(
        (n): n is Extract<FeatureNode, { kind: 'suppressed' }> =>
          n.kind === 'suppressed'
      )
      .map((n) => n.wraps)
  )
  const nodes = activeNodes.filter(
    (n) => n.kind !== 'suppressed' && !suppressedIds.has(n.id)
  )

  // 1. Parameters -> vars, with per-size grade-rule deltas applied to each param's own value.
  const vars: Record<string, number> = {}
  {
    const pending = new Set(graph.parameters.map((p) => p.id))
    const byId = new Map(graph.parameters.map((p) => [p.id, p]))
    let progressed = true
    while (progressed && pending.size > 0) {
      progressed = false
      for (const id of Array.from(pending)) {
        const p = byId.get(id)!
        const expr = (p.expr ?? '').trim()
        if (!expr) continue
        try {
          let v = evaluateExpression(expr, vars)
          if (p.gradeRuleId && sizeName !== baseSize && step !== 0) {
            v += computeRuleDeltaMm(graph, p.gradeRuleId, step).dx
          }
          vars[p.name] = v
          pending.delete(id)
          progressed = true
        } catch {
          // Leave unresolved for this pass; a later pass may succeed once a dependency lands.
        }
      }
    }
    for (const id of pending) {
      const p = byId.get(id)!
      throw new ParametricResolutionError(
        `Parameter "${p.name || id.slice(0, 6)}" did not resolve (missing or circular dependency).`
      )
    }
  }

  // 1b. `generator` nodes -> generated points (and defaults for the rest of the piece).
  const generated = new Map<NodeId, { x: number; y: number }>()
  const genExtras = new Map<NodeId, PointExtras>()
  let genPiece: PatternPiece | undefined
  let genPointIds: NodeId[] | undefined
  for (const n of nodes) {
    if (n.kind !== 'generator') continue
    const piece = runGenerator(n, vars, graph.name)
    const ids = piece.points.map((_, i) => generatorPointId(n, i))
    piece.points.forEach((pt, i) => {
      generated.set(ids[i], { x: pt.x, y: pt.y })
      genExtras.set(ids[i], {
        ...(pt.curve ? { curve: pt.curve } : {}),
        ...(pt.arc ? { arc: pt.arc } : {}),
        generatedAt: { x: pt.x, y: pt.y },
      })
    })
    // The first generator gives the piece its defaults; later ones only add points.
    if (!genPiece) {
      genPiece = piece
      genPointIds = ids
    }
  }

  // 2. `point` nodes -> base coordinates, via formulaGraph's reused algorithm.
  const pointNodes = nodes.filter(
    (n): n is Extract<FeatureNode, { kind: 'point' }> => n.kind === 'point'
  )
  const pointInputs: FormulaPointInput[] = pointNodes.map((n) => ({
    id: n.id,
    name: n.name ?? '',
    xExpr: n.xExpr,
    yExpr: n.yExpr,
  }))
  const pointResult = evaluatePointGraph(pointInputs, vars)
  if (pointResult.errors.length > 0) {
    throw new ParametricResolutionError(pointResult.errors.join('; '))
  }
  const coords = new Map<NodeId, { x: number; y: number }>(generated)
  for (const r of pointResult.points) coords.set(r.id, { x: r.x, y: r.y })
  // Points also become named vars (Name_x/Name_y) for override/curve/arc/etc. expressions.
  for (const n of pointNodes) {
    if (!n.name) continue
    const c = coords.get(n.id)
    if (!c) continue
    vars[`${n.name}_x`] = c.x
    vars[`${n.name}_y`] = c.y
  }

  // 3. `override` nodes — base-size manual adjustments, always active.
  for (const n of nodes) {
    if (n.kind !== 'override' || !n.enabled) continue
    const target = coords.get(n.targetPointId)
    if (!target) continue
    const dx = evaluateExpression(n.dxExpr, vars)
    const dy = evaluateExpression(n.dyExpr, vars)
    coords.set(n.targetPointId, { x: target.x + dx, y: target.y + dy })
  }

  // 4. Per-size grading, keyed by node id — same math as gradingRules.ts, generalized keys.
  for (const [id, c] of coords) {
    const d = gradingDeltaForNode(graph, id, sizeName, baseSize, step)
    if (d.dx || d.dy) coords.set(id, { x: c.x + d.dx, y: c.y + d.dy })
  }

  // 5. Remaining node kinds -> assemble the final PatternPiece.
  const extras = new Map<NodeId, PointExtras>(genExtras)
  const notches: Notch[] = []
  const darts: Dart[] = []
  const internalPaths: InternalPath[] = []
  let grainLine: GrainLine | null | undefined
  let grainLineLocked: boolean | undefined = graph.metadata?.grainLineLocked
  let seamAllowance: PatternPiece['seamAllowance']
  let segmentPathNode: Extract<FeatureNode, { kind: 'segmentPath' }> | undefined

  const buildPathPoint = (pointId: NodeId): PathPoint => {
    const c = coords.get(pointId)
    if (!c)
      throw new ParametricResolutionError(
        `Unknown point reference: "${pointId}"`
      )
    const ex = extras.get(pointId)
    let curve = ex?.curve
    if (curve && ex?.generatedAt) {
      // Generated handles are absolute: carry them along with the point's override/grading.
      const dx = c.x - ex.generatedAt.x
      const dy = c.y - ex.generatedAt.y
      if (dx || dy) {
        curve = {
          in: { x: curve.in.x + dx, y: curve.in.y + dy },
          out: { x: curve.out.x + dx, y: curve.out.y + dy },
        }
      }
    }
    return {
      id: pointId,
      x: c.x,
      y: c.y,
      ...(curve ? { curve } : {}),
      ...(ex?.arc ? { arc: ex.arc } : {}),
    }
  }

  for (const n of nodes) {
    switch (n.kind) {
      case 'point':
      case 'override':
      case 'generator':
      case 'suppressed':
        break // 'point'/'override'/'generator' handled above; 'suppressed' nodes are filtered out before this loop
      case 'curveHandles': {
        const evalSide = (side?: { x: string; y: string }) =>
          side
            ? {
                x: evaluateExpression(side.x, vars),
                y: evaluateExpression(side.y, vars),
              }
            : null
        const inPt = evalSide(n.inExpr)
        const outPt = evalSide(n.outExpr)
        if (inPt && outPt) {
          const prev = extras.get(n.pointId) ?? {}
          extras.set(n.pointId, { ...prev, curve: { in: inPt, out: outPt } })
        }
        break
      }
      case 'arc': {
        const prev = extras.get(n.pointId) ?? {}
        extras.set(n.pointId, {
          ...prev,
          arc: {
            radius: evaluateExpression(n.radiusExpr, vars),
            sweep: n.sweep,
          },
        })
        break
      }
      case 'segmentPath':
        segmentPathNode = n
        break
      case 'seamAllowance': {
        const defaultMm =
          evaluateExpression(n.defaultExpr, vars) +
          gradingDeltaForNode(graph, n.id, sizeName, baseSize, step).dx
        const perSegment: Record<number, number> = {}
        for (const [idx, expr] of Object.entries(n.perSegmentExpr ?? {})) {
          perSegment[Number(idx)] = evaluateExpression(expr, vars)
        }
        seamAllowance = {
          defaultMm,
          ...(Object.keys(perSegment).length ? { perSegment } : {}),
          ...(n.cornerMode ? { cornerMode: n.cornerMode } : {}),
        }
        break
      }
      case 'grainline': {
        grainLine = {
          from: {
            x: evaluateExpression(n.fromExpr.x, vars),
            y: evaluateExpression(n.fromExpr.y, vars),
          },
          to: {
            x: evaluateExpression(n.toExpr.x, vars),
            y: evaluateExpression(n.toExpr.y, vars),
          },
        }
        if (n.locked !== undefined) grainLineLocked = n.locked
        break
      }
      case 'notch': {
        notches.push({
          id: n.id,
          pointId: n.pointId,
          t: evaluateExpression(n.tExpr, vars),
          side: n.side,
          ...(n.type ? { type: n.type } : {}),
          ...(n.depthExpr
            ? { depthMm: evaluateExpression(n.depthExpr, vars) }
            : {}),
        })
        break
      }
      case 'dart': {
        darts.push({
          id: n.id,
          pointId: n.pointId,
          t: evaluateExpression(n.tExpr, vars),
          widthMm: evaluateExpression(n.widthExpr, vars),
          lengthMm: evaluateExpression(n.lengthExpr, vars),
          side: n.side,
        })
        break
      }
      case 'internalPath': {
        internalPaths.push(n.pointIds.map(buildPathPoint))
        break
      }
      default: {
        const exhaustive: never = n
        throw new ParametricResolutionError(
          `Unknown node kind: ${JSON.stringify(exhaustive)}`
        )
      }
    }
  }

  // The generator fills in whatever the graph doesn't set itself.
  if (genPiece && genPointIds) {
    const gp = genPiece
    const ids = genPointIds
    if (!segmentPathNode) segmentPathNode = { id: 'generated-outline', kind: 'segmentPath', pointIds: ids, closed: gp.closed }
    if (!seamAllowance && gp.seamAllowance) seamAllowance = gp.seamAllowance
    if (grainLine === undefined && gp.grainLine) grainLine = gp.grainLine
    const idOf = new Map(gp.points.map((pt, i) => [pt.id, ids[i]]))
    for (const nt of gp.notches ?? []) {
      const pointId = idOf.get(nt.pointId)
      if (pointId && !notches.some((x) => x.pointId === pointId && Math.abs(x.t - nt.t) < 1e-6)) notches.push({ ...nt, id: `${pointId}-n${notches.length}`, pointId })
    }
    if (!internalPaths.length && gp.internalPaths?.length) {
      // Generated internal lines are fixed shapes (placement lines); keep them as made.
      internalPaths.push(...gp.internalPaths)
    }
  }

  if (!segmentPathNode) {
    throw new ParametricResolutionError(
      `Piece "${graph.name}" has no segmentPath node defining its boundary.`
    )
  }

  const piece: PatternPiece = {
    id: graph.id,
    name: graph.name,
    points: segmentPathNode.pointIds.map(buildPathPoint),
    closed: segmentPathNode.closed,
    notches,
    ...(darts.length ? { darts } : {}),
    ...(internalPaths.length ? { internalPaths } : {}),
    ...(seamAllowance ? { seamAllowance } : {}),
    ...(grainLine !== undefined ? { grainLine } : {}),
    ...(grainLineLocked !== undefined ? { grainLineLocked } : {}),
    ...(graph.metadata?.labelSize !== undefined
      ? { labelSize: graph.metadata.labelSize }
      : {}),
    ...(graph.metadata?.cutCount !== undefined
      ? { cutCount: graph.metadata.cutCount }
      : genPiece?.cutCount !== undefined
        ? { cutCount: genPiece.cutCount }
        : {}),
    ...(graph.metadata?.group !== undefined
      ? { group: graph.metadata.group }
      : {}),
    ...(graph.metadata?.layerId !== undefined
      ? { layerId: graph.metadata.layerId }
      : {}),
    ...(graph.metadata?.appearance !== undefined
      ? { appearance: graph.metadata.appearance }
      : {}),
  }
  return piece
}

export { ExprError }
