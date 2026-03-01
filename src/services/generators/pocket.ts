import type { PatternPiece } from '../../types/visual'
import { createPieceId } from '../../types/visual'
import { pointsForRectangle } from '../shapeTools'

export interface PocketGeneratorOptions {
  /** Pocket bag width in mm. */
  widthMm: number
  /** Pocket bag height/depth in mm. */
  heightMm: number
  seamAllowanceMm?: number
  name?: string
}

export function generatePocket(opts: PocketGeneratorOptions): PatternPiece {
  const w = Math.max(1, opts.widthMm)
  const h = Math.max(1, opts.heightMm)
  const points = pointsForRectangle(0, 0, w, h)
  return {
    id: createPieceId(),
    name: opts.name ?? 'Pocket bag',
    points,
    closed: true,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    notches: [],
  }
}
