/**
 * Plane geometry for the Seamly2D / Valentina importer, in the files' own coordinates: x to the
 * right, y down, angles in degrees counter-clockwise from 3 o'clock (Qt's QLineF convention, which
 * both apps use).
 */

export interface P {
  x: number
  y: number
}

/** One cubic Bézier: start, two handles, end. */
export type Cubic = [P, P, P, P]

const RAD = Math.PI / 180
const EPS = 1e-9

export const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y })
export const mul = (a: P, k: number): P => ({ x: a.x * k, y: a.y * k })
export const dist = (a: P, b: P): number => Math.hypot(a.x - b.x, a.y - b.y)
export const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

/** Unit vector at `deg` degrees (counter-clockwise on screen, so y goes up). */
export const dir = (deg: number): P => ({ x: Math.cos(deg * RAD), y: -Math.sin(deg * RAD) })

/** The angle of the line a→b, 0–360. */
export function angleOf(a: P, b: P): number {
  const deg = Math.atan2(-(b.y - a.y), b.x - a.x) / RAD
  return ((deg % 360) + 360) % 360
}

/** `from` moved `length` along `deg`. */
export const polar = (from: P, deg: number, length: number): P => add(from, mul(dir(deg), length))

export function rotate(p: P, center: P, deg: number): P {
  // Counter-clockwise on screen.
  const c = Math.cos(deg * RAD)
  const s = Math.sin(deg * RAD)
  const d = sub(p, center)
  return { x: center.x + d.x * c + d.y * s, y: center.y - d.x * s + d.y * c }
}

/** Mirror of p in the line through a and b. */
export function mirror(p: P, a: P, b: P): P {
  const d = sub(b, a)
  const len2 = d.x * d.x + d.y * d.y
  if (len2 < EPS) return p
  const t = ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / len2
  const foot = add(a, mul(d, t))
  return sub(mul(foot, 2), p)
}

/** Where the (infinite) lines a1a2 and b1b2 cross, or null when parallel. */
export function lineIntersection(a1: P, a2: P, b1: P, b2: P): P | null {
  const d1 = sub(a2, a1)
  const d2 = sub(b2, b1)
  const den = d1.x * d2.y - d1.y * d2.x
  if (Math.abs(den) < EPS) return null
  const t = ((b1.x - a1.x) * d2.y - (b1.y - a1.y) * d2.x) / den
  return add(a1, mul(d1, t))
}

/** Foot of the perpendicular from p to the line ab. */
export function foot(p: P, a: P, b: P): P {
  const d = sub(b, a)
  const len2 = d.x * d.x + d.y * d.y
  if (len2 < EPS) return a
  const t = ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / len2
  return add(a, mul(d, t))
}

/** Where the line ab crosses the circle; each with its position t along a→b. */
export function lineCircle(a: P, b: P, center: P, r: number): { p: P; t: number }[] {
  const d = sub(b, a)
  const f = sub(a, center)
  const A = d.x * d.x + d.y * d.y
  if (A < EPS) return []
  const B = 2 * (f.x * d.x + f.y * d.y)
  const C = f.x * f.x + f.y * f.y - r * r
  const disc = B * B - 4 * A * C
  if (disc < -EPS) return []
  const s = Math.sqrt(Math.max(0, disc))
  const ts = disc < EPS ? [-B / (2 * A)] : [(-B - s) / (2 * A), (-B + s) / (2 * A)]
  return ts.map((t) => ({ p: add(a, mul(d, t)), t }))
}

/**
 * Where two circles cross (0, 1 or 2 points), in Seamly2D's order: its "first point" is
 * m + h·(c2.y − c1.y, c1.x − c2.x)/d (Paul Bourke's formula, as in VGObject::IntersectionCircles).
 */
export function circleCircle(c1: P, r1: number, c2: P, r2: number): P[] {
  const d = dist(c1, c2)
  if (d < EPS || d > r1 + r2 + EPS || d < Math.abs(r1 - r2) - EPS) return []
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a))
  const m = add(c1, mul(sub(c2, c1), a / d))
  if (h < EPS) return [m]
  const off = mul({ x: -(c2.y - c1.y), y: c2.x - c1.x }, h / d)
  return [sub(m, off), add(m, off)]
}

