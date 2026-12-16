/**
 * Darts that behave like darts on paper:
 *
 * - Placed pointing into the piece, whichever side of the edge was clicked.
 * - A dart cap on the cutting line: when a dart is sewn and pressed to one side, the edge has
 *   to stand up in a little peak over the dart, or the seam allowance comes out short and
 *   jagged there. The cap is found the way a pattern maker finds it: fold the dart closed,
 *   pressed the right way, and trace the cutting line across it.
 * - Moving a dart (dart transfer, "pivot and close"): the dart is closed by swinging part of the
 *   piece about the dart point, and opens again where the new slash meets the outline. The
 *   amount of shaping stays the same; only where it is taken out changes.
 */
import type { Dart, PathPoint, PatternPiece } from '../types/visual'
import { createPointId } from '../types/visual'
import { flattenPoints } from './geometry/flatten'
import { dartWedge } from './pieceRendering'
import { closestT, dropDegenerateSegment, pointOnSegment, splitSegment } from './facingDarts'

type XY = { x: number; y: number }

const sub = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y })
const add = (a: XY, b: XY): XY => ({ x: a.x + b.x, y: a.y + b.y })
const mul = (a: XY, s: number): XY => ({ x: a.x * s, y: a.y * s })
const dot = (a: XY, b: XY) => a.x * b.x + a.y * b.y
const len = (a: XY) => Math.hypot(a.x, a.y)
const unit = (a: XY): XY => {
  const l = len(a) || 1
  return { x: a.x / l, y: a.y / l }
}
const r2 = (v: number) => Math.round(v * 100) / 100

/** Where lines p + s·d and q + u·e meet: s along the first. Null when parallel. */
function meet(p: XY, d: XY, q: XY, e: XY): number | null {
  const den = d.x * e.y - d.y * e.x
  if (Math.abs(den) < 1e-9) return null
  return ((q.x - p.x) * e.y - (q.y - p.y) * e.x) / den
}

function insidePolygon(poly: XY[], p: XY): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** The side of segment i (at parameter t) that is inside the piece: a dart there points in. */
export function dartInwardSide(piece: PatternPiece, segIndex: number, t: number): 'left' | 'right' {
  const a = pointOnSegment(piece, segIndex, Math.max(0, Math.min(1, t)))
  const b = pointOnSegment(piece, segIndex, Math.min(1, t + 0.01))
  const c = pointOnSegment(piece, segIndex, Math.max(0, t - 0.01))
  const u = unit(sub(b, c))
  const left = { x: -u.y, y: u.x } // the dart's 'left' normal (see dartWedge)
  const poly = flattenPoints(piece.points, true, 24)
  return insidePolygon(poly, add(a, mul(left, 2))) ? 'left' : 'right'
}

/** The dart's position along its edge, mm from the edge's start, and the edge's length. */
export function dartPositionMm(piece: PatternPiece, dart: Dart): { atMm: number; edgeMm: number } | null {
  const i = piece.points.findIndex((p) => p.id === dart.pointId)
  if (i < 0) return null
  const N = 80
  let total = 0
  let at = 0
  let prev = pointOnSegment(piece, i, 0)
  for (let k = 1; k <= N; k++) {
    const t = k / N
    const p = pointOnSegment(piece, i, t)
    const d = len(sub(p, prev))
    if (t <= dart.t + 1e-9) at += d
    total += d
    prev = p
  }
  return { atMm: at, edgeMm: total }
}

/** Parameter t on the dart's edge at `mm` from the edge's start. */
export function dartTAtMm(piece: PatternPiece, dart: Dart, mm: number): number {
  const i = piece.points.findIndex((p) => p.id === dart.pointId)
  if (i < 0) return dart.t
  const N = 200
  let acc = 0
  let prev = pointOnSegment(piece, i, 0)
  for (let k = 1; k <= N; k++) {
    const p = pointOnSegment(piece, i, k / N)
    acc += len(sub(p, prev))
    if (acc >= mm) return k / N
    prev = p
  }
  return 1
}

// ── Dart caps ──────────────────────────────────────────────────────────────

