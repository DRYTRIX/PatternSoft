export interface Point2 {
  x: number
  y: number
}

export interface CurveHandles {
  in: Point2 // handle toward previous point
  out: Point2 // handle toward next point
}

/** Circular arc segment: from this point to next, radius and sweep direction. */
export interface PathPointArc {
  radius: number
  sweep: 'cw' | 'ccw'
}

export interface PathPoint {
  id: string
  x: number
  y: number
  curve?: CurveHandles
  /** When set, the segment from this point to the next is a circular arc (not line or curve). */
  arc?: PathPointArc
}

export interface GrainLine {
  from: Point2
  to: Point2
}

/** Notch shape for marking seam match points. */
export type NotchType = 'v' | 'u' | 'diamond'

export interface Notch {
  id: string
  pointId: string
  t: number // 0..1 along segment from point to next
  side: 'left' | 'right'
  /** Shape of the notch. Default 'v' (single line). */
  type?: NotchType
  /** Depth of V/U/diamond in mm (distance from edge). Default 5. */
  depthMm?: number
}

/** Dart: apex on segment at t, with width and length; side selects which normal direction. */
export interface Dart {
  id: string
  pointId: string
  t: number // 0..1 along segment from point to next (apex position)
  widthMm: number
  lengthMm: number
  side: 'left' | 'right'
  /** Turns the dart away from square to the edge, degrees (to aim it at a bust point). */
  tiltDeg?: number
  /** Which way the sewn dart is pressed: toward the start or the end of its edge (default start). */
  press?: 'start' | 'end'
}

/** Internal path (e.g. fold line) — array of path points, need not be closed. */
export type InternalPath = PathPoint[]

/** Text annotation anchored to a piece (position in mm). */
export interface PieceAnnotation {
  id: string
  x: number
  y: number
  text: string
}

/** Typed seam allowance: default + per-segment overrides and corner handling. */
export interface SeamAllowance {
  defaultMm: number
  perSegment?: Record<number, number>
  cornerMode?: 'miter' | 'round' | 'bevel'
}

export type NamedEdgeKind = 'armhole' | 'sleeve-cap' | 'seam'

export interface NamedEdge {
  kind: NamedEdgeKind
  fromPointId: string
  toPointId: string
  /** For kind 'seam': the seam's name ("Side seam"); edges with the same name are sewn together. */
  seam?: string
  /** For kind 'seam': which side of the seam this edge is on. Side a is sewn to side b. */
  side?: 'a' | 'b'
  /** Side b may be a little longer and eased in (a back shoulder), rather than matching exactly. */
  eased?: boolean
}

export interface PatternPiece {
  id: string
  name: string
  points: PathPoint[]
  closed: boolean
  /**
   * Seam allowance offset (mm). When > 0, exports/print can include an offset outline.
   * Editing operations still apply to the base seam line.
   * @deprecated Prefer typed seamAllowance; kept for backward compatibility.
   */
  seamAllowanceMm?: number
  /** Per-segment overrides (mm). Segment index -> allowance. Falls back to seamAllowanceMm when not set.
   * @deprecated Prefer seamAllowance.perSegment; kept for backward compatibility.
   */
  segmentSeamAllowances?: Record<number, number>
  /** Typed seam allowance (default + per-segment + corner mode). Takes precedence over seamAllowanceMm when set. */
  seamAllowance?: SeamAllowance
  grainLine?: GrainLine | null
  grainLineLocked?: boolean
  notches: Notch[]
  /** What each edge is ("Neckline", "Hem"…), keyed by the id of the point the edge starts at. */
  edgeLabels?: Record<string, string>
  darts?: Dart[]
  /** Internal paths (fold lines, etc.); each path is an array of PathPoints. */
  internalPaths?: InternalPath[]
  /** Text annotations on this piece (position in mm). */
  pieceAnnotations?: PieceAnnotation[]
  /** Optional size label for export (e.g. "M", "38"). */
  labelSize?: string
  /** Cut count for export (e.g. 2 = "Cut 2"). */
  cutCount?: number
  /** Also cut this many from interfacing (facings, collars, button bands). 0 / missing = none. */
  interfacingCount?: number
  /** A facing made with "Facing…": the piece and edges it copies, so it can follow when they change. */
  facingOf?: { pieceId: string; startPointId: string; count: number; widthMm: number }
  /** A band (waistband, binding) sized to the pattern's waist or neckline: its length follows that edge. */
  sizedTo?: 'waist' | 'neckline'
  /** Cut with one edge on the fabric fold (labels read "Cut 1 on fold"). */
  cutOnFold?: boolean
  /**
   * Named stretches of the outline (e.g. the armhole), from one point to another going forward
   * along the outline. Point ids survive adding points in between, so lengths stay checkable
   * after edits — used to check that seams sewn together still fit (sleeve cap vs armhole).
   */
  namedEdges?: NamedEdge[]
  /** Set when the piece was drafted from measurements: which block piece it is, so more sizes can be drafted. */
  draftRef?: { blockId: string; index: number }
  group?: string
  layerId?: string
  appearance?: {
    material?: string
    color?: string
    texture?: 'none' | 'solid' | 'diagonal' | 'dots'
  }
}

