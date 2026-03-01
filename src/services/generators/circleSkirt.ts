import type { PatternPiece, PathPoint } from '../../types/visual'
import { createPieceId, createPointId } from '../../types/visual'

/** Fullness: quarter = 0.25, half = 0.5, three-quarter = 0.75, full = 1 */
export type CircleSkirtFullness = 'quarter' | 'half' | 'three-quarter' | 'full'

const FULLNESS_MAP: Record<CircleSkirtFullness, number> = {
  quarter: 0.25,
  half: 0.5,
  'three-quarter': 0.75,
  full: 1,
}

/**
 * Cubic Bezier control distance for approximating a circular arc of angle θ (radians).
 */
function arcControlDistance(r: number, angleRad: number): number {
  return r * (4 / 3) * Math.tan(angleRad / 4)
}

export interface CircleSkirtOptions {
  /** Waist measurement (mm). */
  waistMm: number
  /** Skirt length from waist (mm). */
  lengthMm: number
  /** Fullness: quarter, half, three-quarter, or full circle. */
  fullness: CircleSkirtFullness
  /** Seam allowance (mm). */
  seamAllowanceMm?: number
  /** Piece name. */
  name?: string
}

/**
 * Circle skirt formula: inner radius = waist / (2 * π * fullness), outer = inner + length.
 * Generates one panel (e.g. one quarter for quarter-circle).
 */
export function generateCircleSkirt(opts: CircleSkirtOptions): PatternPiece {
  const waist = Math.max(10, opts.waistMm)
  const length = Math.max(10, opts.lengthMm)
  const fullness = FULLNESS_MAP[opts.fullness]
  const sweepRad = 2 * Math.PI * fullness

  const innerRadius = waist / (2 * Math.PI * fullness)
  const outerRadius = innerRadius + length

  const cos0 = 1
  const sin0 = 0
  const cosS = Math.cos(sweepRad)
  const sinS = Math.sin(sweepRad)

  const innerStart = { x: innerRadius * cos0, y: innerRadius * sin0 }
  const innerEnd = { x: innerRadius * cosS, y: innerRadius * sinS }
  const outerEnd = { x: outerRadius * cosS, y: outerRadius * sinS }
  const outerStart = { x: outerRadius * cos0, y: outerRadius * sin0 }

  const dInner = arcControlDistance(innerRadius, sweepRad)
  const dOuter = arcControlDistance(outerRadius, sweepRad)

  const tangentInnerStart = { x: -sin0, y: cos0 }
  const tangentInnerEnd = { x: -sinS, y: cosS }
  const tangentOuterEnd = { x: -sinS, y: cosS }
  const tangentOuterStart = { x: -sin0, y: cos0 }

  const ctrlInnerOut = {
    x: innerStart.x + tangentInnerStart.x * dInner,
    y: innerStart.y + tangentInnerStart.y * dInner,
  }
  const ctrlInnerIn = {
    x: innerEnd.x - tangentInnerEnd.x * dInner,
    y: innerEnd.y - tangentInnerEnd.y * dInner,
  }
  const ctrlOuterOut = {
    x: outerEnd.x + tangentOuterEnd.x * dOuter,
    y: outerEnd.y + tangentOuterEnd.y * dOuter,
  }
  const ctrlOuterIn = {
    x: outerStart.x - tangentOuterStart.x * dOuter,
    y: outerStart.y - tangentOuterStart.y * dOuter,
  }

  const innerStartPt: PathPoint = {
    id: createPointId(),
    x: innerStart.x,
    y: innerStart.y,
    curve: { out: ctrlInnerOut, in: { x: innerStart.x, y: innerStart.y } },
  }
  const innerEndPt: PathPoint = {
    id: createPointId(),
    x: innerEnd.x,
    y: innerEnd.y,
    curve: { out: { x: innerEnd.x, y: innerEnd.y }, in: ctrlInnerIn },
  }
  const outerEndPt: PathPoint = {
    id: createPointId(),
    x: outerEnd.x,
    y: outerEnd.y,
    curve: { out: ctrlOuterOut, in: { x: outerEnd.x, y: outerEnd.y } },
  }
  const outerStartPt: PathPoint = {
    id: createPointId(),
    x: outerStart.x,
    y: outerStart.y,
    curve: { out: { x: outerStart.x, y: outerStart.y }, in: ctrlOuterIn },
  }

  const name =
    opts.name ??
    `Circle skirt (${opts.fullness})`

  return {
    id: createPieceId(),
    name,
    points: [innerStartPt, innerEndPt, outerEndPt, outerStartPt],
    closed: true,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    grainLine: null,
    grainLineLocked: false,
    notches: [],
  }
}
