import type { Dart, Notch, PathPoint, PatternPiece } from '../types/visual'
import { getBoundsForPieces, getEffectiveSeamAllowance } from './visualEngine'

export type XY = { x: number; y: number }

export function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t))
}

export function cubicAt(p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY {
  const u = 1 - t
  const tt = t * t
  const uu = u * u
  const uuu = uu * u
  const ttt = tt * t
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  }
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function lerpPt(a: XY, b: XY, t: number): XY {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
}

function arcCenter(a: XY, b: XY, r: number, sweep: 'cw' | 'ccw'): XY | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const chordLen = Math.hypot(dx, dy)
  const halfChord = chordLen / 2
  if (chordLen < 1e-9) return { x: a.x, y: a.y }
  if (r < halfChord - 1e-9) return null
  const d = Math.sqrt(Math.max(0, r * r - halfChord * halfChord))
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const perpX = -dy / chordLen
  const perpY = dx / chordLen
  const sign = sweep === 'cw' ? 1 : -1
  return { x: mx + sign * perpX * d, y: my + sign * perpY * d }
}

function pointAtArcT(a: XY, b: XY, r: number, sweep: 'cw' | 'ccw', tt: number): XY {
  const center = arcCenter(a, b, r, sweep)
  if (!center || !Number.isFinite(r)) return lerpPt(a, b, tt)
  const angleStart = Math.atan2(a.y - center.y, a.x - center.x)
  const angleEnd = Math.atan2(b.y - center.y, b.x - center.x)
  let span = angleEnd - angleStart
  if (sweep === 'cw' && span > 0) span -= 2 * Math.PI
  if (sweep === 'ccw' && span < 0) span += 2 * Math.PI
  const angle = angleStart + clamp01(tt) * span
  return { x: center.x + r * Math.cos(angle), y: center.y + r * Math.sin(angle) }
}

export function notchLine(piece: PatternPiece, notch: Notch): { a: XY; b: XY } | null {
  const pts: PathPoint[] = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === notch.pointId)
  if (i < 0 || i >= segCount) return null
  const a0 = pts[i]
  const b0 = pts[(i + 1) % n]
  const t = clamp01(notch.t)
  const useArc = a0.arc && Number.isFinite(a0.arc.radius) && a0.arc.radius > 0
  const at = (() => {
    if (useArc && a0.arc) {
      const arc = a0.arc
      return (tt: number) =>
        pointAtArcT(
          { x: a0.x, y: a0.y },
          { x: b0.x, y: b0.y },
          arc.radius,
          arc.sweep,
          clamp01(tt)
        )
    }
    if (!!a0.curve?.out && !!b0.curve?.in && a0.curve && b0.curve) {
      const ac = a0.curve
      const bc = b0.curve
      return (tt: number) =>
        cubicAt(
          { x: a0.x, y: a0.y },
          { x: ac.out.x, y: ac.out.y },
          { x: bc.in.x, y: bc.in.y },
          { x: b0.x, y: b0.y },
          clamp01(tt)
        )
    }
    return (tt: number) => lerpPt({ x: a0.x, y: a0.y }, { x: b0.x, y: b0.y }, clamp01(tt))
  })()
  const p = at(t)
  const p2 = at(Math.min(1, t + 0.02))
  const tx = p2.x - p.x
  const ty = p2.y - p.y
  const tl = Math.hypot(tx, ty) || 1
  const ux = tx / tl
  const uy = ty / tl
  const nLeft = { x: -uy, y: ux }
  const nRight = { x: uy, y: -ux }
  const nn = notch.side === 'left' ? nLeft : nRight
  const a = { x: p.x + nn.x * 2, y: p.y + nn.y * 2 }
  const b = { x: p.x + nn.x * 10, y: p.y + nn.y * 10 }
  return { a, b }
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
  const t = clamp01(dart.t)
  const useArc = a0.arc && Number.isFinite(a0.arc.radius) && a0.arc.radius > 0
  const at = (() => {
    if (useArc && a0.arc) {
      const arc = a0.arc
      return (tt: number) =>
        pointAtArcT(
          { x: a0.x, y: a0.y },
          { x: b0.x, y: b0.y },
          arc.radius,
          arc.sweep,
          clamp01(tt)
        )
    }
    if (!!a0.curve?.out && !!b0.curve?.in && a0.curve && b0.curve) {
      return (tt: number) =>
        cubicAt(
          { x: a0.x, y: a0.y },
          { x: a0.curve!.out.x, y: a0.curve!.out.y },
          { x: b0.curve!.in.x, y: b0.curve!.in.y },
          { x: b0.x, y: b0.y },
          clamp01(tt)
        )
    }
    return (tt: number) => lerpPt({ x: a0.x, y: a0.y }, { x: b0.x, y: b0.y }, clamp01(tt))
  })()
  const apex = at(t)
  const apex2 = at(Math.min(1, t + 0.02))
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
