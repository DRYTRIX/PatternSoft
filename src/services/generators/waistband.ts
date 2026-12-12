import type { PatternPiece } from '../../types/visual'
import { pointsForRectangle } from '../shapeTools'
import { buildPiece, label } from '../blocks/draftKit'

export interface WaistbandGeneratorOptions {
  /** Length (e.g. waist + ease) in mm. */
  lengthMm: number
  /** Width (height of band) in mm, unfolded: twice the finished width. */
  widthMm: number
  seamAllowanceMm?: number
  name?: string
}

/**
 * A straight waistband, folded in half lengthwise: the fold is marked, the grain runs along it,
 * and it is interfaced (a waistband without interfacing rolls and stretches).
 */
export function generateWaistband(opts: WaistbandGeneratorOptions): PatternPiece {
  const length = Math.max(1, opts.lengthMm)
  const width = Math.max(1, opts.widthMm)
  const points = pointsForRectangle(0, 0, length, width)
  const piece = buildPiece({
    name: opts.name ?? 'Waistband',
    points,
    seamMm: opts.seamAllowanceMm ?? 0,
    edgeNames: ['Top edge', 'End', 'Waist edge', 'End'],
    grain: { from: { x: length * 0.35, y: width * 0.25 }, to: { x: length * 0.65, y: width * 0.25 } },
    internal: width >= 10 ? [[{ x: 0, y: width / 2 }, { x: length, y: width / 2 }]] : [],
    annotations: width >= 10 && length >= 60 ? [label(10, width / 2 - 3, 'Fold')] : [],
    cutCount: 1,
  })
  return { ...piece, interfacingCount: 1 }
}
