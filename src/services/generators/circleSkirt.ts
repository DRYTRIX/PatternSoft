import type { PatternPiece } from '../../types/visual'
import { createPieceId } from '../../types/visual'
import { annularSector } from './arcs'

/** Fullness: quarter = 0.25, half = 0.5, three-quarter = 0.75, full = 1 */
export type CircleSkirtFullness = 'quarter' | 'half' | 'three-quarter' | 'full'

const FULLNESS_MAP: Record<CircleSkirtFullness, number> = {
  quarter: 0.25,
  half: 0.5,
  'three-quarter': 0.75,
  full: 1,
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

/** Waist radius so the waist arc of the whole skirt equals the waist measurement. */
export function circleSkirtWaistRadius(waistMm: number, fullness: CircleSkirtFullness): number {
  return waistMm / (2 * Math.PI * FULLNESS_MAP[fullness])
}

/**
 * Circle skirt panel. Inner radius = waist / (2π × fullness), outer = inner + length.
 * Up to a half circle the skirt is one panel (cut 1, seam at the back); fuller skirts don't fit
 * on fabric in one piece, so they're two equal panels joined at the side seams (cut 2).
 */
export function generateCircleSkirt(opts: CircleSkirtOptions): PatternPiece {
  const waist = Math.max(10, opts.waistMm)
  const length = Math.max(10, opts.lengthMm)
  const fullness = FULLNESS_MAP[opts.fullness]
  const innerRadius = circleSkirtWaistRadius(waist, opts.fullness)
  const panels = fullness > 0.5 ? 2 : 1
  const sweepRad = (2 * Math.PI * fullness) / panels
  return {
    id: createPieceId(),
    name: opts.name ?? `Circle skirt (${opts.fullness})`,
    points: annularSector(innerRadius, innerRadius + length, sweepRad),
    closed: true,
    cutCount: panels,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    grainLine: null,
    grainLineLocked: false,
    notches: [],
  }
}
