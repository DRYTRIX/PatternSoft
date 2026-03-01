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
 * Generates a single rectangular bias strip piece (lengthMm × widthMm).
 */
export function generateBiasStrip(opts: BiasStripGeneratorOptions): PatternPiece {
  const length = Math.max(1, opts.lengthMm)
  const width = Math.max(1, opts.widthMm)
  const points = pointsForRectangle(0, 0, length, width)
  return {
    id: createPieceId(),
    name: opts.name ?? 'Bias strip',
    points,
    closed: true,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    notches: [],
  }
}
