/**
 * Lifts today's literal `PatternPiece` + `GradingTable` shape (see `types/visual.ts`) into the
 * unified `PieceGraph` model (see `types/pieceGraph.ts`), with no loss of information and no
 * change in resolved output. Every literal number becomes a `point`/`curveHandles`/`arc`/etc. node
 * with its expression set to that number as a string literal — `expr.ts` already parses bare
 * numeric literals, so this is a pure re-encoding, not a new capability.
 *
 * Correctness bar (enforced by `__tests__/parametricMigration.test.ts` golden fixtures):
 * `resolvePieceGraph(migratePieceToGraph(piece, grading), size, sizeContext)` must deep-equal
 * `applyGradingToPiece(piece, grading, size)` for every size in the project.
 *
 * Ids are preserved wherever they already exist (point ids, notch ids, dart ids) so that
 * `GradingTable.deltas`/`bindings` (keyed by point id) keep working unmodified — they're copied
 * verbatim onto the resulting `PieceGraph`'s `deltas`/`bindings`.
 */
import type { GradingTable, PatternPiece } from '../types/visual'
import type { FeatureNode, PieceGraph } from '../types/pieceGraph'
import { createNodeId } from '../types/pieceGraph'

export function migratePieceToGraph(
  piece: PatternPiece,
  grading: GradingTable
): PieceGraph {
  const nodes: FeatureNode[] = []

  for (const pt of piece.points) {
    nodes.push({
      id: pt.id,
      kind: 'point',
      xExpr: String(pt.x),
      yExpr: String(pt.y),
    })
    if (pt.curve) {
      nodes.push({
        id: createNodeId('curve'),
        kind: 'curveHandles',
        pointId: pt.id,
        inExpr: { x: String(pt.curve.in.x), y: String(pt.curve.in.y) },
        outExpr: { x: String(pt.curve.out.x), y: String(pt.curve.out.y) },
      })
    }
    if (pt.arc) {
      nodes.push({
        id: createNodeId('arc'),
        kind: 'arc',
        pointId: pt.id,
        radiusExpr: String(pt.arc.radius),
        sweep: pt.arc.sweep,
      })
    }
  }

  const boundaryNode: FeatureNode = {
    id: createNodeId('boundary'),
    kind: 'segmentPath',
    pointIds: piece.points.map((p) => p.id),
    closed: piece.closed,
  }
  nodes.push(boundaryNode)

  let seamAllowanceNodeId: string | undefined
  if (piece.seamAllowance) {
    seamAllowanceNodeId = createNodeId('seam')
    const perSegmentExpr: Record<number, string> | undefined = piece
      .seamAllowance.perSegment
      ? Object.fromEntries(
          Object.entries(piece.seamAllowance.perSegment).map(([k, v]) => [
            k,
            String(v),
          ])
        )
      : undefined
    nodes.push({
      id: seamAllowanceNodeId,
      kind: 'seamAllowance',
      defaultExpr: String(piece.seamAllowance.defaultMm),
      ...(perSegmentExpr ? { perSegmentExpr } : {}),
      ...(piece.seamAllowance.cornerMode
        ? { cornerMode: piece.seamAllowance.cornerMode }
        : {}),
    })
  } else if (typeof piece.seamAllowanceMm === 'number') {
    seamAllowanceNodeId = createNodeId('seam')
    const perSegmentExpr: Record<number, string> | undefined =
      piece.segmentSeamAllowances
        ? Object.fromEntries(
            Object.entries(piece.segmentSeamAllowances).map(([k, v]) => [
              k,
              String(v),
            ])
          )
        : undefined
    nodes.push({
      id: seamAllowanceNodeId,
      kind: 'seamAllowance',
      defaultExpr: String(piece.seamAllowanceMm),
      ...(perSegmentExpr ? { perSegmentExpr } : {}),
    })
  }

  if (piece.grainLine) {
    nodes.push({
      id: createNodeId('grain'),
      kind: 'grainline',
      fromExpr: {
        x: String(piece.grainLine.from.x),
        y: String(piece.grainLine.from.y),
      },
      toExpr: {
        x: String(piece.grainLine.to.x),
        y: String(piece.grainLine.to.y),
      },
      ...(piece.grainLineLocked !== undefined
        ? { locked: piece.grainLineLocked }
        : {}),
    })
  }

  for (const notch of piece.notches) {
    nodes.push({
      id: notch.id,
      kind: 'notch',
      pointId: notch.pointId,
      tExpr: String(notch.t),
      side: notch.side,
      ...(notch.type ? { type: notch.type } : {}),
      ...(notch.depthMm !== undefined
        ? { depthExpr: String(notch.depthMm) }
        : {}),
    })
  }

  for (const dart of piece.darts ?? []) {
    nodes.push({
      id: dart.id,
      kind: 'dart',
      pointId: dart.pointId,
      tExpr: String(dart.t),
      widthExpr: String(dart.widthMm),
      lengthExpr: String(dart.lengthMm),
      side: dart.side,
    })
  }

  for (const internalPath of piece.internalPaths ?? []) {
    // Internal-path points aren't part of the boundary's point set; give each a `point` node too.
    for (const pt of internalPath) {
      nodes.push({
        id: pt.id,
        kind: 'point',
        xExpr: String(pt.x),
        yExpr: String(pt.y),
      })
      if (pt.curve) {
        nodes.push({
          id: createNodeId('curve'),
          kind: 'curveHandles',
          pointId: pt.id,
          inExpr: { x: String(pt.curve.in.x), y: String(pt.curve.in.y) },
          outExpr: { x: String(pt.curve.out.x), y: String(pt.curve.out.y) },
        })
      }
    }
    nodes.push({
      id: createNodeId('internal'),
      kind: 'internalPath',
      pointIds: internalPath.map((p) => p.id),
    })
  }

  // Grading: copy per-point bindings/deltas verbatim (keys are preserved point ids), plus the
  // piece's bound seam-allowance rules re-keyed onto the new seam-allowance node's id.
  const bindings: Record<string, string[]> = {}
  for (const [pointId, ruleIds] of Object.entries(grading.bindings ?? {})) {
    if (piece.points.some((p) => p.id === pointId)) bindings[pointId] = ruleIds
  }
  if (seamAllowanceNodeId) {
    const saRuleIds = grading.seamAllowanceBindings?.[piece.id]
    if (saRuleIds?.length) bindings[seamAllowanceNodeId] = saRuleIds
  }

  const deltas: Record<string, Record<string, { dx: number; dy: number }>> = {}
  for (const [sizeName, perPoint] of Object.entries(grading.deltas ?? {})) {
    const filtered = Object.fromEntries(
      Object.entries(perPoint).filter(([pointId]) =>
        piece.points.some((p) => p.id === pointId)
      )
    )
    if (Object.keys(filtered).length) deltas[sizeName] = filtered
  }

  return {
    id: piece.id,
    name: piece.name,
    parameters: [],
    nodes,
    ...(Object.keys(bindings).length ? { bindings } : {}),
    ...(Object.keys(deltas).length ? { deltas } : {}),
    ...(grading.rules?.length ? { rules: grading.rules } : {}),
    metadata: {
      ...(piece.labelSize !== undefined ? { labelSize: piece.labelSize } : {}),
      ...(piece.cutCount !== undefined ? { cutCount: piece.cutCount } : {}),
      ...(piece.group !== undefined ? { group: piece.group } : {}),
      ...(piece.layerId !== undefined ? { layerId: piece.layerId } : {}),
      ...(piece.grainLineLocked !== undefined
        ? { grainLineLocked: piece.grainLineLocked }
        : {}),
      ...(piece.appearance !== undefined
        ? { appearance: piece.appearance }
        : {}),
    },
  }
}

export function migrateProjectPieces(
  pieces: PatternPiece[],
  grading: GradingTable
): PieceGraph[] {
  return pieces.map((piece) => migratePieceToGraph(piece, grading))
}
