import type { PatternPiece, PathPoint, GradingTable, PointGradingDeltas } from '../types/visual'
import { applyDartCaps } from './darts'
import { computeBoundRulesDeltaMm, computeSeamAllowanceDeltaMm } from './gradingRules'
import {
  cubicAt,
  cubicTangentAt,
  arcCenter,
  arcPoints,
  arcLengthMm,
  arcTangentStart,
  arcTangentEnd,
  flattenPoints as flattenPointsShared,
  pointAtSegmentT,
} from './geometry/flatten'
import type { XY } from './geometry/flatten'

export type { XY }

/**
 * Returns SVG path `d` for a piece (M/L/C/Z). All coordinates in mm.
 */
export function pieceToPathD(piece: PatternPiece): string {
  return pieceToSvgPathData(piece.points, piece.closed)
}

function polygonArea(pts: XY[]): number {
  return getPolygonAreaSigned(pts)
}

/** Signed polygon area (positive = CCW). Exported for validation (seam allowance collapse check). */
export function getPolygonAreaSigned(pts: Array<{ x: number; y: number }>): number {
  let a = 0
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % n]
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}

function len(v: XY): number {
  return Math.hypot(v.x, v.y)
}

function unit(v: XY): XY | null {
  const l = len(v)
  if (!Number.isFinite(l) || l <= 1e-9) return null
  return { x: v.x / l, y: v.y / l }
}

function add(a: XY, b: XY): XY {
  return { x: a.x + b.x, y: a.y + b.y }
}

function sub(a: XY, b: XY): XY {
  return { x: a.x - b.x, y: a.y - b.y }
}

function mul(a: XY, k: number): XY {
  return { x: a.x * k, y: a.y * k }
}

function perpRight(v: XY): XY {
  // Right-hand normal (edge points to interior for CW polygons, exterior for CCW polygons).
  return { x: v.y, y: -v.x }
}

function lineIntersection(a1: XY, a2: XY, b1: XY, b2: XY): XY | null {
  const dax = a2.x - a1.x
  const day = a2.y - a1.y
  const dbx = b2.x - b1.x
  const dby = b2.y - b1.y
  const denom = dax * dby - day * dbx
  if (Math.abs(denom) < 1e-9) return null
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom
  return { x: a1.x + dax * t, y: a1.y + day * t }
}

/** True if segments a1-a2 and b1-b2 properly cross (touching only at an endpoint doesn't count). */
export function segmentSegmentIntersect(a1: XY, a2: XY, b1: XY, b2: XY): boolean {
  const dax = a2.x - a1.x
  const day = a2.y - a1.y
  const dbx = b2.x - b1.x
  const dby = b2.y - b1.y
  const denom = dax * dby - day * dbx
  if (Math.abs(denom) < 1e-9) return false
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom
  // u must use (b1-a1), the same reference point as t's numerator — using
  // (a1-b1) here (as this line previously did, and as snapEngine.ts's
  // independent copy of this formula also did) flips u's sign, which makes
  // this silently miss real crossings and can report false ones. Verified
  // against the standard 2D segment-intersection derivation: t=(q-p)×s/(r×s),
  // u=(q-p)×r/(r×s) with p=a1,r=a2-a1,q=b1,s=b2-b1.
  const u = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9
}

/** Flatten path to polyline (line/arc/curve tessellated). Exported for snap engine and tests. */
export function flattenPoints(points: PathPoint[], closed: boolean, curveSegments = 14): XY[] {
  return flattenPointsShared(points, closed, curveSegments)
}

/** Flatten path for seam allowance with more curve segments and track which flat indices are original path vertices. */
function flattenPointsForSeam(
  points: PathPoint[],
  closed: boolean,
  curveSegments = 40
): { pts: XY[]; originalVertexAt: number[] } {
  if (points.length === 0) return { pts: [], originalVertexAt: [] }
  const pts: XY[] = []
  const originalVertexAt: number[] = []
  const n = points.length
  const segCount = closed ? n : n - 1
  for (let i = 0; i < segCount; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    if (i === 0) {
      pts.push({ x: a.x, y: a.y })
      originalVertexAt.push(0)
    }
    const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
    if (useArc && a.arc) {
      const arcPts = arcPoints(
        { x: a.x, y: a.y },
        { x: b.x, y: b.y },
        a.arc.radius,
        a.arc.sweep,
        curveSegments
      )
      for (let k = 0; k < arcPts.length - 1; k++) {
        pts.push(arcPts[k])
        originalVertexAt.push(-1)
      }
      pts.push({ x: b.x, y: b.y })
      originalVertexAt.push((i + 1) % n)
    } else {
      const useCurve = !!a.curve?.out && !!b.curve?.in
      if (useCurve && a.curve && b.curve) {
        const p0 = { x: a.x, y: a.y }
        const p1 = { x: a.curve.out.x, y: a.curve.out.y }
        const p2 = { x: b.curve.in.x, y: b.curve.in.y }
        const p3 = { x: b.x, y: b.y }
        for (let s = 1; s < curveSegments; s++) {
          const t = s / curveSegments
          pts.push(cubicAt(p0, p1, p2, p3, t))
          originalVertexAt.push(-1)
        }
        pts.push({ x: b.x, y: b.y })
        originalVertexAt.push((i + 1) % n)
      } else {
        pts.push({ x: b.x, y: b.y })
        originalVertexAt.push((i + 1) % n)
      }
    }
  }
  return { pts, originalVertexAt }
}

/** Get tangent directions at each path vertex (in = segment ending at vertex, out = segment starting at vertex). */
function pathVertexTangents(
  points: PathPoint[],
  closed: boolean
): { inTangent: (vertexIndex: number) => XY | null; outTangent: (vertexIndex: number) => XY | null } {
  const n = points.length
  const segCount = closed ? n : n - 1
  const inT: (XY | null)[] = new Array(n)
  const outT: (XY | null)[] = new Array(n)
  for (let i = 0; i < n; i++) {
    inT[i] = null
    outT[i] = null
  }
  for (let i = 0; i < segCount; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
    if (useArc && a.arc) {
      const center = arcCenter({ x: a.x, y: a.y }, { x: b.x, y: b.y }, a.arc.radius, a.arc.sweep)
      if (center) {
        outT[i] = arcTangentStart({ x: a.x, y: a.y }, center, a.arc.sweep)
        inT[(i + 1) % n] = arcTangentEnd({ x: b.x, y: b.y }, center, a.arc.sweep)
      } else {
        const d = sub({ x: b.x, y: b.y }, { x: a.x, y: a.y })
        outT[i] = d
        inT[(i + 1) % n] = d
      }
    } else {
      const useCurve = !!a.curve?.out && !!b.curve?.in
      if (useCurve && a.curve && b.curve) {
        const p0 = { x: a.x, y: a.y }
        const p1 = { x: a.curve.out.x, y: a.curve.out.y }
        const p2 = { x: b.curve.in.x, y: b.curve.in.y }
        const p3 = { x: b.x, y: b.y }
        outT[i] = cubicTangentAt(p0, p1, p2, p3, 0)
        inT[(i + 1) % n] = cubicTangentAt(p0, p1, p2, p3, 1)
      } else {
        const d = sub({ x: b.x, y: b.y }, { x: a.x, y: a.y })
        outT[i] = d
        inT[(i + 1) % n] = d
      }
    }
  }
  return {
    inTangent: (vi) => (vi >= 0 && vi < n ? inT[vi] : null),
    outTangent: (vi) => (vi >= 0 && vi < n ? outT[vi] : null),
  }
}

