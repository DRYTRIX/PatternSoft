import type { PatternPiece, PathPoint } from '../../types/visual'
import { createPieceId, createPointId } from '../../types/visual'

/**
 * Cubic Bezier control distance for approximating a circular arc of angle θ (radians):
 * d = r * (4/3) * tan(θ/4)
 */
function arcControlDistance(r: number, angleRad: number): number {
  return r * (4 / 3) * Math.tan(angleRad / 4)
}

export interface FlounceOptions {
  /** Inner radius (mm), e.g. neckline or waist. */
  innerRadius: number
  /** Outer radius (mm). Can be derived from innerRadius + width. */
  outerRadius: number
  /** Sweep angle in degrees (e.g. 360 for full circle, 180 for half). */
  sweepAngleDeg: number
  /** Optional flare: scale outer arc radius along sweep (1 = no flare). */
  flareFactor?: number
  /** Seam allowance (mm). */
  seamAllowanceMm?: number
  /** Piece name. */
  name?: string
}

/**
 * Generates a flounce (curved strip) as a single pattern piece.
 * Shape: inner arc → outer arc, closed. Arcs are approximated with cubic Beziers.
 */
export function generateFlounce(opts: FlounceOptions): PatternPiece {
  const innerRadius = Math.max(0, opts.innerRadius)
  const outerRadius = Math.max(innerRadius + 1, opts.outerRadius)
  const sweepDeg = Math.max(1, Math.min(360, opts.sweepAngleDeg))
  const sweepRad = (sweepDeg * Math.PI) / 180
  const flare = opts.flareFactor ?? 1

  const cos0 = 1
  const sin0 = 0
  const cosS = Math.cos(sweepRad)
  const sinS = Math.sin(sweepRad)

  const innerStart = { x: innerRadius * cos0, y: innerRadius * sin0 }
  const innerEnd = { x: innerRadius * cosS, y: innerRadius * sinS }
  const outerEnd = { x: outerRadius * cosS * flare, y: outerRadius * sinS * flare }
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

  return {
    id: createPieceId(),
    name: opts.name ?? 'Flounce',
    points: [innerStartPt, innerEndPt, outerEndPt, outerStartPt],
    closed: true,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    grainLine: null,
    grainLineLocked: false,
    notches: [],
  }
}
