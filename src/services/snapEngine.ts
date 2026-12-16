/**
 * Snap engine: endpoint, midpoint, intersection, perpendicular, tangent.
 * All coordinates in pattern units (mm). Returns the closest snap target within maxDistanceMm.
 */
import type { PatternPiece, PathPoint } from '../types/visual'
import { flattenPoints } from './visualEngine'
import { t as tr } from '../i18n'

type XY = { x: number; y: number }

export type SnapKind = 'endpoint' | 'midpoint' | 'intersection' | 'perpendicular' | 'tangent' | 'grid'

export interface SnapTarget {
  point: XY
  kind: SnapKind
  /** Optional label for UI (e.g. "Midpoint") */
  label?: string
}

export interface SnapOptions {
  maxDistanceMm?: number
  enabledKinds?: Set<SnapKind>
  /** When true, grid snap is applied after other snaps (if no snap found). */
  gridMm?: number
  /** Exclude this point id from endpoint snap (e.g. the point being dragged). */
  excludePointId?: string | null
}

function distSq(a: XY, b: XY): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}


function lineLineIntersection(a1: XY, a2: XY, b1: XY, b2: XY): XY | null {
  const dax = a2.x - a1.x
  const day = a2.y - a1.y
  const dbx = b2.x - b1.x
  const dby = b2.y - b1.y
  const denom = dax * dby - day * dbx
  if (Math.abs(denom) < 1e-9) return null
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom
  // u must be computed from the same reference point (b1-a1) as t — see the
  // matching fix/comment on visualEngine.ts's segmentSegmentIntersect, which
  // had the identical sign bug in this formula (independently duplicated here).
  const u = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom
  if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
    return { x: a1.x + dax * t, y: a1.y + day * t }
  }
  return null
}

/** Foot of perpendicular from point p to line a-b. Clamped to segment. */
function footToSegment(p: XY, a: XY, b: XY): { point: XY; t: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq < 1e-18) return { point: a, t: 0 }
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  return {
    point: { x: a.x + t * dx, y: a.y + t * dy },
    t,
  }
}