export interface Layer {
  id: string
  name: string
  visible: boolean
  locked: boolean
}

export interface AnnotationText {
  id: string
  kind: 'text'
  x: number
  y: number
  text: string
}

export interface AnnotationArrow {
  id: string
  kind: 'arrow'
  from: Point2
  to: Point2
  text?: string
}

export type Annotation = AnnotationText | AnnotationArrow

export interface SeamRef {
  pieceId: string
  /** Segment index along the piece outline (between points[i] and points[i+1]). */
  segmentIndex: number
}

export interface Seam {
  id: string
  a: SeamRef
  b: SeamRef
  /** If true, seam B is matched in reverse direction. */
  reversed?: boolean
  name?: string
}

export interface PointGradingDeltas {
  [pointId: string]: { dx: number; dy: number }
}

export interface GradeRule {
  id: string
  name: string
  /** Expression evaluated with vars { step, absStep, sign } returning dx in mm. */
  dxExpr: string
  /** Expression evaluated with vars { step, absStep, sign } returning dy in mm. */
  dyExpr: string
  /** When step > stepThreshold, use dxExprAbove/dyExprAbove (e.g. for plus-size larger increments). */
  stepThreshold?: number
  dxExprAbove?: string
  dyExprAbove?: string
}

export interface GradingTable {
  baseSize: string // e.g. 'M'
  sizes: string[] // e.g. ['S', 'M', 'L']
  deltas: {
    [sizeName: string]: PointGradingDeltas // for each non-base size
  }
  /** Optional rule-based grading; manual deltas remain available as overrides/additions. */
  rules?: GradeRule[]
  /** PointId -> list of ruleIds to apply (sum). */
  bindings?: Record<string, string[]>
  /**
   * PieceId -> list of ruleIds whose `dxExpr` (evaluated the same as for points)
   * adjusts that piece's seam allowance per size — e.g. a wider allowance for
   * plus sizes. `dyExpr` is unused here since seam allowance is a scalar mm
   * value, not an (x,y) offset. Most pieces won't need this; seam allowance
   * conventionally stays constant across sizes.
   */
  seamAllowanceBindings?: Record<string, string[]>
  /**
   * For patterns drafted from measurements: the block, its options and the body measurements
   * behind each size. "Add sizes" re-drafts the block per size and stores the differences as
   * `deltas`, so hand adjustments to the base size carry over to every size.
   */
  draftSource?: DraftSource
}

export interface DraftSource {
  blockId: string
  options: { seamMm: number; hemMm: number; skirtLengthMm?: number; extras?: Partial<Record<string, boolean>> }
  /** Body measurements (mm) per size name. */
  measurementsBySize: Record<string, Record<string, number>>
}

/** Canvas background image (picture or PDF rendered to image). Position and size in mm. */
export interface CanvasBackground {
  dataUrl: string
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
}

export interface VisualProject {
  /** 1 = literal pieces/grading only (today's default). 2 = also carries a `parametric` mirror — see docs/PARAMETRIC_MODEL.md. */
  version: 1 | 2
  pieces: PatternPiece[]
  grading: GradingTable
  layers?: Layer[]
  annotations?: Annotation[]
  seams?: Seam[]
  /** Derived parametric mirror of `pieces`/`grading` (see types/pieceGraph.ts). `pieces`/`grading` remain authoritative until Phase 3. */
  parametric?: import('./pieceGraph').PieceGraph[]
  metadata: { name: string; description: string }
}

export function createPointId(): string {
  return `pt-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function createPieceId(): string {
  return `piece-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

/** Returns the path point with the given id, or undefined. */
export function getPointById(
  piece: PatternPiece,
  pointId: string
): PathPoint | undefined {
  return piece.points.find((p) => p.id === pointId)
}