// ─── Curves as chains of cubic Béziers ──────────────────────────────────────

export function cubicAt(c: Cubic, t: number): P {
  const u = 1 - t
  return {
    x: u * u * u * c[0].x + 3 * u * u * t * c[1].x + 3 * u * t * t * c[2].x + t * t * t * c[3].x,
    y: u * u * u * c[0].y + 3 * u * u * t * c[1].y + 3 * u * t * t * c[2].y + t * t * t * c[3].y,
  }
}

/** Splits a cubic at t (de Casteljau). */
export function splitCubic(c: Cubic, t: number): [Cubic, Cubic] {
  const p01 = lerp(c[0], c[1], t)
  const p12 = lerp(c[1], c[2], t)
  const p23 = lerp(c[2], c[3], t)
  const a = lerp(p01, p12, t)
  const b = lerp(p12, p23, t)
  const m = lerp(a, b, t)
  return [
    [c[0], p01, a, m],
    [m, b, p23, c[3]],
  ]
}

export const reverseCubic = (c: Cubic): Cubic => [c[3], c[2], c[1], c[0]]
export const reverseCurve = (segs: Cubic[]): Cubic[] => segs.map(reverseCubic).reverse()

const STEPS = 64

/** A curve sampled as a polyline, with the curve parameter (segment + t) of each sample. */
function samples(segs: Cubic[]): { p: P; s: number; t: number; len: number }[] {
  const out: { p: P; s: number; t: number; len: number }[] = []
  let len = 0
  let prev: P | null = null
  segs.forEach((c, s) => {
    for (let i = s === 0 ? 0 : 1; i <= STEPS; i++) {
      const t = i / STEPS
      const p = cubicAt(c, t)
      if (prev) len += dist(prev, p)
      out.push({ p, s, t, len })
      prev = p
    }
  })
  return out
}

export function curveLength(segs: Cubic[]): number {
  const s = samples(segs)
  return s.length ? s[s.length - 1].len : 0
}

/** Splits the curve at (segment s, parameter t) into the part before and after. */
export function splitCurveAt(segs: Cubic[], s: number, t: number): [Cubic[], Cubic[]] {
  if (t <= EPS) return [segs.slice(0, s), segs.slice(s)]
  if (t >= 1 - EPS) return [segs.slice(0, s + 1), segs.slice(s + 1)]
  const [a, b] = splitCubic(segs[s], t)
  return [[...segs.slice(0, s), a], [b, ...segs.slice(s + 1)]]
}

/** The point at arc length `length` from the start, and where it is (clamped to the curve). */
export function atLength(segs: Cubic[], length: number): { p: P; s: number; t: number } {
  const sm = samples(segs)
  if (!sm.length) throw new Error('empty curve')
  if (length <= 0) return { p: sm[0].p, s: 0, t: 0 }
  for (let i = 1; i < sm.length; i++) {
    if (sm[i].len >= length) {
      const a = sm[i - 1]
      const b = sm[i]
      const k = (length - a.len) / (b.len - a.len || 1)
      // Interpolate the parameter within the segment (samples in one segment share s).
      const s = b.s
      const ta = a.s === b.s ? a.t : 0
      const t = ta + (b.t - ta) * k
      return { p: cubicAt(segs[s], t), s, t }
    }
  }
  const last = sm[sm.length - 1]
  return { p: last.p, s: last.s, t: last.t }
}

