/**
 * Closing darts in a facing. A facing on a darted edge (a skirt's waist, a bodice's waist) must
 * not keep the darts: the garment's darts are sewn closed before the facing goes on. Like a
 * pattern maker folding the dart out of the paper, the part of the facing beyond each dart is
 * swung about the dart's point until the dart's legs meet. Only darts longer than the facing is
 * wide can be closed this way (the inner edge has to cross both legs).
 */
import type { Dart, PathPoint, PatternPiece } from '../types/visual'
import { createPointId } from '../types/visual'
import { dartWedge } from './pieceRendering'

type XY = { x: number; y: number }

const lerp = (a: XY, b: XY, t: number): XY => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const r2 = (v: number) => Math.round(v * 100) / 100

function segEnds(piece: PatternPiece, i: number) {
  const n = piece.points.length
  return { a: piece.points[i], b: piece.points[(i + 1) % n] }
}

function isCurved(a: PathPoint, b: PathPoint) {
  return !!(a.curve && b.curve) && !a.arc
}

/** Point at parameter t of segment i (cubic or straight). */
export function pointOnSegment(piece: PatternPiece, i: number, t: number): XY {
  const { a, b } = segEnds(piece, i)
  if (!isCurved(a, b)) return lerp(a, b, t)
  const p1 = a.curve!.out
  const p2 = b.curve!.in
  const u = 1 - t
  return {
    x: u * u * u * a.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * b.y,
  }
}

/** Parameter of the point of segment i closest to p. */
export function closestT(piece: PatternPiece, i: number, p: XY): { t: number; dist: number } {
  let best = { t: 0, dist: Infinity }
  const N = 200
  for (let k = 0; k <= N; k++) {
    const t = k / N
    const q = pointOnSegment(piece, i, t)
    const d = Math.hypot(q.x - p.x, q.y - p.y)
    if (d < best.dist) best = { t, dist: d }
  }
  // Refine around the best sample.
  let lo = Math.max(0, best.t - 1 / N)
  let hi = Math.min(1, best.t + 1 / N)
  for (let it = 0; it < 30; it++) {
    const m1 = lo + (hi - lo) / 3
    const m2 = hi - (hi - lo) / 3
    const d1 = Math.hypot(pointOnSegment(piece, i, m1).x - p.x, pointOnSegment(piece, i, m1).y - p.y)
    const d2 = Math.hypot(pointOnSegment(piece, i, m2).x - p.x, pointOnSegment(piece, i, m2).y - p.y)
    if (d1 < d2) hi = m2
    else lo = m1
  }
  const t = (lo + hi) / 2
  const q = pointOnSegment(piece, i, t)
  return { t, dist: Math.hypot(q.x - p.x, q.y - p.y) }
}

/** Where the line p→q (as a segment) crosses segment i, as a parameter of segment i. */
export function crossingT(piece: PatternPiece, i: number, p: XY, q: XY): number | null {
  const N = 96
  let prev = pointOnSegment(piece, i, 0)
  for (let k = 1; k <= N; k++) {
    const t = k / N
    const cur = pointOnSegment(piece, i, t)
    const hit = intersect(prev, cur, p, q)
    if (hit) return (k - 1 + hit.s) / N
    prev = cur
  }
  return null
}

function intersect(a1: XY, a2: XY, b1: XY, b2: XY): { s: number; u: number } | null {
  const d = (a2.x - a1.x) * (b2.y - b1.y) - (a2.y - a1.y) * (b2.x - b1.x)
  if (Math.abs(d) < 1e-12) return null
  const s = ((b1.x - a1.x) * (b2.y - b1.y) - (b1.y - a1.y) * (b2.x - b1.x)) / d
  const u = ((b1.x - a1.x) * (a2.y - a1.y) - (b1.y - a1.y) * (a2.x - a1.x)) / d
  return s >= 0 && s <= 1 && u >= 0 && u <= 1 ? { s, u } : null
}

/** Remaps per-segment seam allowances when segment indices shift. */
function shiftSegments(per: Record<number, number> | undefined, fn: (i: number) => number | null): Record<number, number> {
  const out: Record<number, number> = {}
  for (const [k, v] of Object.entries(per ?? {})) {
    const j = fn(Number(k))
    if (j != null) out[j] = v
  }
  return out
}

/**
 * Splits segment i at parameter t: a new point is inserted at index i+1; the two halves keep the
 * segment's seam allowance and label, and notches move to the half they are on.
 */
