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
 * Like offsetPolylineWithTangentHints but with per-vertex offset (in/out) for per-segment seam allowance.
 */
function offsetPolylineWithTangentHintsPerSegment(
  pts: XY[],
  closed: boolean,
  getOffsetIn: (flatIndex: number) => number,
  getOffsetOut: (flatIndex: number) => number,
  getTangentIn: (flatIndex: number) => XY | null,
  getTangentOut: (flatIndex: number) => XY | null
): XY[] {
  if (pts.length < 2) return pts
  const n = pts.length
  const result: XY[] = []
  const winding = closed && n >= 3 ? polygonArea(pts) : 1
  const outwardSign = winding >= 0 ? 1 : -1
  const normalAt = (e: XY | null) => (e ? unit(perpRight(e)) : null)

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
        result.push(add(curr, add(mul(n1, oIn), mul(n2, oOut))))
      } else {
        result.push(curr)
      }
    }
    return result
  }

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n]
    const curr = pts[i]
    const next = pts[(i + 1) % n]
    const oIn = getOffsetIn(i) * outwardSign
    const oOut = getOffsetOut(i) * outwardSign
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
    const a1 = add(prev, mul(n1, oIn))
    const a2 = add(curr, mul(n1, oIn))
    const b1 = add(curr, mul(n2, oOut))
    const b2 = add(next, mul(n2, oOut))
    const ix = lineIntersection(a1, a2, b1, b2)
    if (ix) {
      result.push(ix)
    } else {
      result.push(add(curr, add(mul(n1, oIn), mul(n2, oOut))))
    }
  }
  return result
}

/**
 * Returns SVG path `d` for the seam allowance outline (offset by seamAllowanceMm and segment overrides). Units: mm.
 * Uses true Bezier tangents at curve-to-straight junctions so the seam stays smooth at curved corners.
 */
export function pieceToSeamAllowancePathD(
  piece: PatternPiece,
  seamAllowanceMm: number | undefined = piece.seamAllowanceMm
): string {
  const defaultSa = typeof seamAllowanceMm === 'number' ? seamAllowanceMm : 0
  if (!Number.isFinite(defaultSa) || defaultSa < 0) return ''
  if (piece.points.length < 2) return ''
  const { pts: flat, originalVertexAt } = flattenPointsForSeam(piece.points, piece.closed)
  if (flat.length < 2) return ''
  const n = piece.points.length
  const segCount = piece.closed ? n : n - 1
  const segAllow = piece.segmentSeamAllowances ?? {}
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
  if (maxOffset <= 0) return ''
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
    getTangentOut
  )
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

/** Arc length of one segment (line or cubic) in mm. */
function segmentLengthMm(points: PathPoint[], closed: boolean, segmentIndex: number): number {
  const n = points.length
  const segCount = closed ? n : n - 1
  if (segmentIndex < 0 || segmentIndex >= segCount) return 0
  const a = points[segmentIndex]
  const b = points[(segmentIndex + 1) % n]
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

/** Length of one segment in mm (line or curve). */
export function getSegmentLengthMm(piece: PatternPiece, segmentIndex: number): number {
  return pathLengthBetween(piece, segmentIndex, 0, segmentIndex, 1)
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