function offsetPolyline(pts: XY[], closed: boolean, offset: number): XY[] {
  return offsetPolylineWithTangentHints(pts, closed, offset, () => null, () => null)
}

/**
 * Offset a polyline; when getTangentIn(i) / getTangentOut(i) return a non-null direction,
 * use that instead of the chord for the segment normal at vertex i (fixes seam at curve-to-straight junctions).
 */
function offsetPolylineWithTangentHints(
  pts: XY[],
  closed: boolean,
  offset: number,
  getTangentIn: (flatIndex: number) => XY | null,
  getTangentOut: (flatIndex: number) => XY | null
): XY[] {
  if (pts.length < 2 || !Number.isFinite(offset) || Math.abs(offset) < 1e-6) return pts
  const n = pts.length
  const result: XY[] = []

  const winding = closed && n >= 3 ? polygonArea(pts) : 1
  const outwardSign = winding >= 0 ? 1 : -1
  const o = offset * outwardSign

  const normalAt = (e: XY | null) => (e ? unit(perpRight(e)) : null)

  if (!closed) {
    for (let i = 0; i < n; i++) {
      const prev = pts[Math.max(0, i - 1)]
      const curr = pts[i]
      const next = pts[Math.min(n - 1, i + 1)]
      const e1 = getTangentIn(i) ?? sub(curr, prev)
      const e2 = getTangentOut(i) ?? sub(next, curr)
      const n1 = normalAt(unit(e1))
      const n2 = normalAt(unit(e2))
      if (i === 0 && n2) {
        result.push(add(curr, mul(n2, o)))
      } else if (i === n - 1 && n1) {
        result.push(add(curr, mul(n1, o)))
      } else if (n1 && n2) {
        const nn = unit(add(n1, n2)) ?? n1
        result.push(add(curr, mul(nn, o)))
      } else {
        result.push(curr)
      }
    }
    return result
  }

  // Closed polyline offset with miter joins; use tangent hints at curve endpoints for correct seam at corners.
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n]
    const curr = pts[i]
    const next = pts[(i + 1) % n]

    // Edge directions at this vertex: the curve tangent when it has one, else the direction to
    // the nearest distinct neighbouring sample (handles sitting on the point give no tangent).
    const dirTo = (step: 1 | -1): XY | null => {
      for (let k = 1; k < n; k++) {
        const q = pts[(i + step * k + n * k) % n]
        const d = step < 0 ? sub(curr, q) : sub(q, curr)
        const u = unit(d)
        if (u) return u
      }
      return null
    }
    const hIn = getTangentIn(i)
    const hOut = getTangentOut(i)
    const ePrev = (hIn && unit(hIn)) || dirTo(-1)
    const eNext = (hOut && unit(hOut)) || dirTo(1)
    if (!ePrev || !eNext) {
      result.push(curr)
      continue
    }
    const n1 = unit(perpRight(ePrev))
    const n2 = unit(perpRight(eNext))
    if (!n1 || !n2) {
      result.push(curr)
      continue
    }

    const a1 = add(prev, mul(n1, o))
    const a2 = add(curr, mul(n1, o))
    const b1 = add(curr, mul(n2, o))
    const b2 = add(next, mul(n2, o))
    const ix = lineIntersection(a1, a2, b1, b2)
    if (ix) {
      result.push(ix)
    } else {
      const nn = unit(add(n1, n2)) ?? n1
      result.push(add(curr, mul(nn, o)))
    }
  }

  return result
}

type CornerMode = 'miter' | 'round' | 'bevel'

/**
 * Like offsetPolylineWithTangentHints but with per-vertex offset (in/out) and corner mode.
 */
/**
 * Offset point at a join whose two edges have normals n1 / n2 and offsets oIn / oOut, used
 * when the offset lines don't intersect (edges collinear): the average offset along the
 * averaged normal, or a plain offset on a hairpin turn. Never the sum of both offsets.
 */
function joinFallback(curr: XY, n1: XY, n2: XY, oIn: number, oOut: number): XY {
  const m = unit(add(n1, n2))
  if (!m) return add(curr, mul(n1, oIn))
  const o = (oIn + oOut) / 2
  const cos = Math.max(0.25, m.x * n1.x + m.y * n1.y)
  return add(curr, mul(m, o / cos))
}

function offsetPolylineWithTangentHintsPerSegment(
  pts: XY[],
  closed: boolean,
  getOffsetIn: (flatIndex: number) => number,
  getOffsetOut: (flatIndex: number) => number,
  getTangentIn: (flatIndex: number) => XY | null,
  getTangentOut: (flatIndex: number) => XY | null,
  cornerMode: CornerMode = 'miter'
): XY[] {
  if (pts.length < 2) return pts
  const n = pts.length
  const result: XY[] = []
  const winding = closed && n >= 3 ? polygonArea(pts) : 1
  const outwardSign = winding >= 0 ? 1 : -1
  const normalAt = (e: XY | null) => (e ? unit(perpRight(e)) : null)
  const ROUND_SEGMENTS = 8

  if (!closed) {
    for (let i = 0; i < n; i++) {
      const prev = pts[Math.max(0, i - 1)]
      const curr = pts[i]
      const next = pts[Math.min(n - 1, i + 1)]
      const oIn = getOffsetIn(i) * outwardSign
      const oOut = getOffsetOut(i) * outwardSign
      const e1 = getTangentIn(i) ?? sub(curr, prev)
      const e2 = getTangentOut(i) ?? sub(next, curr)
      const n1 = normalAt(unit(e1))
      const n2 = normalAt(unit(e2))
      if (i === 0 && n2) {
        result.push(add(curr, mul(n2, oOut)))
      } else if (i === n - 1 && n1) {
        result.push(add(curr, mul(n1, oIn)))
      } else if (n1 && n2) {
        result.push(joinFallback(curr, n1, n2, oIn, oOut))
      } else {
        result.push(curr)
      }
    }
    return result
  }

  for (let i = 0; i < n; i++) {
    const curr = pts[i]
    const oIn = getOffsetIn(i) * outwardSign
    const oOut = getOffsetOut(i) * outwardSign
    // Edge directions at this vertex: the curve tangent when it has one, else the direction to
    // the nearest distinct neighbouring sample (handles sitting on the point give no tangent).
    const dirTo = (step: 1 | -1): XY | null => {
      for (let k = 1; k < n; k++) {
        const q = pts[(i + step * k + n * k) % n]
        const d = step < 0 ? sub(curr, q) : sub(q, curr)
        const u = unit(d)
        if (u) return u
      }
      return null
    }
    const hIn = getTangentIn(i)
    const hOut = getTangentOut(i)
    const ePrev = (hIn && unit(hIn)) || dirTo(-1)
    const eNext = (hOut && unit(hOut)) || dirTo(1)
    if (!ePrev || !eNext) {
      result.push(curr)
      continue
    }
    const n1 = unit(perpRight(ePrev))
    const n2 = unit(perpRight(eNext))
    if (!n1 || !n2) {
      result.push(curr)
      continue
    }
    const p1 = add(curr, mul(n1, oIn))
    const p2 = add(curr, mul(n2, oOut))

    if (cornerMode === 'bevel') {
      result.push(p1, p2)
      continue
    }

    if (cornerMode === 'round') {
      const r = (Math.abs(oIn) + Math.abs(oOut)) / 2
      if (r < 1e-6) {
        result.push(p1)
        continue
      }
      const a1 = Math.atan2(p1.y - curr.y, p1.x - curr.x)
      let a2 = Math.atan2(p2.y - curr.y, p2.x - curr.x)
      const cross = ePrev.x * eNext.y - ePrev.y * eNext.x
      if (outwardSign > 0 && cross < 0) {
        if (a2 <= a1) a2 += 2 * Math.PI
      } else if (outwardSign > 0 && cross >= 0) {
        if (a2 >= a1) a2 -= 2 * Math.PI
      } else if (outwardSign < 0 && cross > 0) {
        if (a2 >= a1) a2 -= 2 * Math.PI
      } else if (outwardSign < 0 && cross <= 0) {
        if (a2 <= a1) a2 += 2 * Math.PI
      }
      result.push(p1)
      for (let k = 1; k < ROUND_SEGMENTS; k++) {
        const t = k / ROUND_SEGMENTS
        const angle = a1 + t * (a2 - a1)
        result.push({
          x: curr.x + r * Math.cos(angle),
          y: curr.y + r * Math.sin(angle),
        })
      }
      result.push(p2)
      continue
    }

    // Offset lines through p1 / p2 along the edge directions at this vertex (robust even when a
    // neighbouring sample coincides with the vertex).
    const ix = lineIntersection(p1, add(p1, ePrev), p2, add(p2, eNext))
    // Miter limit: nearly parallel edges can put the intersection far away (a spike).
    const limit = 4 * Math.max(Math.abs(oIn), Math.abs(oOut), 1e-6)
    if (ix && Math.hypot(ix.x - curr.x, ix.y - curr.y) <= limit) {
      result.push(ix)
    } else {
      result.push(joinFallback(curr, n1, n2, oIn, oOut))
    }
  }
  return result
}

