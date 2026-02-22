import type { PatternPiece, PathPoint, GradingTable, PointGradingDeltas } from '../types/visual'
import { computeBoundRulesDeltaMm } from './gradingRules'

type XY = { x: number; y: number }

/**
 * Returns SVG path `d` for a piece (M/L/C/Z). All coordinates in mm.
 */
export function pieceToPathD(piece: PatternPiece): string {
  return pieceToSvgPathData(piece.points, piece.closed)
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

/** Cubic Bezier derivative at t (for tangent direction). */
function cubicTangentAt(p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY {
  const u = 1 - t
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  }
}

function polygonArea(pts: XY[]): number {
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

function flattenPoints(points: PathPoint[], closed: boolean, curveSegments = 14): XY[] {
  if (points.length === 0) return []
  const out: XY[] = []
  const n = points.length
  const segCount = closed ? n : n - 1
  for (let i = 0; i < segCount; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    if (i === 0) out.push({ x: a.x, y: a.y })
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
  return out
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

    const ePrev = unit(getTangentIn(i) ?? sub(curr, prev))
    const eNext = unit(getTangentOut(i) ?? sub(next, curr))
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

/**
 * Returns SVG path `d` for the seam allowance outline (offset by seamAllowanceMm). Units: mm.
 * Uses true Bezier tangents at curve-to-straight junctions so the seam stays smooth at curved corners.
 */
export function pieceToSeamAllowancePathD(
  piece: PatternPiece,
  seamAllowanceMm: number | undefined = piece.seamAllowanceMm
): string {
  const sa = typeof seamAllowanceMm === 'number' ? seamAllowanceMm : 0
  if (!Number.isFinite(sa) || sa <= 0) return ''
  if (piece.points.length < 2) return ''
  const { pts: flat, originalVertexAt } = flattenPointsForSeam(piece.points, piece.closed)
  if (flat.length < 2) return ''
  const { inTangent, outTangent } = pathVertexTangents(piece.points, piece.closed)
  const getTangentIn = (i: number) => {
    const ov = originalVertexAt[i]
    return ov >= 0 ? inTangent(ov) : null
  }
  const getTangentOut = (i: number) => {
    const ov = originalVertexAt[i]
    return ov >= 0 ? outTangent(ov) : null
  }
  const off = offsetPolylineWithTangentHints(flat, piece.closed, sa, getTangentIn, getTangentOut)
  if (off.length < 2) return ''
  const first = off[0]
  let d = `M ${first.x} ${first.y}`
  for (let i = 1; i < off.length; i++) d += ` L ${off[i].x} ${off[i].y}`
  if (piece.closed) d += ' Z'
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
  return {
    ...piece,
    points: piece.points.map((pt) => {
      const rule = computeBoundRulesDeltaMm(grading, pt.id, sizeName)
      const manual = deltas?.[pt.id] ?? null
      const dx = rule.dx + (manual?.dx ?? 0)
      const dy = rule.dy + (manual?.dy ?? 0)
      if (!dx && !dy) return pt
      return { ...pt, x: pt.x + dx, y: pt.y + dy }
    }),
  }
}

/** Bounding box of a piece (points and curve handles) in mm. */
export function getBounds(piece: PatternPiece): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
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

/** Builds SVG path `d` from points (M/L/C/Z). Coordinates in mm. */
export function pieceToSvgPathData(points: PathPoint[], closed: boolean): string {
  if (points.length === 0) return ''
  const first = points[0]
  let d = `M ${first.x} ${first.y}`
  const n = points.length
  for (let i = 1; i < n; i++) {
    const prev = points[i - 1]
    const curr = points[i]
    const useCurve =
      prev.curve?.out != null && curr.curve?.in != null
    if (useCurve && prev.curve && curr.curve) {
      d += ` C ${prev.curve.out.x} ${prev.curve.out.y} ${curr.curve.in.x} ${curr.curve.in.y} ${curr.x} ${curr.y}`
    } else {
      d += ` L ${curr.x} ${curr.y}`
    }
  }
  if (closed && n > 1) {
    const last = points[n - 1]
    const curr = points[0]
    const useCurve =
      last.curve?.out != null && curr.curve?.in != null
    if (useCurve && last.curve && curr.curve) {
      d += ` C ${last.curve.out.x} ${last.curve.out.y} ${curr.curve.in.x} ${curr.curve.in.y} ${curr.x} ${curr.y}`
    } else {
      d += ` L ${curr.x} ${curr.y}`
    }
    d += ' Z'
  }
  return d
}

/** Returns a standalone SVG string for one piece (path + optional seam allowance path). Units: mm. */
export function pieceToSvgString(piece: PatternPiece): string {
  const d = pieceToSvgPathData(piece.points, piece.closed)
  const sa = typeof piece.seamAllowanceMm === 'number' ? piece.seamAllowanceMm : 0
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
