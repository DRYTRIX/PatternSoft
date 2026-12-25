import type { PatternPiece } from '../../types/visual'
import { pointsForRectangle } from '../shapeTools'
import { buildPiece, label, toPathPoints, type DraftPoint } from '../blocks/draftKit'

export interface ToteBagOptions {
  /** Finished width of the bag, across the front. */
  widthMm: number
  /** Finished height, from the bottom to the top edge. */
  heightMm: number
  /** Finished depth of the boxed bottom; 0 for a flat bag. */
  depthMm: number
  /** Turned down to the inside at the top edge. */
  hemMm: number
  seamAllowanceMm?: number
}

/**
 * The body of a tote bag, cut 2 (front and back). For a boxed bottom the panel is wider and taller
 * by the depth, with a square of half the depth cut out of both bottom corners: after the side
 * and bottom seams are sewn, each corner is flattened so its two cut edges meet and sewn across,
 * which gives the bag its depth.
 */
export function generateToteBag(opts: ToteBagOptions): PatternPiece {
  const D = Math.max(0, opts.depthMm)
  const c = D / 2
  const W = Math.max(50, opts.widthMm) + D
  const H = Math.max(50, opts.heightMm) + c
  const hem = Math.max(0, opts.hemMm)
  const pts: DraftPoint[] =
    c > 0.5
      ? [
          { x: 0, y: 0 },
          { x: W, y: 0 },
          { x: W, y: H - c },
          { x: W - c, y: H - c },
          { x: W - c, y: H },
          { x: c, y: H },
          { x: c, y: H - c },
          { x: 0, y: H - c },
        ]
      : [
          { x: 0, y: 0 },
          { x: W, y: 0 },
          { x: W, y: H },
          { x: 0, y: H },
        ]
  const boxed = pts.length === 8
  return buildPiece({
    name: 'Bag body',
    points: toPathPoints(pts),
    seamMm: opts.seamAllowanceMm ?? 10,
    seamPerSegment: hem > 0 ? { 0: hem } : undefined,
    edgeNames: boxed
      ? ['Top edge', 'Side seam', 'Box corner', 'Box corner', 'Bottom', 'Box corner', 'Box corner', 'Side seam']
      : ['Top edge', 'Side seam', 'Bottom', 'Side seam'],
    grain: { from: { x: W / 2, y: H * 0.25 }, to: { x: W / 2, y: H * 0.75 } },
    annotations: boxed ? [label(c + 4, H - c - 4, 'Box corner')] : [],
    cutCount: 2,
  })
}

export type CushionPart = 'front' | 'back'

export interface CushionCoverOptions {
  part: CushionPart
  /** The cushion (insert) size. */
  widthMm: number
  heightMm: number
  /** How far the two back pieces overlap at the opening. */
  overlapMm: number
  /** Hem on the overlapping edge of each back piece. */
  hemMm: number
  seamAllowanceMm?: number
}

/** Finished height of each back piece: just over half, so the two overlap by `overlapMm`. */
export function cushionBackHeightMm(heightMm: number, overlapMm: number): number {
  return heightMm / 2 + Math.max(0, overlapMm) / 2
}

/**
 * An envelope cushion cover: one front (cut 1) the size of the cushion, and two back pieces (cut
 * 2) of the full width and a bit over half the height, hemmed on the edge where they overlap.
 * The cushion slides in through the overlap, so it needs no zip or buttons.
 */
export function generateCushionCover(opts: CushionCoverOptions): PatternPiece {
  const W = Math.max(100, opts.widthMm)
  const H = Math.max(100, opts.heightMm)
  const seamMm = opts.seamAllowanceMm ?? 15
  if (opts.part === 'back') {
    const overlap = Math.max(0, Math.min(opts.overlapMm, H - 20))
    const h = cushionBackHeightMm(H, overlap)
    const hem = Math.max(0, opts.hemMm)
    return buildPiece({
      name: 'Cushion back',
      points: pointsForRectangle(0, 0, W, h),
      seamMm,
      // Segment 0 is the top edge: the one that overlaps the other back piece.
      seamPerSegment: hem > 0 ? { 0: hem } : undefined,
      edgeNames: ['Opening', 'Side seam', 'Outer edge', 'Side seam'],
      grain: { from: { x: W / 2, y: h * 0.25 }, to: { x: W / 2, y: h * 0.75 } },
      cutCount: 2,
    })
  }
  return buildPiece({
    name: 'Cushion front',
    points: pointsForRectangle(0, 0, W, H),
    seamMm,
    edgeNames: ['Outer edge', 'Outer edge', 'Outer edge', 'Outer edge'],
    grain: { from: { x: W / 2, y: H * 0.25 }, to: { x: W / 2, y: H * 0.75 } },
    cutCount: 1,
  })
}