/** Resolve effective seam allowance default and per-segment from piece (typed or legacy). */
export function getEffectiveSeamAllowance(piece: PatternPiece): {
  defaultMm: number
  perSegment: Record<number, number>
  cornerMode: 'miter' | 'round' | 'bevel'
} {
  const typed = piece.seamAllowance
  if (typed != null && Number.isFinite(typed.defaultMm)) {
    return {
      defaultMm: typed.defaultMm,
      perSegment: typed.perSegment ?? {},
      cornerMode: typed.cornerMode ?? 'miter',
    }
  }
  const defaultMm = typeof piece.seamAllowanceMm === 'number' ? piece.seamAllowanceMm : 0
  return {
    defaultMm,
    perSegment: piece.segmentSeamAllowances ?? {},
    cornerMode: 'miter',
  }
}

/**
 * Returns the seam allowance offset polyline for validation (self-intersection, collapse).
 * Returns null when piece has no seam allowance or offset cannot be computed.
 */
export function getSeamAllowanceOffsetPolyline(
  piece: PatternPiece,
  seamAllowanceMm?: number
): { pts: Array<{ x: number; y: number }>; closed: boolean } | null {
  const effective = getEffectiveSeamAllowance(piece)
  const defaultSa =
    typeof seamAllowanceMm === 'number' && Number.isFinite(seamAllowanceMm)
      ? seamAllowanceMm
      : effective.defaultMm
  if (!Number.isFinite(defaultSa) || defaultSa < 0) return null
  if (piece.points.length < 2) return null
  const { pts: flat, originalVertexAt } = flattenPointsForSeam(piece.points, piece.closed)
  if (flat.length < 2) return null
  const n = piece.points.length
  const segCount = piece.closed ? n : n - 1
  const segAllow = effective.perSegment
  const getOffsetForSegment = (segIdx: number) =>
    (segAllow[segIdx] != null ? Number(segAllow[segIdx]) : defaultSa)
  const getOffsetIn = (flatIdx: number) => {
    const ov = originalVertexAt[flatIdx]
    if (ov >= 0) return getOffsetForSegment((ov - 1 + n) % n)
    let j = flatIdx
    while (j >= 0 && originalVertexAt[j] < 0) j--
    const seg = j >= 0 ? originalVertexAt[j] : 0
    return getOffsetForSegment(seg)
  }
  const getOffsetOut = (flatIdx: number) => {
    const ov = originalVertexAt[flatIdx]
    if (ov >= 0) return getOffsetForSegment(ov < segCount ? ov : 0)
    let j = flatIdx
    while (j >= 0 && originalVertexAt[j] < 0) j--
    const seg = j >= 0 ? originalVertexAt[j] : 0
    return getOffsetForSegment(seg)
  }
  const maxOffset = Math.max(defaultSa, ...Object.values(segAllow).map(Number).filter(Number.isFinite))
  if (maxOffset <= 0) return null
  const { inTangent, outTangent } = pathVertexTangents(piece.points, piece.closed)
  const getTangentIn = (i: number) => {
    const ov = originalVertexAt[i]
    return ov >= 0 ? inTangent(ov) : null
  }
  const getTangentOut = (i: number) => {
    const ov = originalVertexAt[i]
    return ov >= 0 ? outTangent(ov) : null
  }
  const off = offsetPolylineWithTangentHintsPerSegment(
    flat,
    piece.closed,
    getOffsetIn,
    getOffsetOut,
    getTangentIn,
    getTangentOut,
    effective.cornerMode
  )
  if (off.length < 2) return null
  const trimmed = trimLocalLoops(off, piece.closed, maxOffset)
  // Darts: the cutting line stands up in a cap over each one (see darts.ts).
  const capped = piece.darts?.length ? applyDartCaps(piece, trimmed, piece.closed, getOffsetForSegment) : trimmed
  return { pts: capped, closed: piece.closed }
}

/**
 * Offsetting an inward curve tighter than the allowance (a back neckline near the shoulder, a
 * deep armhole) makes the offset line cross itself in a small "swallowtail". The cutting line
 * is the outer envelope, so cut each such loop at its crossing. Only short loops (less than
 * a few allowances of travel) are trimmed: a real self-overlap of the piece is left for the
 * pattern check to report.
 */
