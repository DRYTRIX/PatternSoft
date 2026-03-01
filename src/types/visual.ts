export interface Point2 {
  x: number
  y: number
}

export interface CurveHandles {
  in: Point2  // handle toward previous point
  out: Point2 // handle toward next point
}

export interface PathPoint {
  id: string
  x: number
  y: number
  curve?: CurveHandles
}

export interface GrainLine {
  from: Point2
  to: Point2
}

export interface Notch {
  id: string
  pointId: string
  t: number // 0..1 along segment from point to next
  side: 'left' | 'right'
}

/** Dart: apex on segment at t, with width and length; side selects which normal direction. */
export interface Dart {
  id: string
  pointId: string
  t: number // 0..1 along segment from point to next (apex position)
  widthMm: number
  lengthMm: number
  side: 'left' | 'right'
}

export interface PatternPiece {
  id: string
  name: string
  points: PathPoint[]
  closed: boolean
  /**
   * Seam allowance offset (mm). When > 0, exports/print can include an offset outline.
   * Editing operations still apply to the base seam line.
   */
  seamAllowanceMm?: number
  /** Per-segment overrides (mm). Segment index -> allowance. Falls back to seamAllowanceMm when not set. */
  segmentSeamAllowances?: Record<number, number>
  grainLine?: GrainLine | null
  grainLineLocked?: boolean
  notches: Notch[]
  darts?: Dart[]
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
  version: 1
  pieces: PatternPiece[]
  grading: GradingTable
  layers?: Layer[]
  annotations?: Annotation[]
  seams?: Seam[]
  metadata: { name: string; description: string }
}

export function createPointId(): string {
  return `pt-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function createPieceId(): string {
  return `piece-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

/** Returns the path point with the given id, or undefined. */
export function getPointById(piece: PatternPiece, pointId: string): PathPoint | undefined {
  return piece.points.find((p) => p.id === pointId)
}
