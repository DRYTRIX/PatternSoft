import type { PatternPiece } from '../../types/visual'
import { createPieceId } from '../../types/visual'
import { pointsForRectangle } from '../shapeTools'

export interface WaistbandGeneratorOptions {
  /** Length (e.g. waist + ease) in mm. */
  lengthMm: number
  /** Width (height of band) in mm. */
  widthMm: number
  seamAllowanceMm?: number
  name?: string
}

export function generateWaistband(opts: WaistbandGeneratorOptions): PatternPiece {
  const length = Math.max(1, opts.lengthMm)
  const width = Math.max(1, opts.widthMm)
  const points = pointsForRectangle(0, 0, length, width)
  return {
    id: createPieceId(),
    name: opts.name ?? 'Waistband',
    points,
    closed: true,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    notches: [],
  }
}