/** The closest point of the curve to p. */
export function nearest(segs: Cubic[], p: P): { p: P; s: number; t: number; d: number } {
  let best = { p: segs[0][0], s: 0, t: 0, d: Infinity }
  segs.forEach((c, s) => {
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS
      const q = cubicAt(c, t)
      const d = dist(p, q)
      if (d < best.d) best = { p: q, s, t, d }
    }
  })
  // Refine around the best sample.
  let lo = Math.max(0, best.t - 1 / STEPS)
  let hi = Math.min(1, best.t + 1 / STEPS)
  for (let k = 0; k < 30; k++) {
    const m1 = lo + (hi - lo) / 3
    const m2 = hi - (hi - lo) / 3
    if (dist(p, cubicAt(segs[best.s], m1)) < dist(p, cubicAt(segs[best.s], m2))) hi = m2
    else lo = m1
  }
  const t = (lo + hi) / 2
  const q = cubicAt(segs[best.s], t)
  const d = dist(p, q)
  return d < best.d ? { p: q, s: best.s, t, d } : best
}

/** Where the curve crosses the infinite line ab. */
export function curveLineIntersections(segs: Cubic[], a: P, b: P): P[] {
  const d = sub(b, a)
  const side = (p: P) => d.x * (p.y - a.y) - d.y * (p.x - a.x)
  const out: P[] = []
  const sm = samples(segs)
  for (let i = 1; i < sm.length; i++) {
    const s0 = side(sm[i - 1].p)
    const s1 = side(sm[i].p)
    if (s0 === 0) out.push(sm[i - 1].p)
    else if (s0 * s1 < 0) {
      const x = lineIntersection(sm[i - 1].p, sm[i].p, a, b)
      if (x) out.push(x)
    }
  }
  if (sm.length && side(sm[sm.length - 1].p) === 0) out.push(sm[sm.length - 1].p)
  return out
}

/** Where two curves cross. */
export function curveCurveIntersections(a: Cubic[], b: Cubic[]): P[] {
  const pa = samples(a).map((s) => s.p)
  const pb = samples(b).map((s) => s.p)
  const out: P[] = []
  for (let i = 1; i < pa.length; i++) {
    for (let j = 1; j < pb.length; j++) {
      const x = segmentIntersection(pa[i - 1], pa[i], pb[j - 1], pb[j])
      if (x && !out.some((q) => dist(q, x) < 1e-6)) out.push(x)
    }
  }
  return out
}

function segmentIntersection(a1: P, a2: P, b1: P, b2: P): P | null {
  const d1 = sub(a2, a1)
  const d2 = sub(b2, b1)
  const den = d1.x * d2.y - d1.y * d2.x
  if (Math.abs(den) < EPS) return null
  const t = ((b1.x - a1.x) * d2.y - (b1.y - a1.y) * d2.x) / den
  const u = ((b1.x - a1.x) * d1.y - (b1.y - a1.y) * d1.x) / den
  if (t < -EPS || t > 1 + EPS || u < -EPS || u > 1 + EPS) return null
  return add(a1, mul(d1, t))
}

/**
 * A circular arc from angle a1 to a2 (counter-clockwise), as cubics of at most 90° each. Also
 * used for ellipses: rx and ry radii, the whole thing turned by `rot` degrees.
 */
export function arcCubics(center: P, rx: number, ry: number, a1: number, a2: number, rot = 0): Cubic[] {
  let sweep = a2 - a1
  while (sweep <= 0) sweep += 360
  while (sweep > 360) sweep -= 360
  const n = Math.max(1, Math.ceil(sweep / 90 - 1e-9))
  const step = sweep / n
  const k = (4 / 3) * Math.tan((step * RAD) / 4)
  const at = (deg: number) => ({ x: Math.cos(deg * RAD), y: -Math.sin(deg * RAD) })
  const place = (q: P) => rotate({ x: center.x + q.x * rx, y: center.y + q.y * ry }, center, rot)
  const out: Cubic[] = []
  for (let i = 0; i < n; i++) {
    const s = a1 + i * step
    const e = s + step
    const p0 = at(s)
    const p3 = at(e)
    // Tangent directions (counter-clockwise on screen).
    const t0 = { x: -Math.sin(s * RAD), y: -Math.cos(s * RAD) }
    const t3 = { x: -Math.sin(e * RAD), y: -Math.cos(e * RAD) }
    out.push([place(p0), place(add(p0, mul(t0, k))), place(sub(p3, mul(t3, k))), place(p3)])
  }
  return out
}
