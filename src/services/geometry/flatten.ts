/**
 * Shared bezier/arc geometry primitives for turning a piece's `PathPoint` list into
 * flattened polylines or single points-at-parameter. This is the one place segment
 * math (line/cubic-bezier/arc) is implemented; export/render code should consume it
 * rather than re-deriving arc centers or bezier evaluation locally.
 */
import type { PathPoint } from '../../types/visual'

export type XY = { x: number; y: number }

export function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function lerpPt(a: XY, b: XY, t: number): XY {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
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

/** Cubic Bezier derivative at t (for tangent direction). */
export function cubicTangentAt(p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY {
  const u = 1 - t
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  }
}

/** Arc center from chord A->B, radius, and sweep (cw/ccw). Returns null if chord > 2*radius. */
export function arcCenter(a: XY, b: XY, r: number, sweep: 'cw' | 'ccw'): XY | null {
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

/** Points along arc from a to b (radius, sweep); curveSegments points, excludes start, includes end. */
export function arcPoints(a: XY, b: XY, r: number, sweep: 'cw' | 'ccw', curveSegments: number): XY[] {
  const center = arcCenter(a, b, r, sweep)
  if (!center || !Number.isFinite(r) || r < 1e-9) return [b]
  const out: XY[] = []
  const start = Math.atan2(a.y - center.y, a.x - center.x)
  let end = Math.atan2(b.y - center.y, b.x - center.x)
  const twoPi = 2 * Math.PI
  if (sweep === 'cw') {
    if (end >= start) end -= twoPi
  } else {
    if (end <= start) end += twoPi
  }
  for (let s = 1; s <= curveSegments; s++) {
    const t = s / curveSegments
    const angle = start + t * (end - start)
    out.push({ x: center.x + r * Math.cos(angle), y: center.y + r * Math.sin(angle) })
  }
  return out
}

/** Arc length in mm (radius * angular span). */
export function arcLengthMm(a: XY, b: XY, r: number, sweep: 'cw' | 'ccw'): number {
  const center = arcCenter(a, b, r, sweep)
  if (!center || !Number.isFinite(r)) return Math.hypot(b.x - a.x, b.y - a.y)
  const angleStart = Math.atan2(a.y - center.y, a.x - center.x)
  const angleEnd = Math.atan2(b.y - center.y, b.x - center.x)
  let span = angleEnd - angleStart
  if (sweep === 'cw' && span > 0) span -= 2 * Math.PI
  if (sweep === 'ccw' && span < 0) span += 2 * Math.PI
  return Math.abs(span) * r
}

/** Tangent at start of arc (from a toward arc direction). */
export function arcTangentStart(a: XY, center: XY, sweep: 'cw' | 'ccw'): XY {
  const perpX = a.y - center.y
  const perpY = -(a.x - center.x)
  const L = Math.hypot(perpX, perpY) || 1
  const sign = sweep === 'cw' ? -1 : 1
  return { x: (sign * perpX) / L, y: (sign * perpY) / L }
}

/** Tangent at end of arc (from b, along arc direction). */
export function arcTangentEnd(b: XY, center: XY, sweep: 'cw' | 'ccw'): XY {
  const perpX = b.y - center.y
  const perpY = -(b.x - center.x)
  const L = Math.hypot(perpX, perpY) || 1
  const sign = sweep === 'cw' ? -1 : 1
  return { x: (sign * perpX) / L, y: (sign * perpY) / L }
}

/**
 * Point at parameter t (0..1) along one segment a->b, dispatching on segment type
 * (arc when `a.arc` is set and valid, else cubic bezier when both curve handles
 * are set, else a straight line). This is the single-point counterpart to
 * `flattenPoints` — used for notch/dart placement and other point-at-t lookups.
 */
export function pointAtSegmentT(a: PathPoint, b: PathPoint, t: number): XY {
  const tt = clamp01(t)
  const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
  if (useArc && a.arc) {
    const center = arcCenter({ x: a.x, y: a.y }, { x: b.x, y: b.y }, a.arc.radius, a.arc.sweep)
    if (!center) return lerpPt({ x: a.x, y: a.y }, { x: b.x, y: b.y }, tt)
    const angleStart = Math.atan2(a.y - center.y, a.x - center.x)
    const angleEnd = Math.atan2(b.y - center.y, b.x - center.x)
    let span = angleEnd - angleStart
    if (a.arc.sweep === 'cw' && span > 0) span -= 2 * Math.PI
    if (a.arc.sweep === 'ccw' && span < 0) span += 2 * Math.PI
    const angle = angleStart + tt * span
    return { x: center.x + a.arc.radius * Math.cos(angle), y: center.y + a.arc.radius * Math.sin(angle) }
  }
  const useCurve = !!a.curve?.out && !!b.curve?.in
  if (useCurve && a.curve && b.curve) {
    return cubicAt(
      { x: a.x, y: a.y },
      { x: a.curve.out.x, y: a.curve.out.y },
      { x: b.curve.in.x, y: b.curve.in.y },
      { x: b.x, y: b.y },
      tt
    )
  }
  return lerpPt({ x: a.x, y: a.y }, { x: b.x, y: b.y }, tt)
}

/**
 * Flatten a piece's point list to a polyline (line/arc/curve tessellated).
 * Single source of truth for export/render/validation code — do not re-implement
 * bezier or arc tessellation locally.
 */
export function flattenPoints(points: PathPoint[], closed: boolean, curveSegments = 14): XY[] {
  if (points.length === 0) return []
  const out: XY[] = []
  const n = points.length
  const segCount = closed ? n : n - 1
  for (let i = 0; i < segCount; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    if (i === 0) out.push({ x: a.x, y: a.y })
    const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
    if (useArc && a.arc) {
      const pts = arcPoints({ x: a.x, y: a.y }, { x: b.x, y: b.y }, a.arc.radius, a.arc.sweep, curveSegments)
      for (const p of pts) out.push(p)
    } else {
      const useCurve = !!a.curve?.out && !!b.curve?.in
      if (useCurve && a.curve && b.curve) {
        const p0 = { x: a.x, y: a.y }
        const p1 = { x: a.curve.out.x, y: a.curve.out.y }
        const p2 = { x: b.curve.in.x, y: b.curve.in.y }
        const p3 = { x: b.x, y: b.y }
        for (let s = 1; s <= curveSegments; s++) {
          const t = s / curveSegments
          out.push(cubicAt(p0, p1, p2, p3, t))
        }
      } else {
        out.push({ x: b.x, y: b.y })
      }
    }
  }
  return out
}