export function trimLocalLoops(pts: XY[], closed: boolean, offsetMm: number): XY[] {
  const maxTravel = Math.max(10, offsetMm * 6)
  // A swallowtail from sampling a tight curve is a sliver; a collapsing allowance (two walls of
  // a narrow notch crossing) encloses real area and is left for the pattern check to report.
  const maxArea = Math.max(1, offsetMm * offsetMm * 0.1)
  const loopArea = (p: XY[], i: number, j: number, hit: XY) => {
    const ring = [hit, ...p.slice(i + 1, j + 1)]
    let a = 0
    for (let k = 0; k < ring.length; k++) {
      const u = ring[k]
      const v = ring[(k + 1) % ring.length]
      a += u.x * v.y - v.x * u.y
    }
    return Math.abs(a) / 2
  }
  const out = pts.slice()
  const segX = (a: XY, b: XY, c: XY, d: XY): XY | null => {
    const r = { x: b.x - a.x, y: b.y - a.y }
    const q = { x: d.x - c.x, y: d.y - c.y }
    const den = r.x * q.y - r.y * q.x
    if (Math.abs(den) < 1e-12) return null
    const t = ((c.x - a.x) * q.y - (c.y - a.y) * q.x) / den
    const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den
    if (t <= 1e-9 || t >= 1 - 1e-9 || u <= 1e-9 || u >= 1 - 1e-9) return null
    return { x: a.x + r.x * t, y: a.y + r.y * t }
  }
  let changed = true
  let guard = 0
  while (changed && guard++ < 50) {
    changed = false
    const n = out.length
    outer: for (let i = 0; i < n - 1; i++) {
      let travel = 0
      for (let j = i + 2; j < n - 1 + (closed ? 1 : 0); j++) {
        travel += Math.hypot(out[j].x - out[j - 1].x, out[j].y - out[j - 1].y)
        if (travel > maxTravel) break
        if (closed && i === 0 && j === n - 1) break
        const hit = segX(out[i], out[i + 1], out[j], out[(j + 1) % n])
        if (hit && loopArea(out, i, j, hit) < maxArea) {
          // Replace the loop (points i+1..j) with the crossing point.
          out.splice(i + 1, j - i, hit)
          changed = true
          break outer
        }
      }
    }
  }
  return out
}

/**
 * Returns SVG path `d` for the seam allowance outline (offset by seam allowance and segment overrides). Units: mm.
 * Uses true Bezier tangents at curve-to-straight junctions; corner mode: miter, round, or bevel.
 */
export function pieceToSeamAllowancePathD(
  piece: PatternPiece,
  seamAllowanceMm?: number
): string {
  const result = getSeamAllowanceOffsetPolyline(piece, seamAllowanceMm)
  if (!result || result.pts.length < 2) return ''
  const first = result.pts[0]
  let d = `M ${first.x} ${first.y}`
  for (let i = 1; i < result.pts.length; i++) d += ` L ${result.pts[i].x} ${result.pts[i].y}`
  if (result.closed) d += ' Z'
  return d
}

/**
 * Applies grading deltas for the given size to a piece; returns base piece unchanged for baseSize. Coordinates in mm.
 */
export function applyGradingToPiece(
  piece: PatternPiece,
  grading: GradingTable,
  sizeName: string
): PatternPiece {
  if (sizeName === grading.baseSize) return piece
  const deltas: PointGradingDeltas | undefined = grading.deltas[sizeName]
  const deltaFor = (id: string) => {
    const rule = computeBoundRulesDeltaMm(grading, id, sizeName)
    const manual = deltas?.[id] ?? null
    return { dx: rule.dx + (manual?.dx ?? 0), dy: rule.dy + (manual?.dy ?? 0) }
  }
  // A graded point carries its curve handles with it; leaving them behind would kink every curve.
  const movePoint = <T extends PathPoint>(pt: T): T => {
    const { dx, dy } = deltaFor(pt.id)
    if (!dx && !dy) return pt
    const moved = { ...pt, x: pt.x + dx, y: pt.y + dy }
    if (pt.curve) {
      moved.curve = {
        in: { x: pt.curve.in.x + dx, y: pt.curve.in.y + dy },
        out: { x: pt.curve.out.x + dx, y: pt.curve.out.y + dy },
      }
    }
    return moved
  }
  const graded: PatternPiece = { ...piece, points: piece.points.map(movePoint) }
  if (piece.internalPaths) graded.internalPaths = piece.internalPaths.map((path) => path.map(movePoint))
  if (piece.pieceAnnotations) {
    graded.pieceAnnotations = piece.pieceAnnotations.map((a) => {
      const { dx, dy } = deltaFor(a.id)
      return dx || dy ? { ...a, x: a.x + dx, y: a.y + dy } : a
    })
  }

  const saDelta = computeSeamAllowanceDeltaMm(grading, piece.id, sizeName)
  if (saDelta !== 0) {
    if (graded.seamAllowance) {
      graded.seamAllowance = { ...graded.seamAllowance, defaultMm: graded.seamAllowance.defaultMm + saDelta }
    } else if (typeof graded.seamAllowanceMm === 'number') {
      graded.seamAllowanceMm = graded.seamAllowanceMm + saDelta
    }
  }

  return graded
}

/** Bounding box of a piece (points, curve handles, arcs) in mm. */
export function getBounds(piece: PatternPiece): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const n = piece.points.length
  const segCount = piece.closed ? n : n - 1
  for (const p of piece.points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
    if (p.curve) {
      minX = Math.min(minX, p.curve.in.x, p.curve.out.x)
      minY = Math.min(minY, p.curve.in.y, p.curve.out.y)
      maxX = Math.max(maxX, p.curve.in.x, p.curve.out.x)
      maxY = Math.max(maxY, p.curve.in.y, p.curve.out.y)
    }
  }
  for (let i = 0; i < segCount; i++) {
    const a = piece.points[i]
    const b = piece.points[(i + 1) % n]
    if (a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0) {
      const center = arcCenter({ x: a.x, y: a.y }, { x: b.x, y: b.y }, a.arc.radius, a.arc.sweep)
      if (center) {
        minX = Math.min(minX, center.x - a.arc.radius)
        maxX = Math.max(maxX, center.x + a.arc.radius)
        minY = Math.min(minY, center.y - a.arc.radius)
        maxY = Math.max(maxY, center.y + a.arc.radius)
      }
    }
  }
  return { minX, minY, maxX: maxX === -Infinity ? 0 : maxX, maxY: maxY === -Infinity ? 0 : maxY }
}

/** Combined bounding box of all pieces in mm. */
export function getBoundsForPieces(pieces: PatternPiece[]): { minX: number; minY: number; maxX: number; maxY: number } {
  if (pieces.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const piece of pieces) {
    const b = getBounds(piece)
    minX = Math.min(minX, b.minX)
    minY = Math.min(minY, b.minY)
    maxX = Math.max(maxX, b.maxX)
    maxY = Math.max(maxY, b.maxY)
  }
  return { minX, minY, maxX, maxY }
}

/** Returns true if the piece boundary (flattened) self-intersects. */
export function checkBoundarySelfIntersection(piece: PatternPiece): boolean {
  if (piece.points.length < 3) return false
  const flat = flattenPoints(piece.points, piece.closed, 24)
  return checkPolylineSelfIntersection(flat, piece.closed)
}

/** Returns true if a polyline (array of points) self-intersects. Used for boundary and seam-allowance validation. */
export function checkPolylineSelfIntersection(
  pts: Array<{ x: number; y: number }>,
  closed: boolean
): boolean {
  const n = pts.length
  if (n < 3) return false
  for (let i = 0; i < n; i++) {
    const a1 = pts[i]
    const a2 = pts[(i + 1) % n]
    for (let j = i + 2; j < n; j++) {
      if (closed && i === 0 && j === n - 1) continue
      const b1 = pts[j]
      const b2 = pts[(j + 1) % n]
      if (segmentSegmentIntersect(a1, a2, b1, b2)) return true
    }
  }
  return false
}

/** Returns true if any piece has closed === false (open boundary). */
export function hasOpenBoundaries(pieces: PatternPiece[]): boolean {
  return pieces.some((p) => !p.closed && p.points.length > 0)
}

