import type { PatternPiece, PathPoint } from '../../types/visual'
import { createPieceId, createPointId } from '../../types/visual'

export interface SleeveGeneratorOptions {
  /** Armhole (top) width in mm. */
  topWidthMm: number
  /** Cuff (bottom) width in mm. */
  bottomWidthMm: number
  /** Sleeve length in mm. */
  lengthMm: number
  seamAllowanceMm?: number
  name?: string
}

/** Simple trapezoid sleeve: top = armhole width, bottom = cuff width. */
export function generateSleeve(opts: SleeveGeneratorOptions): PatternPiece {
  const top = Math.max(1, opts.topWidthMm)
  const bottom = Math.max(1, opts.bottomWidthMm)
  const len = Math.max(1, opts.lengthMm)
  const leftTop = 0
  const rightTop = top
  const rightBottom = (top + bottom) / 2
  const leftBottom = (top - bottom) / 2
  const points: PathPoint[] = [
    { id: createPointId(), x: leftTop, y: 0 },
    { id: createPointId(), x: rightTop, y: 0 },
    { id: createPointId(), x: rightBottom, y: len },
    { id: createPointId(), x: leftBottom, y: len },
  ]
  return {
    id: createPieceId(),
    name: opts.name ?? 'Sleeve',
    points,
    closed: true,
    seamAllowanceMm: opts.seamAllowanceMm ?? 0,
    notches: [],
  }
}