export function splitSegment(piece: PatternPiece, i: number, t: number): PatternPiece {
  const n = piece.points.length
  const { a, b } = segEnds(piece, i)
  const pts: PathPoint[] = piece.points.map((p) => ({ ...p, curve: p.curve ? { in: { ...p.curve.in }, out: { ...p.curve.out } } : undefined }))
  const A = pts[i]
  const B = pts[(i + 1) % n]
  const mid: PathPoint = { id: createPointId(), x: 0, y: 0 }
  if (isCurved(a, b)) {
    const p0 = { x: a.x, y: a.y }
    const p1 = a.curve!.out
    const p2 = b.curve!.in
    const p3 = { x: b.x, y: b.y }
    const p01 = lerp(p0, p1, t)
    const p12 = lerp(p1, p2, t)
    const p23 = lerp(p2, p3, t)
    const p012 = lerp(p01, p12, t)
    const p123 = lerp(p12, p23, t)
    const m = lerp(p012, p123, t)
    A.curve!.out = p01
    B.curve!.in = p23
    Object.assign(mid, { x: m.x, y: m.y, curve: { in: p012, out: p123 } })
  } else {
    const m = lerp(a, b, t)
    Object.assign(mid, { x: m.x, y: m.y })
    if (A.curve || B.curve) mid.curve = { in: lerp(m, a, 1 / 3), out: lerp(m, b, 1 / 3) }
  }
  pts.splice(i + 1, 0, mid)

  const sa = piece.seamAllowance
  const shift = (k: number) => (k <= i ? k : k + 1)
  const per = shiftSegments(sa?.perSegment, shift)
  if (sa?.perSegment?.[i] != null) per[i + 1] = sa.perSegment[i]
  const notches = piece.notches.map((nt) => {
    if (nt.pointId !== a.id) return nt
    return nt.t <= t ? { ...nt, t: t > 0 ? nt.t / t : 0 } : { ...nt, pointId: mid.id, t: t < 1 ? (nt.t - t) / (1 - t) : 0 }
  })
  const edgeLabels = { ...(piece.edgeLabels ?? {}) }
  if (edgeLabels[a.id]) edgeLabels[mid.id] = edgeLabels[a.id]
  return {
    ...piece,
    points: pts,
    notches,
    edgeLabels,
    seamAllowance: sa ? { ...sa, perSegment: per } : sa,
  }
}

/**
 * Removes point i whose segment to point i+1 has shrunk to nothing: point i+1 takes over its
 * incoming handle, so segment i-1 now ends at point i+1 with the same shape.
 */
export function dropDegenerateSegment(piece: PatternPiece, i: number): PatternPiece {
  const n = piece.points.length
  const P = piece.points[i]
  const nextIdx = (i + 1) % n
  const Q = piece.points[nextIdx]
  const prev = piece.points[(i - 1 + n) % n]
  const merged: PathPoint = { ...Q }
  if (P.curve || Q.curve) {
    merged.curve = {
      in: P.curve ? { ...P.curve.in } : lerp(Q, prev, 1 / 3),
      out: Q.curve ? { ...Q.curve.out } : lerp(Q, piece.points[(nextIdx + 1) % n], 1 / 3),
    }
  }
  const pts = piece.points.map((p, k) => (k === nextIdx ? merged : p)).filter((_, k) => k !== i)
  const sa = piece.seamAllowance
  const per = shiftSegments(sa?.perSegment, (k) => (k === i ? null : k < i ? k : k - 1))
  const notches = piece.notches.filter((nt) => nt.pointId !== P.id)
  const edgeLabels = { ...(piece.edgeLabels ?? {}) }
  delete edgeLabels[P.id]
  return { ...piece, points: pts, notches, edgeLabels, seamAllowance: sa ? { ...sa, perSegment: per } : sa }
}

function rotateAbout(p: XY, c: XY, cos: number, sin: number): XY {
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: r2(c.x + dx * cos - dy * sin), y: r2(c.y + dx * sin + dy * cos) }
}

/**
 * Closes `darts` (given on the facing's outer edge, in the facing's coordinates) in a facing
 * whose first `outerCount` points are the outer edge. Returns the facing and how many darts were
 * closed; darts that can't be closed are left out.
 */