/**
 * The cap over one dart on a cutting line `saMm` outside the edge: where the cutting line meets
 * the two dart legs (extended), and the peak between them.
 */
export function dartCap(piece: PatternPiece, dart: Dart, saMm: number): { x1: XY; peak: XY; x2: XY } | null {
  const w = dartWedge(piece, dart)
  if (!w || saMm <= 0 || dart.widthMm < 1) return null
  const P = w.dartPoint
  const u = unit(sub(w.leg2, w.leg1))
  let n = { x: -u.y, y: u.x }
  if (dot(n, sub(P, w.apex)) > 0) n = mul(n, -1) // outward, away from the dart point
  const O = add(w.apex, mul(n, saMm))
  const leg = (L: XY) => {
    const d = unit(sub(L, P))
    const s = meet(P, d, O, u)
    return s == null ? null : add(P, mul(d, s))
  }
  const x1 = leg(w.leg1)
  const x2 = leg(w.leg2)
  if (!x1 || !x2) return null
  // Pressed toward the start: the dart lies over the leg-1 side, folded along leg 1. The cap's
  // edge there is the cutting line beyond leg 1, mirrored across that leg.
  const toStart = (dart.press ?? 'start') === 'start'
  const X = toStart ? x1 : x2
  const away = toStart ? mul(u, -1) : u
  const v = unit(sub(X, P))
  const r = sub(mul(v, 2 * dot(away, v)), away)
  const centre = unit(sub(w.apex, P))
  const s = meet(X, r, P, centre)
  if (s == null || s <= 0) return null
  const peak = add(X, mul(r, s))
  // A cap only ever stands outward, and never absurdly far (a nearly flat dart).
  const rise = dot(sub(peak, O), n)
  if (rise < 0 || rise > saMm + dart.widthMm * 2) return null
  return { x1, peak, x2 }
}

/** Where segment a→b crosses the ray from p through q (beyond q's side), as a fraction of a→b. */
function crossRay(a: XY, b: XY, p: XY, q: XY): { t: number; at: XY } | null {
  const d = sub(b, a)
  const e = sub(q, p)
  const den = d.x * e.y - d.y * e.x
  if (Math.abs(den) < 1e-9) return null
  const t = ((p.x - a.x) * e.y - (p.y - a.y) * e.x) / den
  const s = ((p.x - a.x) * d.y - (p.y - a.y) * d.x) / den
  if (t < 0 || t > 1 || s < 0.5) return null
  return { t, at: add(a, mul(d, t)) }
}

/**
 * Adds dart caps to a cutting line (the seam allowance outline of `piece`): the stretch of the
 * cutting line across each dart's mouth is replaced by the cap.
 */
export function applyDartCaps(piece: PatternPiece, cut: XY[], closed: boolean, saForSegment: (i: number) => number): XY[] {
  let out = cut
  for (const dart of piece.darts ?? []) {
    const i = piece.points.findIndex((p) => p.id === dart.pointId)
    if (i < 0) continue
    const cap = dartCap(piece, dart, saForSegment(i))
    const w = dartWedge(piece, dart)
    if (!cap || !w) continue
    const m = out.length
    const segs = closed ? m : m - 1
    const near = (target: XY, leg: XY) => {
      let best: { k: number; at: XY; d: number } | null = null
      for (let k = 0; k < segs; k++) {
        const c = crossRay(out[k], out[(k + 1) % m], w.dartPoint, leg)
        if (!c) continue
        const d = len(sub(c.at, target))
        if (!best || d < best.d) best = { k, at: c.at, d }
      }
      return best
    }
    const c1 = near(cap.x1, w.leg1)
    const c2 = near(cap.x2, w.leg2)
    if (!c1 || !c2 || c1.d > 5 || c2.d > 5) continue
    if (c1.k <= c2.k) {
      out = [...out.slice(0, c1.k + 1), c1.at, cap.peak, c2.at, ...out.slice(c2.k + 1)]
    } else if (closed) {
      // The dart straddles where the cutting line starts: rebuild from just after the cap.
      const rest = [...out.slice(c2.k + 1, c1.k + 1)]
      out = [c1.at, cap.peak, c2.at, ...rest]
    }
  }
  return out
}

