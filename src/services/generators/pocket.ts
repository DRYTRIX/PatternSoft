import type { PatternPiece } from '../../types/visual'
import { createPieceId } from '../../types/visual'
import { pointsForRectangle } from '../shapeTools'
import { buildPiece, label, notchAt, toPathPoints, type DraftPoint } from '../blocks/draftKit'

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

/** Quarter-circle handle length factor for a cubic Bézier. */
const K = 0.5523

export interface PatchPocketOptions {
  /** Finished width. */
  widthMm: number
  /** Finished depth, from the fold at the top to the bottom. */
  depthMm: number
  /** Radius of the two bottom corners; 0 = square corners. */
  cornerMm: number
  /** Fold-over at the top (the pocket's own facing). */
  hemMm: number
  seamAllowanceMm?: number
  name?: string
}

/**
 * A patch pocket: the finished shape plus a fold-over at the top, the fold marked across it.
 * Sewn on top of the garment, so it needs placement marks there (draw them with Note or Line).
 */
export function generatePatchPocket(opts: PatchPocketOptions): PatternPiece {
  const W = Math.max(20, opts.widthMm)
  const D = Math.max(20, opts.depthMm)
  const H = Math.max(0, opts.hemMm)
  const r = Math.max(0, Math.min(opts.cornerMm, W / 2 - 1, D / 2 - 1))
  const pts: DraftPoint[] =
    r > 0.5
      ? [
          { x: 0, y: -H },
          { x: W, y: -H },
          { x: W, y: D - r, out: { x: W, y: D - r + K * r } },
          { x: W - r, y: D, in: { x: W - r + K * r, y: D } },
          { x: r, y: D, out: { x: r - K * r, y: D } },
          { x: 0, y: D - r, in: { x: 0, y: D - r + K * r } },
        ]
      : [
          { x: 0, y: -H },
          { x: W, y: -H },
          { x: W, y: D },
          { x: 0, y: D },
        ]
  const points = toPathPoints(pts)
  const n = points.length
  const names = r > 0.5 ? ['Top edge', 'Side', 'Corner', 'Bottom', 'Corner', 'Side'] : ['Top edge', 'Side', 'Bottom', 'Side']
  return buildPiece({
    name: opts.name ?? 'Patch pocket',
    points,
    seamMm: opts.seamAllowanceMm ?? 10,
    edgeNames: names.slice(0, n),
    grain: { from: { x: W / 2, y: D * 0.25 }, to: { x: W / 2, y: D * 0.75 } },
    internal: H > 0 ? [[{ x: 0, y: 0 }, { x: W, y: 0 }]] : [],
    annotations: H > 0 ? [label(4, -3, 'Fold')] : [],
    cutCount: 2,
  })
}

export interface InSeamPocketOptions {
  /** Width of the bag, from the side seam inwards. */
  widthMm: number
  /** Height of the bag. */
  heightMm: number
  /** The hand opening along the side seam. */
  openingMm: number
  /** From the top of the bag down to where the opening starts. */
  openingFromTopMm: number
  seamAllowanceMm?: number
  name?: string
}

/**
 * An in-seam pocket bag: its straight edge is sewn into the side seam between the two notches
 * (the hand opening); the rounded bag hangs inside the garment. Cut 4: two per pocket.
 */
export function generateInSeamPocketBag(opts: InSeamPocketOptions): PatternPiece {
  const W = Math.max(60, opts.widthMm)
  const H = Math.max(80, opts.heightMm)
  const side = H * 0.82 // the straight edge along the side seam
  const pts: DraftPoint[] = [
    { x: 0, y: 0 },
    { x: W * 0.5, y: 0, out: { x: W * 0.82, y: 0 } },
    { x: W, y: H * 0.45, in: { x: W, y: H * 0.15 }, out: { x: W, y: H * 0.8 } },
    { x: W * 0.45, y: H, in: { x: W * 0.8, y: H }, out: { x: W * 0.15, y: H } },
    { x: 0, y: side, in: { x: 0, y: H * 0.95 } },
  ]
  const points = toPathPoints(pts)
  const top = Math.max(0, Math.min(side - 20, opts.openingFromTopMm))
  const opening = Math.max(20, Math.min(side - top, opts.openingMm))
  // The side edge runs bottom → top (segment 4: point 4 → point 0), so measure from its bottom end.
  const notches = [notchAt(points, 4, side - top - opening), notchAt(points, 4, side - top)]
  return buildPiece({
    name: opts.name ?? 'Pocket bag',
    points,
    seamMm: opts.seamAllowanceMm ?? 10,
    edgeNames: ['Top', 'Bag', 'Bag', 'Bag', 'Side seam'],
    grain: { from: { x: W * 0.4, y: H * 0.25 }, to: { x: W * 0.4, y: H * 0.7 } },
    notches,
    annotations: [label(4, top + opening / 2, 'Opening')],
    cutCount: 4,
  })
}