export function closeDartsInFacing(facing: PatternPiece, darts: Dart[], outerCount: number): { piece: PatternPiece; closed: number; skipped: number } {
  type Wedge = { dart: Dart; tip: XY; leg1: XY; leg2: XY }
  const wedges: Wedge[] = []
  for (const d of darts) {
    const w = dartWedge(facing, d)
    if (w && d.widthMm > 0.5) wedges.push({ dart: d, tip: w.dartPoint, leg1: w.leg1, leg2: w.leg2 })
  }
  // Last along the edge first: closing one swings everything after it, never what comes before.
  const order = (w: Wedge) => facing.points.findIndex((p) => p.id === w.dart.pointId) + w.dart.t
  wedges.sort((x, y) => order(y) - order(x))

  let piece = facing
  let outer = outerCount
  let closed = 0
  let skipped = 0
  for (const w of wedges) {
    // Outer segment holding the dart's mouth, and where its legs meet it.
    let j = -1
    let best = Infinity
    for (let s = 0; s < outer - 1; s++) {
      const c = closestT(piece, s, w.leg1).dist + closestT(piece, s, w.leg2).dist
      if (c < best) {
        best = c
        j = s
      }
    }
    if (j < 0 || best > 2) {
      skipped++
      continue
    }
    const t1 = closestT(piece, j, w.leg1).t
    const t2 = closestT(piece, j, w.leg2).t
    // Inner edge crossings (segments after the end join, up to the last inner point).
    const n = piece.points.length
    const reach = (leg: XY) => ({ x: w.tip.x + (leg.x - w.tip.x) * 1.02, y: w.tip.y + (leg.y - w.tip.y) * 1.02 })
    let c1: { s: number; u: number } | null = null
    let c2: { s: number; u: number } | null = null
    for (let s = outer; s < n - 1; s++) {
      if (!c1) {
        const u = crossingT(piece, s, w.tip, reach(w.leg1))
        if (u != null) c1 = { s, u }
      }
      if (!c2) {
        const u = crossingT(piece, s, w.tip, reach(w.leg2))
        if (u != null) c2 = { s, u }
      }
    }
    // A vertex of the inner edge inside the dart would need trimming: leave such darts be.
    if (!c1 || !c2 || t1 >= t2 || c1.s !== c2.s) {
      skipped++
      continue
    }
    // The inner edge runs backwards: it meets the leg-2 side first.
    if (c2.s > c1.s || (c2.s === c1.s && c2.u >= c1.u)) {
      skipped++
      continue
    }
    // Split the inner edge (higher indices first, so lower ones stay put), then the outer edge.
    piece = splitSegment(piece, c1.s, c1.u) // C1 at s+1
    piece = splitSegment(piece, c2.s, c2.u / c1.u) // C2 at s+1, C1 at s+2
    const C2 = c2.s + 1
    piece = splitSegment(piece, j, t2) // L2 at j+1
    piece = splitSegment(piece, j, t1 / t2) // L1 at j+1, L2 at j+2
    const L1 = j + 1
    const L2 = j + 2
    const C2i = C2 + 2
    // Swing the leg-2 side (L2 … C2) about the dart point until leg 2 lies on leg 1.
    const a1 = Math.atan2(w.leg1.y - w.tip.y, w.leg1.x - w.tip.x)
    const a2 = Math.atan2(w.leg2.y - w.tip.y, w.leg2.x - w.tip.x)
    const th = a1 - a2
    const cos = Math.cos(th)
    const sin = Math.sin(th)
    piece = {
      ...piece,
      points: piece.points.map((p, k) => {
        if (k < L2 || k > C2i) return p
        const q = rotateAbout(p, w.tip, cos, sin)
        return {
          ...p,
          ...q,
          curve: p.curve ? { in: rotateAbout(p.curve.in, w.tip, cos, sin), out: rotateAbout(p.curve.out, w.tip, cos, sin) } : undefined,
        }
      }),
    }
    // The two inner points now (nearly) meet: meet exactly, halfway.
    const a = piece.points[C2i]
    const b = piece.points[C2i + 1]
    const m = lerp(a, b, 0.5)
    const pts = piece.points.slice()
    const moveTo = (p: PathPoint, to: XY): PathPoint => {
      const dx = to.x - p.x
      const dy = to.y - p.y
      return {
        ...p,
        x: r2(to.x),
        y: r2(to.y),
        curve: p.curve
          ? { in: { x: p.curve.in.x + dx, y: p.curve.in.y + dy }, out: { x: p.curve.out.x + dx, y: p.curve.out.y + dy } }
          : undefined,
      }
    }
    pts[C2i] = moveTo(a, m)
    pts[C2i + 1] = moveTo(b, m)
    piece = { ...piece, points: pts }
    piece = dropDegenerateSegment(piece, C2i)
    piece = dropDegenerateSegment(piece, L1)
    outer += 1 // two points split in, one dropped
    closed++
  }
  return { piece, closed, skipped }
}