/**
 * Blend two pieces by interpolating points by index. P_result = P_A + t * (P_B - P_A).
 * Curve handles are interpolated when both points have curves.
 * Pieces must have the same number of points; otherwise returns pieceA.
 */
export function blendPieces(
  pieceA: PatternPiece,
  pieceB: PatternPiece,
  t: number
): PatternPiece {
  const n = pieceA.points.length
  if (pieceB.points.length !== n || n === 0) return pieceA
  const tt = Math.max(0, Math.min(1, t))
  return {
    ...pieceA,
    points: pieceA.points.map((pa, i) => {
      const pb = pieceB.points[i]
      const x = pa.x + tt * (pb.x - pa.x)
      const y = pa.y + tt * (pb.y - pa.y)
      const curve =
        pa.curve && pb.curve
          ? {
              in: {
                x: pa.curve.in.x + tt * (pb.curve.in.x - pa.curve.in.x),
                y: pa.curve.in.y + tt * (pb.curve.in.y - pa.curve.in.y),
              },
              out: {
                x: pa.curve.out.x + tt * (pb.curve.out.x - pa.curve.out.x),
                y: pa.curve.out.y + tt * (pb.curve.out.y - pa.curve.out.y),
              },
            }
          : pa.curve
      return { ...pa, x, y, curve }
    }),
  }
}

const CUBIC_LENGTH_SAMPLES = 32

