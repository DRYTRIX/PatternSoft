import type { PatternPiece } from '../../types/visual'
import { createPieceId } from '../../types/visual'
import { annularSector } from './arcs'

export interface FlounceOptions {
  /** Inner radius (mm): the edge sewn to the garment. */
  innerRadius: number
  /** Outer radius (mm): inner radius + depth. */
  outerRadius: number
  /** Sweep angle in degrees (360 = full ring with one seam, 180 = half ring). */
  sweepAngleDeg: number
  /** Optional flare: scale the outer radius (1 = no flare). */
  flareFactor?: number
  /** Seam allowance (mm). */
  seamAllowanceMm?: number
  /** Piece name. */
  name?: string
}

/** A flounce: a ring sector whose inner edge is sewn straight so the outer edge ripples. */
export function generateFlounce(opts: FlounceOptions): PatternPiece {
  const innerRadius = Math.max(1, opts.innerRadius)
  const outerRadius = Math.max(innerRadius + 1, opts.outerRadius * (opts.flareFactor ?? 1))
  const sweepDeg = Math.max(1, Math.min(360, opts.sweepAngleDeg))
  return {
    id: createPieceId(),
    name: opts.name ?? 'Flounce',
    points: annularSector(innerRadius, outerRadius, (sweepDeg * Math.PI) / 180),
    closed: true,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    grainLine: null,
    grainLineLocked: false,
    notches: [],
  }
}