function cubicAt(p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY {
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

/** Midpoint of segment (line, arc, or curve) - approximate for curve/arc. */
function segmentMidpoint(
  points: PathPoint[],
  closed: boolean,
  segmentIndex: number
): XY | null {
  const n = points.length
  const segCount = closed ? n : n - 1
  if (segmentIndex < 0 || segmentIndex >= segCount) return null
  const a = points[segmentIndex]
  const b = points[(segmentIndex + 1) % n]
  const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
  if (useArc && a.arc) {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }
  const useCurve = !!a.curve?.out && !!b.curve?.in
  if (useCurve && a.curve && b.curve) {
    const p0 = { x: a.x, y: a.y }
    const p1 = { x: a.curve.out.x, y: a.curve.out.y }
    const p2 = { x: b.curve.in.x, y: b.curve.in.y }
    const p3 = { x: b.x, y: b.y }
    return cubicAt(p0, p1, p2, p3, 0.5)
  }
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

/** Cubic Bezier derivative at t. */
function cubicTangentAt(p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY {
  const u = 1 - t
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  }
}

function cross(a: XY, b: XY): number {
  return a.x * b.y - a.y * b.x
}

/** Closest point on segment to p (for perpendicular snap). For line: foot; for curve: sample. */
function closestPointOnSegment(
  points: PathPoint[],
  closed: boolean,
  segmentIndex: number,
  p: XY
): { point: XY; distSq: number } | null {
  const n = points.length
  const segCount = closed ? n : n - 1
  if (segmentIndex < 0 || segmentIndex >= segCount) return null
  const a = points[segmentIndex]
  const b = points[(segmentIndex + 1) % n]
  const aPt: XY = { x: a.x, y: a.y }
  const bPt: XY = { x: b.x, y: b.y }
  const useCurve = !!a.curve?.out && !!b.curve?.in
  if (!useCurve || !a.curve || !b.curve) {
    const { point } = footToSegment(p, aPt, bPt)
    return { point, distSq: distSq(p, point) }
  }
  const p0 = aPt
  const p1 = { x: a.curve.out.x, y: a.curve.out.y }
  const p2 = { x: b.curve.in.x, y: b.curve.in.y }
  const p3 = bPt
  let best = cubicAt(p0, p1, p2, p3, 0.5)
  let bestD = distSq(p, best)
  const steps = 16
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const pt = cubicAt(p0, p1, p2, p3, t)
    const d = distSq(p, pt)
    if (d < bestD) {
      bestD = d
      best = pt
    }
  }
  return { point: best, distSq: bestD }
}

/** Tangent snap: point on curve where tangent line passes through cursor. Returns { point, distSq } of best t. */
function tangentPointOnCurve(
  p0: XY, p1: XY, p2: XY, p3: XY,
  cursor: XY,
  maxDistSq: number
): { point: XY; distSq: number } | null {
  let bestT = 0.5
  let bestCross = Infinity
  const steps = 32
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const pt = cubicAt(p0, p1, p2, p3, t)
    const tan = cubicTangentAt(p0, p1, p2, p3, t)
    const toCursor = { x: cursor.x - pt.x, y: cursor.y - pt.y }
    const cr = Math.abs(cross(toCursor, tan))
    if (cr < bestCross) {
      bestCross = cr
      bestT = t
    }
  }
  const pt = cubicAt(p0, p1, p2, p3, bestT)
  const d = distSq(cursor, pt)
  if (d <= maxDistSq && bestCross < 50) return { point: pt, distSq: d }
  return null
}

/**
 * Returns the best snap target for cursor position `cursorMm` given `pieces`, or null if none within maxDistanceMm.
 */
export function getSnapTarget(
  cursorMm: XY,
  pieces: PatternPiece[],
  options: SnapOptions = {}
): SnapTarget | null {
  const maxDist = options.maxDistanceMm ?? 12
  const maxDistSq = maxDist * maxDist
  const enabled = options.enabledKinds ?? new Set<SnapKind>(['endpoint', 'midpoint', 'intersection', 'perpendicular', 'tangent'])
  const excludeId = options.excludePointId ?? null

  let best: SnapTarget | null = null
  let bestDistSq = maxDistSq

  const consider = (point: XY, kind: SnapKind, label?: string) => {
    const d = distSq(cursorMm, point)
    if (d < bestDistSq && d <= maxDistSq) {
      bestDistSq = d
      best = { point, kind, label }
    }
  }

  for (const piece of pieces) {
    const pts = piece.points
    const n = pts.length
    const segCount = piece.closed ? n : n - 1

    if (enabled.has('endpoint')) {
      for (const pt of pts) {
        if (excludeId && pt.id === excludeId) continue
        consider({ x: pt.x, y: pt.y }, 'endpoint', 'Endpoint')
      }
    }

    if (enabled.has('midpoint')) {
      for (let i = 0; i < segCount; i++) {
        const mid = segmentMidpoint(pts, piece.closed, i)
        if (mid) consider(mid, 'midpoint', 'Midpoint')
      }
    }

    if (enabled.has('perpendicular')) {
      for (let i = 0; i < segCount; i++) {
        const result = closestPointOnSegment(pts, piece.closed, i, cursorMm)
        if (result && result.distSq <= maxDistSq) consider(result.point, 'perpendicular', 'Perpendicular')
      }
    }

    if (enabled.has('tangent')) {
      for (let i = 0; i < segCount; i++) {
        const a = pts[i]
        const b = pts[(i + 1) % n]
        const useCurve = !!a.curve?.out && !!b.curve?.in
        if (useCurve && a.curve && b.curve) {
          const p0: XY = { x: a.x, y: a.y }
          const p1 = { x: a.curve.out.x, y: a.curve.out.y }
          const p2 = { x: b.curve.in.x, y: b.curve.in.y }
          const p3: XY = { x: b.x, y: b.y }
          const result = tangentPointOnCurve(p0, p1, p2, p3, cursorMm, maxDistSq)
          if (result) consider(result.point, 'tangent', 'Tangent')
        }
      }
    }
  }

  if (enabled.has('intersection') && pieces.length > 0) {
    const flatSegs: { a: XY; b: XY }[] = []
    for (const piece of pieces) {
      const flat = flattenPoints(piece.points, piece.closed, 12)
      for (let i = 0; i < flat.length; i++) {
        const a = flat[i]
        const b = flat[(i + 1) % flat.length]
        if (piece.closed || i < flat.length - 1) flatSegs.push({ a, b })
      }
    }
    for (let i = 0; i < flatSegs.length; i++) {
      for (let j = i + 2; j < flatSegs.length; j++) {
        const ix = lineLineIntersection(
          flatSegs[i].a,
          flatSegs[i].b,
          flatSegs[j].a,
          flatSegs[j].b
        )
        if (ix) consider(ix, 'intersection', 'Intersection')
      }
    }
  }

  if (best === null && options.gridMm != null && options.gridMm > 0) {
    const g = options.gridMm
    const snapped: XY = {
      x: Math.round(cursorMm.x / g) * g,
      y: Math.round(cursorMm.y / g) * g,
    }
    if (distSq(cursorMm, snapped) <= maxDistSq) {
      best = { point: snapped, kind: 'grid', label: tr('Grid') }
    }
  }

  return best
}

/**
 * Apply snap: if a snap target is found within maxDistanceMm, return its point; otherwise return original (optionally grid-snapped).
 */
export function applySnap(
  cursorMm: XY,
  pieces: PatternPiece[],
  options: SnapOptions
): { x: number; y: number; snap: SnapTarget | null } {
  const target = getSnapTarget(cursorMm, pieces, options)
  if (target) return { x: target.point.x, y: target.point.y, snap: target }
  if (options.gridMm != null && options.gridMm > 0) {
    const g = options.gridMm
    return {
      x: Math.round(cursorMm.x / g) * g,
      y: Math.round(cursorMm.y / g) * g,
      snap: { point: { x: Math.round(cursorMm.x / g) * g, y: Math.round(cursorMm.y / g) * g }, kind: 'grid' },
    }
  }
  return { x: cursorMm.x, y: cursorMm.y, snap: null }
}
