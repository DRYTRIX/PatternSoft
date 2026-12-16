/**
 * Unified parametric piece model: a piece is a named list of Parameters plus an
 * ordered list of FeatureNodes (the "timeline"). Resolving a PieceGraph for a given
 * size produces a plain PatternPiece (see `visual.ts`) — the exact shape rendering,
 * export, and print already consume, so nothing downstream of resolution needs to
 * change. See `services/parametricEngine.ts` for the resolver and
 * `docs/PARAMETRIC_MODEL.md` for the full design rationale.
 *
 * Named `pieceGraph.ts` rather than reusing `types/parametric.ts` to avoid colliding
 * with that file's unrelated (older, FreeSewing-era) MeasurementTable types.
 */
import type { GradeRule } from './visual'
import type { GeneratorKind } from '../services/generators/catalog'

export type NodeId = string

/** A named, formula-capable scalar usable by name in any node's expressions. */
export interface Parameter {
  id: NodeId
  name: string
  /** Literal number or formula string, evaluated via expr.ts. */
  expr: string
  /** Optional: this parameter's value itself varies by size step (this is what makes "grading" a form of parameter variation). Reuses `dxExpr` from the referenced GradeRule as the scalar mm delta; `dyExpr` is unused for a scalar parameter. */
  gradeRuleId?: string
}

export interface ExprPoint2 {
  x: string
  y: string
}

export type FeatureNode =
  | { id: NodeId; kind: 'point'; name?: string; xExpr: string; yExpr: string }
  /** A base-size manual adjustment layered on top of a formula/generator-driven point — the parametric
   *  home for "drag a point on canvas." Always visible/editable/deletable, never a silent mutation of
   *  the point's own formula. Independent of per-size grading (see PieceGraph.deltas/bindings/rules below). */
  | {
      id: NodeId
      kind: 'override'
      targetPointId: NodeId
      dxExpr: string
      dyExpr: string
      enabled: boolean
    }
  | {
      id: NodeId
      kind: 'curveHandles'
      pointId: NodeId
      inExpr?: ExprPoint2
      outExpr?: ExprPoint2
    }
  | {
      id: NodeId
      kind: 'arc'
      pointId: NodeId
      radiusExpr: string
      sweep: 'cw' | 'ccw'
    }
  /** Determines the resolved piece's boundary point order and closedness. One per piece. */
  | { id: NodeId; kind: 'segmentPath'; pointIds: NodeId[]; closed: boolean }
  | {
      id: NodeId
      kind: 'seamAllowance'
      defaultExpr: string
      perSegmentExpr?: Record<number, string>
      cornerMode?: 'miter' | 'round' | 'bevel'
    }
  /** Grain lines are free-floating (not attached to boundary points), so endpoints are expressions, not point refs. */
  | {
      id: NodeId
      kind: 'grainline'
      fromExpr: ExprPoint2
      toExpr: ExprPoint2
      locked?: boolean
    }
  | {
      id: NodeId
      kind: 'notch'
      pointId: NodeId
      tExpr: string
      side: 'left' | 'right'
      type?: 'v' | 'u' | 'diamond'
      depthExpr?: string
    }
  | {
      id: NodeId
      kind: 'dart'
      pointId: NodeId
      tExpr: string
      widthExpr: string
      lengthExpr: string
      side: 'left' | 'right'
    }
  | { id: NodeId; kind: 'internalPath'; pointIds: NodeId[] }
  | {
      id: NodeId
      kind: 'generator'
      generatorKind: GeneratorKind
      /** Numeric-formula params, evaluated against the graph's vars before dispatch. */
      params: Record<string, string>
      /** Non-numeric literal options (enums, names) passed through as-is. */
      options?: Record<string, string>
      /** Stable ids assigned to the generator's output points, in output order, so
       *  attached notch/dart/override nodes survive parameter edits across recomputation. */
      outputPointIds: NodeId[]
    }
  /** Rollback/insertion support: marks another node (by id) as skipped without removing it from history. */
  | { id: NodeId; kind: 'suppressed'; wraps: NodeId }

/** Any shape from "Make a shape" (`services/generators/catalog.ts`). */
export type { GeneratorKind } from '../services/generators/catalog'

/** Non-parametric passthrough metadata carried straight onto the resolved PatternPiece. */
export interface PieceGraphMetadata {
  labelSize?: string
  cutCount?: number
  group?: string
  layerId?: string
  grainLineLocked?: boolean
  appearance?: {
    material?: string
    color?: string
    texture?: 'none' | 'solid' | 'diagonal' | 'dots'
  }
}

export interface PieceGraph {
  id: NodeId
  name: string
  parameters: Parameter[]
  /** Ordered = the timeline. Resolved up to `rollbackIndex` (default: all of them). */
  nodes: FeatureNode[]
  /** If set, resolve only nodes[0..rollbackIndex) — the Fusion-style "rollback bar" position. */
  rollbackIndex?: number
  /** Per-size grading, independent of `override` nodes: node id (typically a point node's id) -> bound grade rule ids. */
  bindings?: Record<NodeId, string[]>
  /** Per-size manual grading deltas: sizeName -> node id -> {dx, dy}. */
  deltas?: Record<string, Record<NodeId, { dx: number; dy: number }>>
  /** Grade rule library for this piece (dxExpr/dyExpr over {step, absStep, sign}) — same shape as today's GradingTable.rules. */
  rules?: GradeRule[]
  metadata?: PieceGraphMetadata
}

export function createNodeId(prefix = 'node'): NodeId {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}