// ── Moving a dart ──────────────────────────────────────────────────────────

function rotateAbout(p: XY, c: XY, cos: number, sin: number): XY {
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: r2(c.x + dx * cos - dy * sin), y: r2(c.y + dx * sin + dy * cos) }
}

function rotatePoint(p: PathPoint, c: XY, cos: number, sin: number): PathPoint {
  const q = rotateAbout(p, c, cos, sin)
  return {
    ...p,
    x: q.x,
    y: q.y,
    curve: p.curve ? { in: rotateAbout(p.curve.in, c, cos, sin), out: rotateAbout(p.curve.out, c, cos, sin) } : undefined,
  }
}

/** splitSegment, also carrying darts on the split segment over to the half they are on. */
function splitKeepingDarts(piece: PatternPiece, i: number, t: number): PatternPiece {
  const a = piece.points[i]
  const b = piece.points[(i + 1) % piece.points.length]
  const straight = !(a.curve && b.curve) || !!a.arc
  let out = splitSegment(piece, i, t)
  const mid = out.points[i + 1]
  // A straight edge stays straight in both halves (splitSegment would bend them on a stale handle).
  if (straight && mid.curve) {
    const { curve: _drop, ...plain } = mid
    void _drop
    out = { ...out, points: out.points.map((p, k) => (k === i + 1 ? plain : p)) }
  }
  return {
    ...out,
    darts: (piece.darts ?? []).map((d) => {
      if (d.pointId !== a.id) return d
      return d.t <= t ? { ...d, t: t > 0 ? d.t / t : 0 } : { ...d, pointId: mid.id, t: t < 1 ? (d.t - t) / (1 - t) : 0 }
    }),
  }
}

function segLength(piece: PatternPiece, i: number): number {
  let total = 0
  let prev = pointOnSegment(piece, i, 0)
  for (let k = 1; k <= 30; k++) {
    const p = pointOnSegment(piece, i, k / 30)
    total += len(sub(p, prev))
    prev = p
  }
  return total
}

/**
 * Moves a dart to another place on the outline (segment `segIndex`, parameter `t`): the old
 * dart is closed and a new one opens there, pointing at the same dart point, with the same
 * angle. Null when the new place is on the dart's own edge (move it along instead) or too close
 * to the old one.
 */