/** Arc length of one segment (line, arc, or cubic) in mm. */
function segmentLengthMm(points: PathPoint[], closed: boolean, segmentIndex: number): number {
  const n = points.length
  const segCount = closed ? n : n - 1
  if (segmentIndex < 0 || segmentIndex >= segCount) return 0
  const a = points[segmentIndex]
  const b = points[(segmentIndex + 1) % n]
  const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
  if (useArc && a.arc) {
    return arcLengthMm({ x: a.x, y: a.y }, { x: b.x, y: b.y }, a.arc.radius, a.arc.sweep)
  }
  const useCurve = !!a.curve?.out && !!b.curve?.in
  if (useCurve && a.curve && b.curve) {
    const p0 = { x: a.x, y: a.y }
    const p1 = { x: a.curve.out.x, y: a.curve.out.y }
    const p2 = { x: b.curve.in.x, y: b.curve.in.y }
    const p3 = { x: b.x, y: b.y }
    let len = 0
    let prev = p0
    for (let s = 1; s <= CUBIC_LENGTH_SAMPLES; s++) {
      const t = s / CUBIC_LENGTH_SAMPLES
      const pt = cubicAt(p0, p1, p2, p3, t)
      len += Math.hypot(pt.x - prev.x, pt.y - prev.y)
      prev = pt
    }
    return len
  }
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/**
 * Total path length (mm) through consecutive segments from startSeg/startT to endSeg/endT.
 * startT/endT in [0,1] along segment.
 */
export function pathLengthBetween(
  piece: PatternPiece,
  startSeg: number,
  startT: number,
  endSeg: number,
  endT: number
): number {
  const { points, closed } = piece
  const n = points.length
  const segCount = closed ? n : n - 1
  if (startSeg < 0 || endSeg < 0 || startSeg >= segCount || endSeg >= segCount) return 0
  const st = Math.max(0, Math.min(1, startT))
  const et = Math.max(0, Math.min(1, endT))
  if (startSeg === endSeg) {
    const full = segmentLengthMm(points, closed, startSeg)
    return Math.abs(et - st) * full
  }
  let total = 0
  let seg = startSeg
  const step = startSeg <= endSeg ? 1 : -1
  while (seg !== endSeg) {
    const full = segmentLengthMm(points, closed, seg)
    if (seg === startSeg) total += (1 - st) * full
    else total += full
    seg = (seg + step + segCount) % segCount
  }
  const fullEnd = segmentLengthMm(points, closed, endSeg)
  total += et * fullEnd
  return total
}

/**
 * Path length (mm) along piece through consecutive points by id order.
 * Sums segment lengths from pointIds[k] to pointIds[k+1] along the path.
 */
export function pathLengthThroughPointIds(piece: PatternPiece, pointIds: string[]): number {
  if (pointIds.length < 2) return 0
  const pts = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const idToIndex = new Map(pts.map((p, i) => [p.id, i]))
  let total = 0
  for (let k = 0; k < pointIds.length - 1; k++) {
    const i = idToIndex.get(pointIds[k])
    const j = idToIndex.get(pointIds[k + 1])
    if (i == null || j == null) continue
    if (i === j) continue
    if (i < j) {
      for (let seg = i; seg < j && seg < segCount; seg++) total += segmentLengthMm(pts, piece.closed, seg)
    } else {
      if (piece.closed) {
        for (let seg = i; seg < segCount; seg++) total += segmentLengthMm(pts, piece.closed, seg)
        for (let seg = 0; seg < j; seg++) total += segmentLengthMm(pts, piece.closed, seg)
      }
    }
  }
  return total
}

/** Length of one segment in mm (line, arc, or curve). */
export function getSegmentLengthMm(piece: PatternPiece, segmentIndex: number): number {
  return pathLengthBetween(piece, segmentIndex, 0, segmentIndex, 1)
}

/** Radius of segment in mm if segment is an arc; null otherwise. */
export function getSegmentRadiusMm(piece: PatternPiece, segmentIndex: number): number | null {
  const n = piece.points.length
  const segCount = piece.closed ? n : n - 1
  if (segmentIndex < 0 || segmentIndex >= segCount) return null
  const a = piece.points[segmentIndex]
  if (!a.arc || !Number.isFinite(a.arc.radius) || a.arc.radius <= 0) return null
  return a.arc.radius
}

/** Piece area in mm² (closed boundary only; uses flattened polygon). */
export function getPieceAreaMm(piece: PatternPiece): number {
  if (!piece.closed || piece.points.length < 3) return 0
  const flat = flattenPoints(piece.points, true, 24)
  return Math.abs(polygonArea(flat))
}

/** Angle at vertex (between prev->point and point->next) in degrees. */
export function angleAtPointDeg(points: PathPoint[], closed: boolean, index: number): number | null {
  const n = points.length
  if (n < 2) return null
  const prevIdx = index === 0 ? (closed ? n - 1 : -1) : index - 1
  const nextIdx = index === n - 1 ? (closed ? 0 : -1) : index + 1
  if (prevIdx < 0 || nextIdx < 0) return null
  const a = points[prevIdx]
  const b = points[index]
  const c = points[nextIdx]
  const v1 = { x: b.x - a.x, y: b.y - a.y }
  const v2 = { x: c.x - b.x, y: c.y - b.y }
  const len1 = Math.hypot(v1.x, v1.y)
  const len2 = Math.hypot(v2.x, v2.y)
  if (len1 < 1e-9 || len2 < 1e-9) return null
  const dot = v1.x * v2.x + v1.y * v2.y
  const det = v1.x * v2.y - v1.y * v2.x
  const rad = Math.atan2(det, dot)
  return (180 * Math.abs(rad)) / Math.PI
}

/**
 * Join two adjacent line segments by removing the vertex at pointIndex.
 * Only allowed when both segments are straight lines (no curve/arc). Returns updated piece or same if invalid.
 */
export function joinSegments(piece: PatternPiece, pointIndex: number): PatternPiece {
  const n = piece.points.length
  if (n < 3 || pointIndex < 0 || pointIndex >= n) return piece
  const prevIdx = pointIndex === 0 ? (piece.closed ? n - 1 : -1) : pointIndex - 1
  const nextIdx = pointIndex === n - 1 ? (piece.closed ? 0 : -1) : pointIndex + 1
  if (prevIdx < 0 || nextIdx < 0) return piece
  const prev = piece.points[prevIdx]
  const curr = piece.points[pointIndex]
  const next = piece.points[nextIdx]
  const prevIsLine = !prev.curve?.out && !curr.curve?.in && !prev.arc
  const nextIsLine = !curr.curve?.out && !next.curve?.in && !curr.arc
  if (!prevIsLine || !nextIsLine) return piece
  const removedId = curr.id
  const newPoints = piece.points.filter((_, i) => i !== pointIndex)
  const newNotches = (piece.notches ?? []).filter((no) => no.pointId !== removedId)
  return {
    ...piece,
    points: newPoints,
    notches: newNotches,
  }
}

/**
 * Convert the segment starting at segmentIndex to a circular arc. Only applies to line segments.
 * Returns updated piece.
 */
export function setSegmentAsArc(
  piece: PatternPiece,
  segmentIndex: number,
  radiusMm: number,
  sweep: 'cw' | 'ccw'
): PatternPiece {
  const n = piece.points.length
  const segCount = piece.closed ? n : n - 1
  if (segmentIndex < 0 || segmentIndex >= segCount || !Number.isFinite(radiusMm) || radiusMm <= 0) return piece
  const a = piece.points[segmentIndex]
  const b = piece.points[(segmentIndex + 1) % n]
  if (a.curve?.out && (piece.points[(segmentIndex + 1) % n] as PathPoint).curve?.in) return piece
  const chord = Math.hypot(b.x - a.x, b.y - a.y)
  if (chord > 2 * radiusMm) return piece
  return {
    ...piece,
    points: piece.points.map((pt, i) =>
      i === segmentIndex ? { ...pt, curve: undefined, arc: { radius: radiusMm, sweep } } : pt
    ),
  }
}

/**
 * Convert the segment at segmentIndex to a straight line (clear arc and curve).
 * Returns updated piece.
 */
export function setSegmentAsLine(piece: PatternPiece, segmentIndex: number): PatternPiece {
  const n = piece.points.length
  const segCount = piece.closed ? n : n - 1
  if (segmentIndex < 0 || segmentIndex >= segCount) return piece
  return {
    ...piece,
    points: piece.points.map((pt, i) =>
      i === segmentIndex ? { ...pt, curve: undefined, arc: undefined } : pt
    ),
  }
}

/**
 * Set segment length by moving the segment end point (line segment only; curve/arc unchanged).
 * Returns updated piece.
 */
export function setSegmentLengthMm(
  piece: PatternPiece,
  segmentIndex: number,
  lengthMm: number
): PatternPiece {
  const n = piece.points.length
  const segCount = piece.closed ? n : n - 1
  if (segmentIndex < 0 || segmentIndex >= segCount || !Number.isFinite(lengthMm) || lengthMm < 0) return piece
  const a = piece.points[segmentIndex]
  const b = piece.points[(segmentIndex + 1) % n]
  const useCurve = !!a.curve?.out && !!b.curve?.in
  const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
  if (useCurve || useArc) return piece
  const dx = b.x - a.x
  const dy = b.y - a.y
  const curLen = Math.hypot(dx, dy)
  if (curLen < 1e-9) return piece
  const scale = lengthMm / curLen
  const newX = a.x + dx * scale
  const newY = a.y + dy * scale
  return {
    ...piece,
    points: piece.points.map((pt, i) =>
      i === (segmentIndex + 1) % n ? { ...pt, x: newX, y: newY } : pt
    ),
  }
}

/**
 * Set angle at vertex by rotating the outgoing segment. Returns updated piece.
 */
export function setAngleAtVertexDeg(
  piece: PatternPiece,
  pointIndex: number,
  angleDeg: number
): PatternPiece {
  const n = piece.points.length
  if (pointIndex < 0 || pointIndex >= n || n < 2) return piece
  const prevIdx = pointIndex === 0 ? (piece.closed ? n - 1 : -1) : pointIndex - 1
  const nextIdx = pointIndex === n - 1 ? (piece.closed ? 0 : -1) : pointIndex + 1
  if (prevIdx < 0 || nextIdx < 0) return piece
  const curr = piece.points[pointIndex]
  const next = piece.points[nextIdx]
  const prev = piece.points[prevIdx]
  const inVec = { x: curr.x - prev.x, y: curr.y - prev.y }
  const inLen = Math.hypot(inVec.x, inVec.y)
  if (inLen < 1e-9) return piece
  const angleRad = (angleDeg * Math.PI) / 180
  const cos = Math.cos(angleRad)
  const sin = Math.sin(angleRad)
  const inNorm = { x: inVec.x / inLen, y: inVec.y / inLen }
  const outLen = Math.hypot(next.x - curr.x, next.y - curr.y)
  if (outLen < 1e-9) return piece
  const newOutX = (inNorm.x * cos - inNorm.y * sin) * outLen
  const newOutY = (inNorm.x * sin + inNorm.y * cos) * outLen
  const newNextX = curr.x + newOutX
  const newNextY = curr.y + newOutY
  return {
    ...piece,
    points: piece.points.map((pt, i) =>
      i === nextIdx ? { ...pt, x: newNextX, y: newNextY } : pt
    ),
  }
}

/**
 * Find t in [0,1] such that arc length from segment start to t equals lengthMm.
 * Returns t or 1 if lengthMm >= segment length.
 */
export function arcLengthToT(piece: PatternPiece, segmentIndex: number, lengthMm: number): number {
  const total = segmentLengthMm(piece.points, piece.closed, segmentIndex)
  if (total <= 0 || lengthMm <= 0) return 0
  if (lengthMm >= total) return 1
  const pts = piece.points
  const n = pts.length
  const a = pts[segmentIndex]
  const b = pts[(segmentIndex + 1) % n]
  const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
  if (useArc && a.arc) {
    return lengthMm / total
  }
  const useCurve = !!a.curve?.out && !!b.curve?.in
  if (!useCurve || !a.curve || !b.curve) {
    return lengthMm / total
  }
  const p0 = { x: a.x, y: a.y }
  const p1 = { x: a.curve.out.x, y: a.curve.out.y }
  const p2 = { x: b.curve.in.x, y: b.curve.in.y }
  const p3 = { x: b.x, y: b.y }
  let acc = 0
  let prev = p0
  for (let s = 1; s <= CUBIC_LENGTH_SAMPLES; s++) {
    const t = s / CUBIC_LENGTH_SAMPLES
    const pt = cubicAt(p0, p1, p2, p3, t)
    const segLen = Math.hypot(pt.x - prev.x, pt.y - prev.y)
    if (acc + segLen >= lengthMm) {
      const frac = (lengthMm - acc) / segLen
      return (s - 1 + frac) / CUBIC_LENGTH_SAMPLES
    }
    acc += segLen
    prev = pt
  }
  return 1
}

/**
 * Scale piece along one axis (H or V) by factor. Origin defaults to piece center.
 * factor < 1 = reduction (e.g. 0.9 = 10% stretch reduction).
 */
export function scalePieceAlongAxis(
  piece: PatternPiece,
  axis: 'H' | 'V',
  factor: number,
  origin?: { x: number; y: number }
): PatternPiece {
  const pts = piece.points
  if (pts.length === 0) return piece
  const b = getBounds(piece)
  const cx = (b.minX + b.maxX) / 2
  const cy = (b.minY + b.maxY) / 2
  const ox = origin?.x ?? cx
  const oy = origin?.y ?? cy
  const scaleX = axis === 'H' ? factor : 1
  const scaleY = axis === 'V' ? factor : 1
  return {
    ...piece,
    points: pts.map((pt) => {
      const x = ox + (pt.x - ox) * scaleX
      const y = oy + (pt.y - oy) * scaleY
      const curve = pt.curve
        ? {
            in: { x: ox + (pt.curve.in.x - ox) * scaleX, y: oy + (pt.curve.in.y - oy) * scaleY },
            out: { x: ox + (pt.curve.out.x - ox) * scaleX, y: oy + (pt.curve.out.y - oy) * scaleY },
          }
        : undefined
      return { ...pt, x, y, curve }
    }),
    grainLine: piece.grainLine
      ? {
          from: {
            x: ox + (piece.grainLine.from.x - ox) * scaleX,
            y: oy + (piece.grainLine.from.y - oy) * scaleY,
          },
          to: {
            x: ox + (piece.grainLine.to.x - ox) * scaleX,
            y: oy + (piece.grainLine.to.y - oy) * scaleY,
          },
        }
      : piece.grainLine,
  }
}

/**
 * Mirror a piece across a horizontal ('h', flips x) or vertical ('v', flips y)
 * axis through the piece's bounding-box center — points, curve control points,
 * grainline, and notch side (left/right swap, since mirroring reverses which
 * side of the seam a notch sits on) all flip together.
 */
export function mirrorPiece(piece: PatternPiece, axis: 'h' | 'v'): PatternPiece {
  const pts = piece.points
  if (pts.length === 0) return piece
  const b = getBounds(piece)
  const cx = (b.minX + b.maxX) / 2
  const cy = (b.minY + b.maxY) / 2
  const flip = (p: XY): XY => (axis === 'h' ? { x: 2 * cx - p.x, y: p.y } : { x: p.x, y: 2 * cy - p.y })
  return {
    ...piece,
    points: pts.map((pt) => {
      const p = flip({ x: pt.x, y: pt.y })
      const curve = pt.curve ? { in: flip(pt.curve.in), out: flip(pt.curve.out) } : undefined
      return { ...pt, x: p.x, y: p.y, curve }
    }),
    grainLine: piece.grainLine ? { from: flip(piece.grainLine.from), to: flip(piece.grainLine.to) } : piece.grainLine,
    // Mirroring reverses the outline's winding, so "inward" swaps sides for notches and darts.
    notches: (piece.notches ?? []).map((n) => ({ ...n, side: n.side === 'left' ? 'right' : 'left' })),
    darts: piece.darts?.map((d) => ({ ...d, side: d.side === 'left' ? 'right' : 'left' })),
    internalPaths: piece.internalPaths?.map((path) =>
      path.map((pt) => {
        const p = flip({ x: pt.x, y: pt.y })
        const curve = pt.curve ? { in: flip(pt.curve.in), out: flip(pt.curve.out) } : undefined
        return { ...pt, x: p.x, y: p.y, curve }
      })
    ),
    pieceAnnotations: piece.pieceAnnotations?.map((a) => ({ ...a, ...flip({ x: a.x, y: a.y }) })),
  }
}

/**
 * Reposition a dart's boundary anchor by rotating it around an existing pivot
 * point to face a new target point, then snapping the rotated position onto
 * the nearest point of the piece boundary. Width, length, and side are kept
 * as authored — for a simple, consistently-wound piece (the normal case),
 * which side of a segment's tangent points into the piece interior doesn't
 * depend on where along the boundary you are, so `side` stays correct.
 *
 * This is a v1 "reposition the dart" operation, not the textbook "close one
 * dart, open another" transfer: darts are a decorative overlay in this data
 * model (see `pieceRendering.ts`'s `dartWedge`) rather than part of the piece
 * boundary, so the silhouette is unchanged by design — see the dart rotation
 * item in the project plan for the full rationale.
 */
export function rotateDart(
  piece: PatternPiece,
  dartId: string,
  pivotPointId: string,
  targetPointId: string
): PatternPiece {
  const darts = piece.darts ?? []
  const dart = darts.find((d) => d.id === dartId)
  if (!dart) return piece
  const pts = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const anchorSegIndex = pts.findIndex((p) => p.id === dart.pointId)
  if (anchorSegIndex < 0 || anchorSegIndex >= segCount) return piece
  const a0 = pts[anchorSegIndex]
  const b0 = pts[(anchorSegIndex + 1) % n]
  const currentAnchor = pointAtSegmentT(a0, b0, Math.max(0, Math.min(1, dart.t)))

  const pivot = pts.find((p) => p.id === pivotPointId)
  const target = pts.find((p) => p.id === targetPointId)
  if (!pivot || !target) return piece

  const angleFrom = Math.atan2(currentAnchor.y - pivot.y, currentAnchor.x - pivot.x)
  const angleTo = Math.atan2(target.y - pivot.y, target.x - pivot.x)
  const delta = angleTo - angleFrom
  const cos = Math.cos(delta)
  const sin = Math.sin(delta)
  const dx = currentAnchor.x - pivot.x
  const dy = currentAnchor.y - pivot.y
  const rotated: XY = { x: pivot.x + dx * cos - dy * sin, y: pivot.y + dx * sin + dy * cos }

  // Snap onto the nearest point of the boundary, sampling each segment with
  // pointAtSegmentT so curved/arc segments resolve the same way the dart's
  // own rendering does (rather than approximating every segment as a line).
  let best: { pointId: string; t: number; distSq: number } | null = null
  const samplesPerSegment = 50
  for (let s = 0; s < segCount; s++) {
    const sa = pts[s]
    const sb = pts[(s + 1) % n]
    for (let k = 0; k <= samplesPerSegment; k++) {
      const t = k / samplesPerSegment
      const p = pointAtSegmentT(sa, sb, t)
      const distSq = (p.x - rotated.x) ** 2 + (p.y - rotated.y) ** 2
      if (!best || distSq < best.distSq) best = { pointId: sa.id, t, distSq }
    }
  }
  if (!best) return piece

  return {
    ...piece,
    darts: darts.map((d) => (d.id === dartId ? { ...d, pointId: best!.pointId, t: best!.t } : d)),
  }
}

/** Emit SVG arc command from a to b (radius, sweep). largeArc: 1 if angle >= 180. */
function svgArcCommand(a: XY, b: XY, r: number, sweep: 'cw' | 'ccw'): string {
  const center = arcCenter(a, b, r, sweep)
  if (!center || !Number.isFinite(r)) return ` L ${b.x} ${b.y}`
  const angleStart = Math.atan2(a.y - center.y, a.x - center.x)
  const angleEnd = Math.atan2(b.y - center.y, b.x - center.x)
  let span = angleEnd - angleStart
  if (sweep === 'cw' && span > 0) span -= 2 * Math.PI
  if (sweep === 'ccw' && span < 0) span += 2 * Math.PI
  const largeArc = Math.abs(span) >= Math.PI ? 1 : 0
  const sweepFlag = sweep === 'cw' ? 1 : 0
  return ` A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${b.x} ${b.y}`
}

/** Builds SVG path `d` from points (M/L/C/A/Z). Coordinates in mm. */
export function pieceToSvgPathData(points: PathPoint[], closed: boolean): string {
  if (points.length === 0) return ''
  const first = points[0]
  let d = `M ${first.x} ${first.y}`
  const n = points.length
  const segCount = closed ? n : n - 1
  for (let i = 0; i < segCount; i++) {
    const prev = points[i]
    const curr = points[(i + 1) % n]
    const useArc = prev.arc && Number.isFinite(prev.arc.radius) && prev.arc.radius > 0
    if (useArc && prev.arc) {
      d += svgArcCommand({ x: prev.x, y: prev.y }, { x: curr.x, y: curr.y }, prev.arc.radius, prev.arc.sweep)
    } else {
      const useCurve = prev.curve?.out != null && curr.curve?.in != null
      if (useCurve && prev.curve && curr.curve) {
        d += ` C ${prev.curve.out.x} ${prev.curve.out.y} ${curr.curve.in.x} ${curr.curve.in.y} ${curr.x} ${curr.y}`
      } else {
        d += ` L ${curr.x} ${curr.y}`
      }
    }
  }
  if (closed && n > 1) d += ' Z'
  return d
}

/** Returns a standalone SVG string for one piece (path + optional seam allowance path). Units: mm. */
export function pieceToSvgString(piece: PatternPiece): string {
  const d = pieceToSvgPathData(piece.points, piece.closed)
  const sa = getEffectiveSeamAllowance(piece).defaultMm
  const saD = pieceToSeamAllowancePathD(piece, sa)
  const baseBounds = getBounds(piece)
  let minX = baseBounds.minX
  let minY = baseBounds.minY
  let maxX = baseBounds.maxX
  let maxY = baseBounds.maxY
  if (saD && sa > 0) {
    const flat = flattenPoints(piece.points, piece.closed)
    const off = offsetPolyline(flat, piece.closed, sa)
    for (const p of off) {
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    }
  }
  const w = maxX - minX + 20
  const h = maxY - minY + 20
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX - 10} ${minY - 10} ${w} ${h}" width="${w}" height="${h}">
  <path d="${d}" fill="none" stroke="#000" stroke-width="1.5"/>
  ${saD ? `<path d="${saD}" fill="none" stroke="#DC2626" stroke-width="1" stroke-dasharray="6 4"/>` : ''}
</svg>`
}

/**
 * A good spot for a piece's label: the point deepest inside the outline (roughly the "pole of
 * inaccessibility"), so labels on curved or hollow pieces (flounces, facings) don't land in the
 * hole or on an edge. Falls back to the bounding-box centre.
 */
export function interiorLabelPoint(
  piece: PatternPiece,
  /** Lines inside the piece the label should also keep away from (dart legs, the grainline). */
  avoid: Array<[XY, XY]> = []
): { x: number; y: number } {
  const b = getBounds(piece)
  const center = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
  if (!piece.closed || piece.points.length < 3) return center
  const poly = flattenPoints(piece.points, true)
  if (poly.length < 3) return center
  const inside = (x: number, y: number) => {
    let c = false
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]
      const d = poly[j]
      if (a.y > y !== d.y > y && x < ((d.x - a.x) * (y - a.y)) / (d.y - a.y) + a.x) c = !c
    }
    return c
  }
  const segDist = (x: number, y: number, a: XY, d: XY) => {
    const dx = d.x - a.x
    const dy = d.y - a.y
    const l2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2))
    return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy))
  }
  const edgeDist = (x: number, y: number) => {
    let m = Infinity
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) m = Math.min(m, segDist(x, y, poly[j], poly[i]))
    for (const [a, d] of avoid) m = Math.min(m, segDist(x, y, a, d))
    return m
  }
  if (inside(center.x, center.y) && edgeDist(center.x, center.y) > Math.min(b.maxX - b.minX, b.maxY - b.minY) * 0.2) return center
  let best = center
  let bestD = inside(center.x, center.y) ? edgeDist(center.x, center.y) : -1
  const N = 16
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const x = b.minX + ((b.maxX - b.minX) * i) / N
      const y = b.minY + ((b.maxY - b.minY) * j) / N
      if (!inside(x, y)) continue
      // Prefer spots near the middle when depths are similar.
      const d = edgeDist(x, y) - 0.05 * Math.hypot(x - center.x, y - center.y)
      if (d > bestD) [best, bestD] = [{ x, y }, d]
    }
  }
  return best
}

/** Whether (x, y) lies inside a closed piece's outline, or within `tolMm` of its edge. */
export function pieceHitTest(piece: PatternPiece, x: number, y: number, tolMm = 0): boolean {
  if (piece.points.length < 2) return false
  const poly = flattenPoints(piece.points, piece.closed)
  if (piece.closed && poly.length >= 3) {
    let c = false
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]
      const d = poly[j]
      if (a.y > y !== d.y > y && x < ((d.x - a.x) * (y - a.y)) / (d.y - a.y) + a.x) c = !c
    }
    if (c) return true
  }
  if (tolMm <= 0) return false
  const segs = piece.closed ? poly.length : poly.length - 1
  for (let i = 0; i < segs; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2))
    if (Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)) <= tolMm) return true
  }
  return false
}

/**
 * Makes edge `segIdx` (from point a to point b) `scale` times as long, along its own shape: b and
 * both handles of this edge are scaled about a, and b's other handle moves with b. The edge
 * keeps its shape, so a curved edge's length along the curve scales exactly.
 */
export function scaleEdgeFromStart(points: PathPoint[], closed: boolean, segIdx: number, scale: number): PathPoint[] {
  const n = points.length
  const segs = closed ? n : n - 1
  if (segIdx < 0 || segIdx >= segs || !Number.isFinite(scale) || scale <= 0) return points
  const a = points[segIdx]
  const bi = (segIdx + 1) % n
  const b = points[bi]
  const about = (q: XY): XY => ({ x: a.x + (q.x - a.x) * scale, y: a.y + (q.y - a.y) * scale })
  const nb = about(b)
  const dx = nb.x - b.x
  const dy = nb.y - b.y
  return points.map((pt, k) => {
    if (k === bi) {
      const curve = pt.curve ? { in: about(pt.curve.in), out: { x: pt.curve.out.x + dx, y: pt.curve.out.y + dy } } : undefined
      return { ...pt, x: nb.x, y: nb.y, ...(curve ? { curve } : {}) }
    }
    if (k === segIdx && (pt.curve || pt.arc)) {
      return {
        ...pt,
        ...(pt.curve ? { curve: { in: pt.curve.in, out: about(pt.curve.out) } } : {}),
        ...(pt.arc ? { arc: { ...pt.arc, radius: pt.arc.radius * scale } } : {}),
      }
    }
    return pt
  })
}
