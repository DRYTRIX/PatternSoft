import type { Dart, Notch, NotchType, PathPoint, PatternPiece } from '../types/visual'
import { getBoundsForPieces, getEffectiveSeamAllowance } from './visualEngine'
import { pointAtSegmentT } from './geometry/flatten'
import type { XY } from './geometry/flatten'

export type { XY }

const DEFAULT_NOTCH_DEPTH_MM = 5

export function notchLine(piece: PatternPiece, notch: Notch): { a: XY; b: XY } | null {
  const geom = notchGeometry(piece, notch)
  if (!geom) return null
  const { p, normal } = geom
  return {
    a: { x: p.x + normal.x * 2, y: p.y + normal.y * 2 },
    b: { x: p.x + normal.x * 10, y: p.y + normal.y * 10 },
  }
}

/** Result of resolving a notch position and directions (for path drawing). */
export interface NotchGeometry {
  /** Point on the piece edge. */
  p: XY
  /** Unit tangent along edge (direction of travel). */
  tangent: XY
  /** Unit normal inward (perpendicular to tangent, into piece). */
  normal: XY
}

/**
 * Resolves notch position and tangent/normal. Returns null if segment not found.
 * Used by notchLine and notchPath.
 */
export function notchGeometry(piece: PatternPiece, notch: Notch): NotchGeometry | null {
  const pts: PathPoint[] = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === notch.pointId)
  if (i < 0 || i >= segCount) return null
  const a0 = pts[i]
  const b0 = pts[(i + 1) % n]
  const t = Math.max(0, Math.min(1, notch.t))
  const p = pointAtSegmentT(a0, b0, t)
  const p2 = pointAtSegmentT(a0, b0, Math.min(1, t + 0.02))
  let tx = p2.x - p.x
  let ty = p2.y - p.y
  const tl = Math.hypot(tx, ty) || 1
  tx /= tl
  ty /= tl
  const nLeft = { x: -ty, y: tx }
  const nRight = { x: ty, y: -tx }
  const normal = notch.side === 'left' ? nLeft : nRight
  return { p, tangent: { x: tx, y: ty }, normal }
}

/**
 * Returns SVG path `d` for the notch shape (V, U, or diamond).
 * Uses depthMm (default 5mm) and type (default 'v').
 */
export function notchPath(piece: PatternPiece, notch: Notch): string | null {
  const geom = notchGeometry(piece, notch)
  if (!geom) return null
  const { p, tangent, normal } = geom
  const depth = Number.isFinite(notch.depthMm) && notch.depthMm! > 0 ? notch.depthMm! : DEFAULT_NOTCH_DEPTH_MM
  const type: NotchType = notch.type ?? 'v'

  const add = (a: XY, b: XY): XY => ({ x: a.x + b.x, y: a.y + b.y })
  const mul = (a: XY, k: number): XY => ({ x: a.x * k, y: a.y * k })

  if (type === 'v') {
    const halfW = depth * 0.5
    const tip = add(p, mul(normal, depth))
    const leg1 = add(tip, mul(tangent, -halfW))
    const leg2 = add(tip, mul(tangent, halfW))
    return `M ${p.x} ${p.y} L ${leg1.x} ${leg1.y} M ${p.x} ${p.y} L ${leg2.x} ${leg2.y}`
  }

  if (type === 'u') {
    const halfW = depth
    const a = add(p, mul(tangent, -halfW))
    const b = add(p, add(mul(normal, depth), mul(tangent, -halfW)))
    const c = add(p, add(mul(normal, depth), mul(tangent, halfW)))
    const d = add(p, mul(tangent, halfW))
    return `M ${a.x} ${a.y} L ${b.x} ${b.y} L ${c.x} ${c.y} L ${d.x} ${d.y}`
  }

  if (type === 'diamond') {
    const halfW = depth * 0.5
    const tip = add(p, mul(normal, depth))
    const midR = add(p, add(mul(normal, depth * 0.5), mul(tangent, halfW)))
    const midL = add(p, add(mul(normal, depth * 0.5), mul(tangent, -halfW)))
    return `M ${p.x} ${p.y} L ${midR.x} ${midR.y} L ${tip.x} ${tip.y} L ${midL.x} ${midL.y} Z`
  }

  return null
}

/** Dart wedge: apex on path, dart point inward, two leg endpoints. Returns path for closed wedge. */
export function dartWedge(piece: PatternPiece, dart: Dart): { apex: XY; dartPoint: XY; leg1: XY; leg2: XY } | null {
  const pts: PathPoint[] = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === dart.pointId)
  if (i < 0 || i >= segCount) return null
  const a0 = pts[i]
  const b0 = pts[(i + 1) % n]
  const t = Math.max(0, Math.min(1, dart.t))
  const apex = pointAtSegmentT(a0, b0, t)
  const apex2 = pointAtSegmentT(a0, b0, Math.min(1, t + 0.02))
  const tx = apex2.x - apex.x
  const ty = apex2.y - apex.y
  const tl = Math.hypot(tx, ty) || 1
  const ux = tx / tl
  const uy = ty / tl
  const nLeft = { x: -uy, y: ux }
  const nRight = { x: uy, y: -ux }
  const nn = dart.side === 'left' ? nLeft : nRight
  const halfW = dart.widthMm / 2
  const dartPoint = { x: apex.x + nn.x * dart.lengthMm, y: apex.y + nn.y * dart.lengthMm }
  const leg1 = { x: apex.x + nLeft.x * halfW, y: apex.y + nLeft.y * halfW }
  const leg2 = { x: apex.x + nRight.x * halfW, y: apex.y + nRight.y * halfW }
  return { apex, dartPoint, leg1, leg2 }
}

export function expandBoundsForSeamAllowance(pieces: PatternPiece[]): {
  minX: number
  minY: number
  maxX: number
  maxY: number
} {
  const b = getBoundsForPieces(pieces)
  let maxSa = 0
  for (const p of pieces) {
    const effective = getEffectiveSeamAllowance(p)
    maxSa = Math.max(maxSa, effective.defaultMm)
    for (const v of Object.values(effective.perSegment))
      maxSa = Math.max(maxSa, Number(v) || 0)
  }
  if (maxSa <= 0) return b
  return {
    minX: b.minX - maxSa,
    minY: b.minY - maxSa,
    maxX: b.maxX + maxSa,
    maxY: b.maxY + maxSa,
  }
}