export function transferDart(piece: PatternPiece, dartId: string, segIndex: number, t: number): PatternPiece | null {
  const dart = (piece.darts ?? []).find((d) => d.id === dartId)
  if (!dart || !piece.closed) return null
  const w = dartWedge(piece, dart)
  if (!w) return null
  const i = piece.points.findIndex((p) => p.id === dart.pointId)
  if (i < 0 || i === segIndex) return null
  const P = w.dartPoint
  const t1 = closestT(piece, i, w.leg1).t
  const t2 = closestT(piece, i, w.leg2).t
  if (!(t1 < t2)) return null

  // Open the outline at the dart's legs (L1, L2) and at the new place (Q, then its twin Q2).
  // Points are tracked by id: every split shifts the indices after it.
  const targetStart = piece.points[segIndex].id
  let p: PatternPiece = { ...piece, darts: (piece.darts ?? []).filter((d) => d.id !== dartId) }
  p = splitKeepingDarts(p, i, t2)
  p = splitKeepingDarts(p, i, t1 / t2)
  const L1id = p.points[i + 1].id
  const L2id = p.points[i + 2].id
  const q = p.points.findIndex((pt) => pt.id === targetStart)
  p = splitKeepingDarts(p, q, Math.max(0.001, Math.min(0.999, t)))
  const Qid = p.points[q + 1].id
  // Twin of Q: the segment between them is the new dart's mouth, closed for now.
  {
    const Qi = q + 1
    const pts = [...p.points]
    const Q = pts[Qi]
    const twin: PathPoint = { ...Q, id: createPointId(), curve: Q.curve ? { in: { ...Q.curve.in }, out: { ...Q.curve.out } } : undefined }
    pts.splice(Qi + 1, 0, twin)
    const per = p.seamAllowance?.perSegment ?? {}
    const shifted: Record<number, number> = {}
    for (const [k, v] of Object.entries(per)) shifted[Number(k) > Qi ? Number(k) + 1 : Number(k)] = v
    if (per[Qi] != null) shifted[Qi + 1] = per[Qi]
    const edgeLabels = { ...(p.edgeLabels ?? {}) }
    if (edgeLabels[Q.id]) edgeLabels[twin.id] = edgeLabels[Q.id]
    // Notches and darts on Q's segment now belong to the twin's (the mouth has no length).
    p = {
      ...p,
      points: pts,
      edgeLabels,
      notches: p.notches.map((nt) => (nt.pointId === Q.id ? { ...nt, pointId: twin.id } : nt)),
      darts: (p.darts ?? []).map((d) => (d.pointId === Q.id ? { ...d, pointId: twin.id } : d)),
      seamAllowance: p.seamAllowance ? { ...p.seamAllowance, perSegment: shifted } : p.seamAllowance,
    }
  }
  const idx = (id: string) => p.points.findIndex((pt) => pt.id === id)
  const L1 = idx(L1id)
  const L2 = idx(L2id)
  const Qi = idx(Qid)
  const Q2i = (Qi + 1) % p.points.length
  const n = p.points.length

  // Two ways to close the old dart: swing the part from L2 forward to Q (L2 onto L1), or the
  // part from Q2 forward to L1 (L1 onto L2). Swing the smaller one.
  const forward = (from: number, to: number) => {
    const out: number[] = []
    for (let k = from; ; k = (k + 1) % n) {
      out.push(k)
      if (k === to) break
    }
    return out
  }
  const chainA = forward(L2, Qi)
  const chainB = forward(Q2i, L1)
  const lengthOf = (chain: number[]) => chain.slice(0, -1).reduce((s, k) => s + segLength(p, k), 0)
  const useA = lengthOf(chainA) <= lengthOf(chainB)
  const angle = (a: XY) => Math.atan2(a.y - P.y, a.x - P.x)
  const theta = useA ? angle(w.leg1) - angle(w.leg2) : angle(w.leg2) - angle(w.leg1)
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const moving = new Set(useA ? chainA : chainB)
  // Darts and notches on the part that swings keep their place on it (they hang off its points).
  p = { ...p, points: p.points.map((pt, k) => (moving.has(k) ? rotatePoint(pt, P, cos, sin) : pt)) }
  // The new mouth runs straight between the two halves of Q.
  const A = p.points[Qi]
  const B = p.points[Q2i]
  const third = (a: XY, b: XY): XY => ({ x: r2(a.x + (b.x - a.x) / 3), y: r2(a.y + (b.y - a.y) / 3) })
  const pts2 = [...p.points]
  if (A.curve) pts2[Qi] = { ...A, curve: { in: A.curve.in, out: third(A, B) } }
  if (B.curve) pts2[Q2i] = { ...B, curve: { in: third(B, A), out: B.curve.out } }
  p = { ...p, points: pts2 }

  // The old mouth has closed to nothing: drop L1 (L2 takes its place).
  const mouthA = p.points[Qi]
  const mouthB = p.points[Q2i]
  p = dropDegenerateSegment(p, idx(L1id))
  const qIndex = p.points.findIndex((pt) => pt.id === mouthA.id)
  if (qIndex < 0) return null
  const mid = { x: (mouthA.x + mouthB.x) / 2, y: (mouthA.y + mouthB.y) / 2 }
  const width = len(sub(mouthB, mouthA))
  if (width < 1) return null
  const newDart: Dart = {
    id: dart.id,
    pointId: mouthA.id,
    t: 0.5,
    widthMm: r2(width),
    lengthMm: r2(len(sub(P, mid))),
    side: dartInwardSide(p, qIndex, 0.5),
    press: dart.press,
  }
  return { ...p, darts: [...(p.darts ?? []), newDart] }
}
