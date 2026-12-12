import type { PatternPiece } from '../../types/visual'
import { createPieceId } from '../../types/visual'
import { pointsForRectangle } from '../shapeTools'

export interface BiasStripGeneratorOptions {
  /** Length of the strip (mm). */
  lengthMm: number
  /** Width of the strip (mm). */
  widthMm: number
  /** Seam allowance (mm). */
  seamAllowanceMm?: number
  /** Piece name. */
  name?: string
}

/**
 * Generates a single rectangular bias strip piece (lengthMm × widthMm), cut at 45° to the grain.
 */
export function generateBiasStrip(opts: BiasStripGeneratorOptions): PatternPiece {
  const length = Math.max(1, opts.lengthMm)
  const width = Math.max(1, opts.widthMm)
  const points = pointsForRectangle(0, 0, length, width)
  // On the bias: the grainline crosses the strip at 45°, so the cutting layout turns it that way.
  const d = Math.min(width * 0.4, 25)
  const c = { x: length / 2, y: width / 2 }
  return {
    id: createPieceId(),
    name: opts.name ?? 'Bias strip',
    points,
    closed: true,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    notches: [],
    grainLine: { from: { x: c.x - d, y: c.y + d }, to: { x: c.x + d, y: c.y - d } },
  }
}
