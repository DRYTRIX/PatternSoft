/**
 * The 3D preview's geometry: a mannequin made to the body measurements, and the garment
 * made from its pattern pieces.
 *
 * The mannequin is a smooth signed-distance shape (a torso shaped by stations from the crotch
 * to the neck, with bust, seat and shoulder-blade shaping, and limbs as rounded cones), meshed
 * with surface nets. Its bust, waist and hip are calibrated to the tape measurements.
 *
 * The garment is cloth with thickness. At every height its total pattern width is the distance
 * round it (a piece cut on the fold counts twice, a pair twice…). Narrower than the body, it sits
 * on the body; wider, it hangs from the widest place above (a skirt falls from the hips): part
 * of the extra width flares out, and the rest falls in folds, so that the distance round the
 * folds is the pattern's own. Seams and darts are pressed into the cloth. Necklines and
 * armholes come from the pattern too, as cut shapes the renderer clips the cloth to.
 *
 * Everything is in millimetres: y up from the floor, x across (the wearer's left is +x), and
 * z towards the viewer (the front).
 */
import type { PatternPiece } from '../types/visual'
import type { BodyMeasurements } from './blocks/bodyMeasurements'
import { flattenPoints } from './visualEngine'
import { dartWedge } from './pieceRendering'

export type V3 = { x: number; y: number; z: number }
type XY = { x: number; y: number }

/** Indexed triangles; colours (when present) are a per-vertex shade (r = g = b). */
export interface Mesh3 {
  positions: Float32Array
  indices: Uint32Array
  normals?: Float32Array
  colors?: Float32Array
}

export interface ClothPart {
  name: string
  mesh: Mesh3
  /** Clip to the neckline and armholes (the bodice/top shell). */
  cut: boolean
}

/** Shapes the renderer clips the body shell to. */
export interface CutShape {
  neck: { baseY: number; halfW: number; front: number; back: number } | null
  /**
   * Seen from the side, the armhole is an oval (centre zc, half-depth rz, from bottomY up to
   * topY); seen from the front, it curves from innerX at the bottom out to outerX at the top.
   */
  armhole: { bottomY: number; topY: number; innerX: number; outerX: number; zc: number; rz: number } | null
}

export interface Garment3D {
  cloth: ClothPart[]
  buttons: { p: V3; n: V3; r: number }[]
  cut: CutShape
  centreY: number
  heightMm: number
  /** The garment's top and bottom heights, for framing a close-up. */
  span: { top: number; bottom: number }
  /** Pieces shown, pieces that sit inside (pocket bags, facings), and pieces not shown. */
  used: string[]
  inside: string[]
  skipped: string[]
  /** How much cloth had to go over the hands (none: the hands are clear of it). */
  handsCovered: number
}

const TAU = Math.PI * 2
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
const wrap = (a: number) => {
  let r = (a + Math.PI) % TAU
  if (r < 0) r += TAU
  return r - Math.PI
}
const v3 = (x: number, y: number, z: number): V3 => ({ x, y, z })
const add = (a: V3, b: V3): V3 => v3(a.x + b.x, a.y + b.y, a.z + b.z)
const sub = (a: V3, b: V3): V3 => v3(a.x - b.x, a.y - b.y, a.z - b.z)
const mul = (a: V3, k: number): V3 => v3(a.x * k, a.y * k, a.z * k)
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a: V3, b: V3): V3 => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
const len = (a: V3) => Math.hypot(a.x, a.y, a.z)
const unit = (a: V3): V3 => mul(a, 1 / (len(a) || 1))
const angleIndex = (t: number, M: number) => Math.round((((t % TAU) + TAU) % TAU) / (TAU / M)) % M

// ── Ellipses ────────────────────────────────────────────────────────────────

/** Distance round an ellipse with semi-axes a, b (Ramanujan). */
export function ellipseCircumference(a: number, b: number): number {
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))
}

/** Semi-axes of an ellipse with this circumference and depth/width ratio. */
export function ellipseFor(circ: number, ratio: number): { a: number; b: number } {
  const k = Math.PI * (3 * (1 + ratio) - Math.sqrt((3 + ratio) * (1 + 3 * ratio)))
  const a = circ / k
  return { a, b: a * ratio }
}

// ── 2D helpers ──────────────────────────────────────────────────────────────

function convexHull(pts: XY[]): XY[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y)
  if (p.length < 3) return p
  const cr = (o: XY, a: XY, b: XY) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: XY[] = []
  for (const q of p) {
    while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop()
    lower.push(q)
  }
  const upper: XY[] = []
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]
    while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop()
    upper.push(q)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

/** Distance from (cx, cy) along each of M directions to the far side of a polygon. */
function polarRadii(poly: XY[], M: number, cx = 0, cy = 0): Float64Array {
  const out = new Float64Array(M)
  for (let i = 0; i < M; i++) {
    const t = (TAU * i) / M
    const dx = Math.cos(t)
    const dy = Math.sin(t)
    let best = 0
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k]
      const q = poly[(k + 1) % poly.length]
      const px = p.x - cx
      const py = p.y - cy
      const ex = q.x - p.x
      const ey = q.y - p.y
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-12) continue
      const s = (px * ey - py * ex) / den
      const u = (px * dy - py * dx) / den
      if (u >= -1e-9 && u <= 1 + 1e-9 && s > best) best = s
    }
    out[i] = best
  }
  return out
}

function polarPerimeter(r: ArrayLike<number>): number {
  const M = r.length
  let s = 0
  for (let i = 0; i < M; i++) {
    const a = (TAU * i) / M
    const b = (TAU * (i + 1)) / M
    const j = (i + 1) % M
    s += Math.hypot(r[j] * Math.cos(b) - r[i] * Math.cos(a), r[j] * Math.sin(b) - r[i] * Math.sin(a))
  }
  return s
}

function hullPerimeter(pts: XY[]): number {
  const h = convexHull(pts)
  let s = 0
  for (let i = 0; i < h.length; i++) s += Math.hypot(h[(i + 1) % h.length].x - h[i].x, h[(i + 1) % h.length].y - h[i].y)
  return s
}

// ── The mannequin ───────────────────────────────────────────────────────────

interface Station {
  y: number
  a: number
  bf: number
  bb: number
  n: number
}
interface Bump {
  x: number
  y: number
  front: boolean
  amp: number
  sx: number
  syUp: number
  syDown: number
}
interface Cone {
  a: V3
  b: V3
  ra: number
  rb: number
}
interface Arm {
  side: number
  joint: V3
  elbow: V3
  wrist: V3
  d1: V3
  d2: V3
  upper: number
  fore: number
  rTop: number
  rElbow: number
  rFore: number
  rWrist: number
}

export interface BodyModel {
  ankleY: number
  kneeY: number
  crotchY: number
  hipY: number
  waistY: number
  bustY: number
  underarmY: number
  shoulderY: number
  napeY: number
  topY: number
  neckR: number
  shoulderX: number
  stations: Station[]
  tangents: { a: number; bf: number; bb: number; n: number }[]
  bumps: Bump[]
  legs: Cone[][]
  feet: Cone[][]
  arms: Arm[]
  neck: Cone
  head: { c: V3; r: V3 }[]
}

const KEYS = ['a', 'bf', 'bb', 'n'] as const

function stationTangents(st: Station[]) {
  const n = st.length
  return st.map((_, k) => {
    const out = { a: 0, bf: 0, bb: 0, n: 0 }
    for (const key of KEYS) {
      const dPrev = k > 0 ? (st[k][key] - st[k - 1][key]) / (st[k].y - st[k - 1].y) : null
      const dNext = k < n - 1 ? (st[k + 1][key] - st[k][key]) / (st[k + 1].y - st[k].y) : null
      if (dPrev == null) out[key] = dNext ?? 0
      else if (dNext == null) out[key] = dPrev
      else if (dPrev * dNext <= 0) out[key] = 0
      else {
        const m = (dPrev + dNext) / 2
        const lim = 3 * Math.min(Math.abs(dPrev), Math.abs(dNext))
        out[key] = Math.sign(m) * Math.min(Math.abs(m), lim)
      }
    }
    return out
  })
}

/** Torso section parameters at a height (monotone cubic between the stations). */
function stationAt(b: BodyModel, y: number): Station {
  const st = b.stations
  const last = st.length - 1
  if (y <= st[0].y) return st[0]
  if (y >= st[last].y) return st[last]
  let i = 0
  while (st[i + 1].y < y) i++
  const p0 = st[i]
  const p1 = st[i + 1]
  const h = p1.y - p0.y
  const u = (y - p0.y) / h
  const h00 = 2 * u * u * u - 3 * u * u + 1
  const h10 = u * u * u - 2 * u * u + u
  const h01 = -2 * u * u * u + 3 * u * u
  const h11 = u * u * u - u * u
  const t0 = b.tangents[i]
  const t1 = b.tangents[i + 1]
  const f = (key: (typeof KEYS)[number]) => h00 * p0[key] + h10 * h * t0[key] + h01 * p1[key] + h11 * h * t1[key]
  return { y, a: f('a'), bf: f('bf'), bb: f('bb'), n: f('n') }
}

/** Torso radius at angle θ (0 = wearer's left side, π/2 = centre front) and height y. */
function torsoR(b: BodyModel, theta: number, y: number, s: Station = stationAt(b, y)): number {
  const c = Math.cos(theta)
  const sn = Math.sin(theta)
  const bb = sn >= 0 ? s.bf : s.bb
  const R0 = Math.pow(Math.pow(Math.abs(c) / s.a, s.n) + Math.pow(Math.abs(sn) / bb, s.n), -1 / s.n)
  let R = R0
  const ax = Math.abs(R0 * c)
  for (const bp of b.bumps) {
    if (bp.front ? sn <= 0 : sn >= 0) continue
    const dx = (ax - bp.x) / bp.sx
    const dy = (y - bp.y) / (y > bp.y ? bp.syUp : bp.syDown)
    const q = dx * dx + dy * dy
    if (q > 9) continue
    R += bp.amp * Math.pow(Math.abs(sn), 1.5) * Math.exp(-q)
  }
  return R
}

/** Distance round the torso at a height, as a tape measures it (bridging hollows). */
export function torsoGirth(b: BodyModel, y: number): number {
  return hullPerimeter(torsoPoints(b, y, 240))
}

function torsoPoints(b: BodyModel, y: number, n = 120): XY[] {
  const s = stationAt(b, y)
  const out: XY[] = []
  for (let i = 0; i < n; i++) {
    const t = (TAU * i) / n
    const R = torsoR(b, t, y, s)
    out.push({ x: R * Math.cos(t), y: R * Math.sin(t) })
  }
  return out
}

/** A leg's section at height y (centre and radius), from its cones. */
function legAtSharp(b: BodyModel, side: 0 | 1, y: number): { c: XY; r: number } | null {
  const top = b.legs[side][0]
  if (y > top.a.y && y < top.a.y + top.ra) {
    // The rounded top of the thigh.
    const dy = y - top.a.y
    return { c: { x: top.a.x, y: top.a.z }, r: Math.sqrt(top.ra * top.ra - dy * dy) }
  }
  const cs = b.legs[side]
  for (const c of cs) {
    if (y <= c.a.y && y >= c.b.y) {
      const t = (c.a.y - y) / (c.a.y - c.b.y || 1)
      // Where two parts of the leg meet (knee, calf) the body blends them: a little fuller.
      let swell = 0
      for (let k = 1; k < cs.length; k++) swell = Math.max(swell, 8 * Math.exp(-(((y - cs[k].a.y) / 45) ** 2)))
      return { c: { x: lerp(c.a.x, c.b.x, t), y: lerp(c.a.z, c.b.z, t) }, r: lerp(c.ra, c.rb, t) + swell }
    }
  }
  return null
}

/**
 * The leg's outline at a height, eased through the joins of its parts (knee, calf): straight
 * parts meeting at an angle show as a line across close-fitting cloth.
 */
function legAt(b: BodyModel, side: 0 | 1, y: number): { c: XY; r: number } | null {
  const mid = legAtSharp(b, side, y)
  if (!mid) return null
  // (Not at the rounded top of the thigh: that is already round.)
  if (y > b.legs[side][0].a.y - 30) return mid
  let w = 0
  let r = 0
  let cx = 0
  let cz = 0
  for (let d = -60; d <= 60; d += 10) {
    const l = d === 0 ? mid : legAtSharp(b, side, y + d)
    if (!l) continue
    const k = Math.exp(-((d / 28) ** 2))
    w += k
    r += k * l.r
    cx += k * l.c.x
    cz += k * l.c.y
  }
  return { c: { x: cx / w, y: cz / w }, r: r / w }
}

/** Centre, direction and radius of an arm at distance t along it from the shoulder joint. */
function armAt(arm: Arm, t: number): { c: V3; d: V3; r: number } {
  const blend = smooth(arm.upper - 60, arm.upper + 60, t)
  const d = unit(add(mul(arm.d1, 1 - blend), mul(arm.d2, blend)))
  // Round the bend at the elbow (a curve, not a corner: a corner shows as a line across a sleeve).
  const bend = 70
  let c: V3
  if (Math.abs(t - arm.upper) < bend) {
    const s = (t - arm.upper + bend) / (2 * bend)
    const p0 = add(arm.joint, mul(arm.d1, arm.upper - bend))
    const p2 = add(arm.elbow, mul(arm.d2, bend))
    c = add(add(mul(p0, (1 - s) ** 2), mul(arm.elbow, 2 * s * (1 - s))), mul(p2, s * s))
  } else c = t <= arm.upper ? add(arm.joint, mul(arm.d1, t)) : add(arm.elbow, mul(arm.d2, t - arm.upper))
  // Radius: tapering to the elbow, a little fuller below it, then to the wrist, eased through
  // each change so the outline has no corners.
  const fore = (t - arm.upper) / arm.fore
  const rUp = lerp(arm.rTop, arm.rElbow, clamp(t / arm.upper, 0, 1))
  const rLow = lerp(arm.rElbow, arm.rFore, smooth(0, 0.3, fore)) + (arm.rWrist - arm.rFore) * smooth(0.3, 1, fore)
  const r = t <= 0 ? arm.rTop : lerp(rUp, rLow, smooth(arm.upper - 40, arm.upper + 40, t))
  return { c, d, r }
}

export function buildBodyModel(m: BodyMeasurements, opts: { armSpreadDeg?: number } = {}): BodyModel {
  const ankleY = 85
  const waistY = ankleY + clamp(m.outseam, 700, 1300)
  const hipY = waistY - clamp(m.waistToHip, 100, 330)
  const crotchY = Math.min(hipY - 40, waistY - clamp(m.crotchDepth, 180, 420))
  const napeY = waistY + m.napeToWaist
  const bustY = waistY + m.napeToWaist * 0.45
  const underarmY = waistY + m.napeToWaist * 0.57
  const shoulderY = napeY - 42
  const kneeY = ankleY + (crotchY - ankleY) * 0.45
  const neckR = m.neck / TAU
  const shoulderX = neckR * 0.95 + m.shoulder * 0.93
  const underbust = Math.max(m.waist + 30, m.highBust - 95)

  const targets: (number | null)[] = []
  const st = (y: number, circ: number, ratio: number, n: number, front = 1): Station => {
    const { a, b } = ellipseFor(circ, ratio)
    targets.push(circ)
    return { y, a, bf: b * front, bb: b * (2 - front), n }
  }
  const fixed = (s: Station): Station => {
    targets.push(null)
    return s
  }
  const stations: Station[] = [
    st(crotchY - 45, m.hip * 0.6, 0.9, 2),
    st(crotchY, m.hip * 0.84, 0.82, 2.1),
    st((crotchY + hipY) / 2, m.hip * 0.9, 0.78, 2.2),
    st(hipY, m.hip * 0.91, 0.76, 2.2),
    st((hipY + waistY) / 2, (m.hip * 0.91 + m.waist) / 2, 0.74, 2.15),
    st(waistY, m.waist, 0.72, 2.1),
    st(waistY + m.napeToWaist * 0.2, lerp(m.waist, underbust, 0.6), 0.72, 2.15, 1.02),
    st(bustY - 60, underbust, 0.72, 2.25, 1.03),
    st(bustY, m.highBust - 60, 0.72, 2.3, 1.03),
    st(underarmY, m.highBust * 0.93, 0.8, 2.4),
  ]
  const under = stations[stations.length - 1]
  stations.push(
    fixed({ y: shoulderY - 35, a: shoulderX - 20, bf: under.bf * 0.86, bb: under.bb * 0.9, n: 2.8 }),
    fixed({ y: shoulderY, a: shoulderX - 26, bf: under.bf * 0.73, bb: under.bb * 0.78, n: 2.6 }),
    fixed({ y: napeY - 22, a: neckR + 34, bf: neckR + 12, bb: neckR + 16, n: 2.2 }),
    // (Inside the neck at the top: its edge would show as a ridge round the base of the neck.)
    fixed({ y: napeY + 5, a: neckR * 0.8, bf: neckR * 0.72, bb: neckR * 0.8, n: 2 })
  )
  // Superellipse sections are a little longer round than the ellipse they were sized from: scale
  // each station to its tape measurement.
  stations.forEach((s, i) => {
    const target = targets[i]
    if (target == null) return
    const pts: XY[] = []
    for (let k = 0; k < 180; k++) {
      const t = (TAU * k) / 180
      const c = Math.cos(t)
      const sn = Math.sin(t)
      const R = Math.pow(Math.pow(Math.abs(c) / s.a, s.n) + Math.pow(Math.abs(sn) / (sn >= 0 ? s.bf : s.bb), s.n), -1 / s.n)
      pts.push({ x: R * c, y: R * sn })
    }
    const k = target / hullPerimeter(pts)
    s.a *= k
    s.bf *= k
    s.bb *= k
  })
  const model: BodyModel = {
    ankleY,
    kneeY,
    crotchY,
    hipY,
    waistY,
    bustY,
    underarmY,
    shoulderY,
    napeY,
    topY: napeY + 300,
    neckR,
    shoulderX,
    stations,
    tangents: stationTangents(stations),
    bumps: [],
    legs: [[], []],
    feet: [[], []],
    arms: [],
    neck: { a: v3(0, napeY - 30, -6), b: v3(0, napeY + 85, 4), ra: neckR, rb: neckR * 0.9 },
    head: [
      { c: v3(0, napeY + 182, 10), r: v3(74, 108, 92) },
      { c: v3(0, napeY + 124, 34), r: v3(50, 46, 54) },
    ],
  }

  // Bust and seat: shaped so the tape round them reads the measurement.
  const bust: Bump = { x: m.bust * 0.098, y: bustY, front: true, amp: 0, sx: 58, syUp: 85, syDown: 46 }
  const seat: Bump = { x: m.hip * 0.072, y: hipY + 5, front: false, amp: 0, sx: 72, syUp: 115, syDown: 70 }
  model.bumps = [
    bust,
    seat,
    { x: 70, y: underarmY + 25, front: false, amp: 6, sx: 50, syUp: 60, syDown: 60 },
    { x: 0, y: lerp(hipY, waistY, 0.45), front: true, amp: 8, sx: 120, syUp: 70, syDown: 70 },
  ]
  const solve = (bp: Bump, y: number, target: number) => {
    let lo = 0
    let hi = 160
    for (let k = 0; k < 30; k++) {
      bp.amp = (lo + hi) / 2
      if (hullPerimeter(torsoPoints(model, y, 180)) < target) lo = bp.amp
      else hi = bp.amp
    }
  }
  solve(bust, bustY, m.bust)
  solve(seat, hipY, m.hip)

  // Legs.
  const hipA = stations[3].a
  const f = m.hip / 980
  const thighR = ((m.hip * 0.6) / TAU) * 0.88
  const legX = Math.max(hipA * 0.5, thighR + 4)
  for (const side of [0, 1] as const) {
    const s = side ? 1 : -1
    const hipJ = v3(s * legX, crotchY + 60, -8)
    const knee = v3(s * legX * 0.72, kneeY, 6)
    const calf = v3(s * legX * 0.68, kneeY - 120, -10)
    const ankle = v3(s * legX * 0.62, ankleY, -5)
    model.legs[side] = [
      { a: hipJ, b: knee, ra: thighR, rb: 56 * f },
      { a: knee, b: calf, ra: 56 * f, rb: 54 * f },
      { a: calf, b: ankle, ra: 54 * f, rb: 33 * f },
    ]
    model.feet[side] = [
      { a: ankle, b: v3(s * legX * 0.62, 30, -42), ra: 33 * f, rb: 30 * f },
      { a: ankle, b: v3(s * (legX * 0.62 + 12), 20, 165), ra: 30 * f, rb: 20 * f },
    ]
  }

  // Arms, hanging a little away from the body, forearms forward.
  const rUpper = m.upperArm / TAU
  for (const s of [-1, 1]) {
    const joint = v3(s * (shoulderX - rUpper * 0.45), shoulderY - rUpper * 0.85, -6)
    const a1 = ((opts.armSpreadDeg ?? 15) * Math.PI) / 180
    const d1 = unit(v3(s * Math.sin(a1), -Math.cos(a1), -0.02))
    const a2 = (9 * Math.PI) / 180
    const d2 = unit(v3(s * Math.sin(a2), -Math.cos(a2), 0.24))
    const upper = m.armLength * 0.56
    const fore = m.armLength * 0.44
    const elbow = add(joint, mul(d1, upper))
    const wrist = add(elbow, mul(d2, fore))
    model.arms.push({ side: s, joint, elbow, wrist, d1, d2, upper, fore, rTop: rUpper * 1.02, rElbow: rUpper * 0.72, rFore: rUpper * 0.8, rWrist: m.wrist / TAU })
  }
  return model
}

// ── Signed distance and meshing ─────────────────────────────────────────────

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

function sdRoundCone(px: number, py: number, pz: number, c: Cone): number {
  const bax = c.b.x - c.a.x
  const bay = c.b.y - c.a.y
  const baz = c.b.z - c.a.z
  const l2 = bax * bax + bay * bay + baz * baz
  const rr = c.ra - c.rb
  const a2 = l2 - rr * rr
  const il2 = 1 / l2
  const pax = px - c.a.x
  const pay = py - c.a.y
  const paz = pz - c.a.z
  const y = pax * bax + pay * bay + paz * baz
  const z = y - l2
  const qx = pax * l2 - bax * y
  const qy = pay * l2 - bay * y
  const qz = paz * l2 - baz * y
  const x2 = qx * qx + qy * qy + qz * qz
  const y2 = y * y * l2
  const z2 = z * z * l2
  const k = Math.sign(rr) * rr * rr * x2
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - c.rb
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - c.ra
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - c.ra
}

function sdEllipsoid(px: number, py: number, pz: number, c: V3, r: V3): number {
  const x = (px - c.x) / r.x
  const y = (py - c.y) / r.y
  const z = (pz - c.z) / r.z
  const k0 = Math.sqrt(x * x + y * y + z * z)
  const k1 = Math.sqrt((x * x) / (r.x * r.x) + (y * y) / (r.y * r.y) + (z * z) / (r.z * r.z))
  return k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(r.x, r.y, r.z)
}

/** Signed distance (mm, roughly) to the mannequin's surface: negative inside. */
/** Distance to the forearms and hands only (what can press into a wide skirt). */
function handSdf(b: BodyModel, x: number, y: number, z: number): number {
  let d = Infinity
  for (const a of b.arms) {
    if (y > a.elbow.y + 20) continue
    const mid = add(a.elbow, mul(a.d2, a.fore * 0.3))
    let da = sdRoundCone(x, y, z, { a: a.elbow, b: mid, ra: a.rElbow, rb: a.rFore })
    da = Math.min(da, sdRoundCone(x, y, z, { a: mid, b: a.wrist, ra: a.rFore, rb: a.rWrist }))
    da = Math.min(da, sdEllipsoid(x, y, z, add(a.wrist, mul(a.d2, 82)), v3(22, 84, 44)))
    d = Math.min(d, da)
  }
  return d
}

export function bodySdf(b: BodyModel, x: number, y: number, z: number): number {
  const st = b.stations
  let d: number
  {
    const s = stationAt(b, y)
    const R = torsoR(b, Math.atan2(z, x), y, s)
    d = (Math.hypot(x, z) - R) * 0.85
    // (The top rounded off, not cut flat: its edge would show through the neck as a ridge.)
    d = -smin(-Math.max(d, st[0].y - y), st[st.length - 1].y - y, 28)
  }
  // Legs and feet.
  if (y < b.crotchY + 200) {
    for (let side = 0; side < 2; side++) {
      let dl = Infinity
      for (const c of b.legs[side]) dl = smin(dl, sdRoundCone(x, y, z, c), 30)
      for (const c of b.feet[side]) dl = smin(dl, sdRoundCone(x, y, z, c), 22)
      d = smin(d, dl, 30)
    }
  }
  // Arms and hands.
  for (const a of b.arms) {
    if (a.side * x < b.shoulderX * 0.45) continue
    const mid = add(a.elbow, mul(a.d2, a.fore * 0.3))
    let da = sdEllipsoid(x, y, z, a.joint, v3(a.rTop * 1.12, a.rTop * 1.02, a.rTop * 1.05))
    da = smin(da, sdRoundCone(x, y, z, { a: a.joint, b: a.elbow, ra: a.rTop, rb: a.rElbow }), 24)
    da = smin(da, sdRoundCone(x, y, z, { a: a.elbow, b: mid, ra: a.rElbow, rb: a.rFore }), 16)
    da = smin(da, sdRoundCone(x, y, z, { a: mid, b: a.wrist, ra: a.rFore, rb: a.rWrist }), 16)
    da = smin(da, sdEllipsoid(x, y, z, add(a.wrist, mul(a.d2, 82)), v3(22, 84, 44)), 18)
    d = smin(d, da, 12)
  }
  // Neck and head. (Checked from well below the neck's reach: a cut-off where the blend
  // still acts leaves a ridge round the base of the neck.)
  if (y > b.napeY - 170) {
    let dh = sdRoundCone(x, y, z, b.neck)
    dh = smin(dh, sdEllipsoid(x, y, z, b.head[0].c, b.head[0].r), 30)
    dh = smin(dh, sdEllipsoid(x, y, z, b.head[1].c, b.head[1].r), 34)
    d = smin(d, dh, 30)
  }
  return d
}

/**
 * Mesh an implicit surface with surface nets (smooth, all quads), sampling finely only near
 * the surface: a coarse grid first, then the fine grid where the coarse one says the surface
 * may be close.
 */
export function surfaceNets(f: (x: number, y: number, z: number) => number, min: V3, max: V3, h: number): Mesh3 {
  const nx = Math.ceil((max.x - min.x) / h) + 1
  const ny = Math.ceil((max.y - min.y) / h) + 1
  const nz = Math.ceil((max.z - min.z) / h) + 1
  const C = 4
  const cnx = Math.ceil(nx / C) + 1
  const cny = Math.ceil(ny / C) + 1
  const cnz = Math.ceil(nz / C) + 1
  const coarse = new Float32Array(cnx * cny * cnz)
  for (let k = 0; k < cnz; k++)
    for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++) coarse[i + cnx * (j + cny * k)] = f(min.x + i * C * h, min.y + j * C * h, min.z + k * C * h)
  const vals = new Float32Array(nx * ny * nz)
  const far = 2.2 * C * h
  for (let k = 0; k < nz; k++) {
    const ck = Math.min(cnz - 1, Math.round(k / C))
    for (let j = 0; j < ny; j++) {
      const cj = Math.min(cny - 1, Math.round(j / C))
      for (let i = 0; i < nx; i++) {
        const c = coarse[Math.min(cnx - 1, Math.round(i / C)) + cnx * (cj + cny * ck)]
        vals[i + nx * (j + ny * k)] = Math.abs(c) > far ? c : f(min.x + i * h, min.y + j * h, min.z + k * h)
      }
    }
  }
  const cx = nx - 1
  const cy = ny - 1
  const cz = nz - 1
  const cellVert = new Int32Array(cx * cy * cz).fill(-1)
  const pos: number[] = []
  const at = (i: number, j: number, k: number) => vals[i + nx * (j + ny * k)]
  const EDGES = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ]
  const g = new Float64Array(8)
  for (let k = 0; k < cz; k++)
    for (let j = 0; j < cy; j++)
      for (let i = 0; i < cx; i++) {
        let mask = 0
        for (let c = 0; c < 8; c++) {
          const v = at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))
          g[c] = v
          if (v < 0) mask |= 1 << c
        }
        if (mask === 0 || mask === 255) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let n = 0
        for (const [a, b] of EDGES) {
          const va = g[a]
          const vb = g[b]
          if (va < 0 === vb < 0) continue
          const t = va / (va - vb)
          sx += (a & 1) + ((b & 1) - (a & 1)) * t
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t
          n++
        }
        cellVert[i + cx * (j + cy * k)] = pos.length / 3
        pos.push(min.x + (i + sx / n) * h, min.y + (j + sy / n) * h, min.z + (k + sz / n) * h)
      }
  const idx: number[] = []
  const cell = (i: number, j: number, k: number) => cellVert[i + cx * (j + cy * k)]
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) idx.push(a, d, c, a, c, b)
    else idx.push(a, b, c, a, c, d)
  }
  for (let k = 0; k < cz; k++)
    for (let j = 0; j < cy; j++)
      for (let i = 0; i < cx; i++) {
        if (cell(i, j, k) < 0) continue
        const inside = at(i, j, k) < 0
        if (j > 0 && k > 0 && inside !== at(i + 1, j, k) < 0) quad(cell(i, j, k), cell(i, j - 1, k), cell(i, j - 1, k - 1), cell(i, j, k - 1), !inside)
        if (i > 0 && k > 0 && inside !== at(i, j + 1, k) < 0) quad(cell(i, j, k), cell(i - 1, j, k), cell(i - 1, j, k - 1), cell(i, j, k - 1), inside)
        if (i > 0 && j > 0 && inside !== at(i, j, k + 1) < 0) quad(cell(i, j, k), cell(i - 1, j, k), cell(i - 1, j - 1, k), cell(i, j - 1, k), !inside)
      }
  const positions = new Float32Array(pos)
  const normals = new Float32Array(pos.length)
  const e = h * 0.5
  for (let q = 0; q < pos.length; q += 3) {
    const x = pos[q]
    const y = pos[q + 1]
    const z = pos[q + 2]
    const gx = f(x + e, y, z) - f(x - e, y, z)
    const gy = f(x, y + e, z) - f(x, y - e, z)
    const gz = f(x, y, z + e) - f(x, y, z - e)
    const l = Math.hypot(gx, gy, gz) || 1
    normals[q] = gx / l
    normals[q + 1] = gy / l
    normals[q + 2] = gz / l
  }
  return { positions, normals, indices: new Uint32Array(idx) }
}

/** The mannequin as a mesh: build it once per body. */
export function buildBodyMesh(b: BodyModel, voxelMm = 6): Mesh3 {
  const reach = Math.max(...b.arms.map((a) => Math.abs(a.wrist.x) + 70), b.shoulderX + 80)
  return surfaceNets((x, y, z) => bodySdf(b, x, y, z), v3(-reach, -4, -240), v3(reach, b.topY, 260), voxelMm)
}

// ── Cloth: rings, folds, seams ──────────────────────────────────────────────

interface FoldStyle {
  n: number
  seed: number
}

const foldPhase = (t: number, s: FoldStyle) =>
  s.n * t + 1.1 * Math.sin(t + s.seed) + 0.7 * Math.sin(2 * t + s.seed * 1.7) + 0.5 * Math.sin(3 * t + s.seed * 2.3) + 0.35 * Math.sin(5 * t + s.seed * 0.4)
const foldMod = (t: number, s: FoldStyle) => 0.72 + 0.18 * Math.sin(2 * t + s.seed * 0.7) + 0.12 * Math.sin(3 * t + s.seed * 1.3) + 0.08 * Math.sin(7 * t + s.seed)
/** How many folds round a garment this wide: wide skirts fall in fewer, deeper folds than pleats. */
const foldCount = (round: number, min: number, max: number) => clamp(Math.round(Math.sqrt(Math.max(0, round)) * 0.27), min, max)
/** Rounded crests, pinched troughs: how cloth folds hang. */
const foldProfile = (phi: number) => 2 * Math.abs(Math.cos(phi / 2)) - 1

interface Draped {
  r: Float64Array
  base: Float64Array
  ao: Float64Array
  /** How far each point stands out (+) or in (−) in its fold. */
  fold: Float64Array
}

/**
 * One ring of cloth: on the body (`hull`), hanging from the ring above (`prev`), and as long
 * round as the pattern (`T`): narrower pulls in toward the body, wider flares and folds.
 */
function drapeRing(
  hull: Float64Array,
  prev: Float64Array | null,
  T: number | null,
  flareOK: number,
  style: FoldStyle,
  gather = 0,
  /** The most the cloth can stand out from what it hangs from (mm): it hangs, it doesn't fly. */
  maxOut = Infinity,
): Draped {
  const M = hull.length
  const ones = new Float64Array(M).fill(1)
  const base = new Float64Array(M)
  for (let i = 0; i < M; i++) base[i] = prev ? Math.max(hull[i], prev[i]) : hull[i]
  const none = new Float64Array(M)
  if (T == null) return { r: hull.slice(), base: hull.slice(), ao: ones, fold: none }
  const Pb = polarPerimeter(base)
  if (T <= Pb) {
    if (polarPerimeter(hull) >= T) return { r: hull.slice(), base: hull.slice(), ao: ones, fold: none }
    // Narrower than what it hangs from: the same shape, smaller (it hangs straight), but never
    // inside the body.
    let lo = 0
    let hi = 1
    const r = new Float64Array(M)
    const at = (k: number) => {
      for (let i = 0; i < M; i++) r[i] = Math.max(hull[i], base[i] * k)
      return polarPerimeter(r)
    }
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2
      if (at(mid) < T) lo = mid
      else hi = mid
    }
    at(lo)
    return { r, base: r.slice(), ao: ones, fold: none }
  }
  // A little extra width is just room (the cloth stands off the body); folds take the rest.
  // Room hangs straight down from the bust or the hips: it shows most at the sides.
  // (The ring below hangs from the shape before the room: room is not handed down.)
  const hang = base.slice()
  const room = Math.min(T - Pb, Pb * 0.07)
  if (room > 0) {
    const w = new Float64Array(M)
    for (let i = 0; i < M; i++) w[i] = 0.55 + 0.45 * Math.cos((TAU * i) / M) ** 2
    const orig = base.slice()
    let lo = 0
    let hi = 0.5
    for (let k = 0; k < 20; k++) {
      const mid = (lo + hi) / 2
      for (let i = 0; i < M; i++) base[i] = orig[i] * (1 + mid * w[i])
      if (polarPerimeter(base) < Pb + room) lo = mid
      else hi = mid
    }
    for (let i = 0; i < M; i++) base[i] = orig[i] * (1 + lo * w[i])
  }
  const PbRoomy = polarPerimeter(base)
  if (T <= PbRoomy + 0.5) return { r: base.slice(), base: hang, ao: ones, fold: none }
  const mod = new Float64Array(M)
  const prof = new Float64Array(M)
  // Gathered into a band, the cloth makes many small close folds; lower down they open out
  // into the larger folds (gather = 1 right under the band, 0 well below it).
  const fine: FoldStyle = { n: style.n * 4, seed: style.seed + 7.7 }
  for (let i = 0; i < M; i++) {
    const t = (TAU * i) / M
    mod[i] = lerp(foldMod(t, style), 0.75 + 0.25 * foldMod(t, fine), gather)
    prof[i] = lerp(foldProfile(foldPhase(t, style)), foldProfile(foldPhase(t, fine)), gather)
  }
  const meanR = PbRoomy / TAU
  const aMax = ((TAU * meanR) / lerp(style.n, fine.n, gather)) * 0.48
  const r = new Float64Array(M)
  const build = (flare: number, a: number) => {
    // (Folds deeper than usual go in, not out: the ridges stay where the cloth hangs.)
    const inset = Math.max(0, a - aMax)
    for (let i = 0; i < M; i++) r[i] = Math.max(hull[i], base[i] * (1 + flare) - inset + a * mod[i] * prof[i])
    return polarPerimeter(r)
  }
  const maxFlare = maxOut / meanR
  let flare = Math.min(maxFlare, (flareOK * 0.45 * (T - PbRoomy)) / PbRoomy)
  let a = aMax
  const solve = (lo: number, hi: number, f: (v: number) => number) => {
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2
      if (f(mid) < T) lo = mid
      else hi = mid
    }
    return lo
  }
  if (build(flare, aMax) >= T) a = solve(0, aMax, (v) => build(flare, v))
  else {
    // Wider still: it stands out further (as far as it may), then the folds deepen.
    if (flareOK > 0 && flare < maxFlare) {
      const top = Math.min(flare + 4, maxFlare)
      flare = build(top, aMax) >= T ? solve(flare, top, (v) => build(v, aMax)) : top
    }
    if (build(flare, aMax) < T && flare >= maxFlare - 1e-9) a = solve(aMax, aMax * 2.2, (v) => build(flare, v))
  }
  build(flare, a)
  const ao = new Float64Array(M)
  const depth = Math.min(1, a / Math.max(1, aMax))
  const fold = new Float64Array(M)
  for (let i = 0; i < M; i++) {
    ao[i] = 1 - 0.42 * depth * ((1 - prof[i]) / 2) * mod[i]
    fold[i] = a * mod[i] * prof[i]
  }
  return { r, base: hang, ao, fold }
}

/**
 * A line pressed into (or, with negative depth, raised on) the cloth: seams, darts, creases.
 * Points are (angle round the body, height or distance along the limb).
 */
interface Groove {
  pts: { t: number; u: number }[]
  depth: number
  width: number
  /** A dart: deepest at the seam, fading toward its point. */
  fade?: boolean
}

function grooveAt(gs: Groove[], theta: number, u: number, R: number): number {
  let total = 0
  for (const g of gs) {
    for (let k = 0; k + 1 < g.pts.length; k++) {
      const a = g.pts[k]
      const b = g.pts[k + 1]
      if (u > Math.max(a.u, b.u) + g.width * 3 || u < Math.min(a.u, b.u) - g.width * 3) continue
      const ax = wrap(a.t - theta) * R
      const ay = a.u - u
      const bx = wrap(b.t - theta) * R
      const by = b.u - u
      const ex = bx - ax
      const ey = by - ay
      const L = ex * ex + ey * ey
      const s = L > 0 ? clamp(-(ax * ex + ay * ey) / L, 0, 1) : 0
      const dx = ax + ex * s
      const dy = ay + ey * s
      const d2 = dx * dx + dy * dy
      if (d2 > g.width * g.width * 9) continue
      total += g.depth * (g.fade ? 1 - s * 0.75 : 1) * Math.exp(-d2 / (g.width * g.width))
    }
  }
  return total
}

/**
 * Even rings out up and down ([1 2 1] passes), keeping the first and last as they are (the
 * top edge, the hem, the join to the seat) and never pulling cloth inside the body.
 */
function smoothRings(rs: Draped[], hulls: Float64Array[], keepStart = 0, passes = 8) {
  const K = rs.length
  if (K < 4) return
  const M = rs[0].r.length
  for (let pass = 0; pass < passes; pass++) {
    const r0 = rs.map((d) => d.r.slice())
    const a0 = rs.map((d) => d.ao.slice())
    const f0 = rs.map((d) => d.fold.slice())
    for (let k = Math.max(1, keepStart); k < K - 1; k++)
      for (let i = 0; i < M; i++) {
        rs[k].r[i] = Math.max(hulls[k][i], (r0[k - 1][i] + 2 * r0[k][i] + r0[k + 1][i]) / 4)
        rs[k].ao[i] = (a0[k - 1][i] + 2 * a0[k][i] + a0[k + 1][i]) / 4
        rs[k].fold[i] = (f0[k - 1][i] + 2 * f0[k][i] + f0[k + 1][i]) / 4
      }
  }
}

interface Ring {
  pts: V3[]
  c: V3
  ao: number[]
}

/** Cloth with thickness from rings of points: outside, inside (darker) and rolled edges. */
function buildShell(
  rings: Ring[],
  o: {
    thick?: number
    closed?: boolean
    rimStart?: boolean
    rimEnd?: boolean
    inner?: number
    /** The ring whose middle point decides which side is outside (default: the middle ring). */
    testRing?: number
  } = {},
): Mesh3 {
  const thick = o.thick ?? 2
  const closed = o.closed ?? true
  const K = rings.length
  const M = rings[0].pts.length
  const pos: number[] = []
  const col: number[] = []
  for (const r of rings)
    r.pts.forEach((p, i) => {
      pos.push(p.x, p.y, p.z)
      const s = r.ao[i]
      col.push(s, s, s)
    })
  const inner = K * M
  const shadeIn = o.inner ?? 0.62
  for (const r of rings)
    r.pts.forEach((p, i) => {
      const toC = unit(sub(r.c, p))
      pos.push(p.x + toC.x * thick, p.y + toC.y * thick, p.z + toC.z * thick)
      const s = r.ao[i] * shadeIn
      col.push(s, s, s)
    })
  const idx: number[] = []
  const cols = closed ? M : M - 1
  // Which way round makes the outside face outward?
  let flip: boolean
  {
    const k = o.testRing ?? Math.floor(K / 2)
    const i0 = o.testRing == null ? 0 : Math.floor(M / 2)
    const k2 = k + 1 < K ? k + 1 : k - 1
    const a = rings[k].pts[i0]
    const b = rings[k].pts[(i0 + 1) % M]
    const c = rings[k2].pts[i0]
    const n = cross(sub(b, a), sub(c, a))
    flip = dot(n, sub(a, rings[k].c)) < 0
    if (k2 < k) flip = !flip
  }
  const tri = (a: number, b: number, c: number, out: boolean) => {
    if (out !== flip) idx.push(a, b, c)
    else idx.push(a, c, b)
  }
  for (let k = 0; k + 1 < K; k++)
    for (let i = 0; i < cols; i++) {
      const j = (i + 1) % M
      const a = k * M + i
      const b = k * M + j
      const c = (k + 1) * M + i
      const d = (k + 1) * M + j
      tri(a, b, c, true)
      tri(b, d, c, true)
      tri(inner + a, inner + b, inner + c, false)
      tri(inner + b, inner + d, inner + c, false)
    }
  const rimRing = (k: number, atStart: boolean) => {
    for (let i = 0; i < cols; i++) {
      const j = (i + 1) % M
      const a = k * M + i
      const b = k * M + j
      tri(a, inner + a, b, atStart)
      tri(b, inner + a, inner + b, atStart)
    }
  }
  if (o.rimStart ?? true) rimRing(0, true)
  if (o.rimEnd ?? true) rimRing(K - 1, false)
  if (!closed) {
    for (let k = 0; k + 1 < K; k++) {
      for (const [i, atStart] of [
        [0, false],
        [M - 1, true],
      ] as const) {
        const a = k * M + i
        const c = (k + 1) * M + i
        tri(a, c, inner + a, atStart)
        tri(c, inner + c, inner + a, atStart)
      }
    }
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col), indices: new Uint32Array(idx) }
}

function ringFromPolar(r: ArrayLike<number>, y: number, cx = 0, cz = 0, ao?: ArrayLike<number>): Ring {
  const M = r.length
  const pts: V3[] = []
  for (let i = 0; i < M; i++) {
    const t = (TAU * i) / M
    pts.push(v3(cx + r[i] * Math.cos(t), y, cz + r[i] * Math.sin(t)))
  }
  return { pts, c: v3(cx, y, cz), ao: ao ? Array.from(ao) : new Array(M).fill(1) }
}

/** Knit ribbing: fine lengthwise ridges on a band. */
function ribRings(rs: Ring[], amp: number, taper = false) {
  // The same number of ribs on every ring (from their average length): ribs run straight across
  // the band, not twisting from ring to ring.
  let per = 0
  for (const r of rs) {
    const n = r.pts.length
    for (let i = 0; i < n; i++) per += len(sub(r.pts[(i + 1) % n], r.pts[i]))
  }
  const ribs = Math.round(per / rs.length / 5.5)
  rs.forEach((r, k) => {
    const n = r.pts.length
    // (Tapered: the edges of a folded band are smooth, the ribs show across its face.)
    const a = taper ? amp * Math.sin((Math.PI * k) / Math.max(1, rs.length - 1)) : amp
    r.pts = r.pts.map((p, i) => add(p, mul(unit(sub(p, r.c)), a * Math.sin((TAU * i * ribs) / n))))
  })
}

/** The body's outline at a height, round the centre line (torso, legs, and the shoulders). */
function bodyHull(b: BodyModel, y: number, M: number, withArms: boolean): Float64Array {
  const pts: XY[] = []
  const last = b.stations[b.stations.length - 1].y
  if (y >= b.stations[0].y && y <= last) pts.push(...torsoPoints(b, y, 120))
  if (y <= b.legs[0][0].a.y + b.legs[0][0].ra)
    for (const side of [0, 1] as const) {
      const l = legAt(b, side, y)
      if (!l) continue
      // (+4: where the thigh blends into the hip the surface swells a little.)
      const rr = l.r + 4
      for (let k = 0; k < 40; k++) pts.push({ x: l.c.x + rr * Math.cos((TAU * k) / 40), y: l.c.y + rr * Math.sin((TAU * k) / 40) })
    }
  if (withArms && y >= b.shoulderY - 70)
    for (const a of b.arms) {
      // The top of the arm, under the cloth at the shoulder.
      const dy = y - a.joint.y
      const R = a.rTop * 1.12
      if (Math.abs(dy) < R) {
        const rr = Math.sqrt(R * R - dy * dy)
        for (let k = 0; k < 24; k++) pts.push({ x: a.joint.x + rr * Math.cos((TAU * k) / 24), y: a.joint.z + rr * Math.sin((TAU * k) / 24) })
      }
    }
  if (pts.length < 3) return new Float64Array(M)
  // Cloth rounds over corners (the bust points, the shoulder): soften them a little.
  const h = polarRadii(convexHull(pts), M)
  for (let pass = 0; pass < 4; pass++) {
    const c = h.slice()
    for (let i = 0; i < M; i++) h[i] = Math.max(c[i] - 1.5, (c[(i - 1 + M) % M] + 2 * c[i] + c[(i + 1) % M]) / 4)
  }
  return h
}

// ── Reading the pattern ─────────────────────────────────────────────────────

const edgeNames = (p: PatternPiece) => p.points.map((pt) => p.edgeLabels?.[pt.id] ?? '')
const has = (p: PatternPiece, name: string) => edgeNames(p).includes(name)
const multiplicity = (p: PatternPiece) => Math.max(1, Math.round(p.cutCount ?? 1)) * (p.cutOnFold ? 2 : 1)

function bbox(poly: XY[]) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const q of poly) {
    minX = Math.min(minX, q.x)
    minY = Math.min(minY, q.y)
    maxX = Math.max(maxX, q.x)
    maxY = Math.max(maxY, q.y)
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
}

/** The darts' wedges: sewn away, so not part of the garment's width. */
function dartWedges(p: PatternPiece): XY[][] {
  const out: XY[][] = []
  for (const d of p.darts ?? []) {
    const w = dartWedge(p, d)
    // Darts running up and down take width away; those across (a bust dart from the side
    // seam) take length, not width.
    if (w && Math.abs(w.dartPoint.y - w.apex.y) > Math.abs(w.dartPoint.x - w.apex.x)) out.push([w.leg1, w.dartPoint, w.leg2])
  }
  return out
}

/** Width of the piece along the horizontal line at y (all inside stretches, up to xMax). */
export function widthAtY(poly: XY[], y: number, xMax = Infinity): number {
  const xs: number[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y))
  }
  xs.sort((p, q) => p - q)
  let w = 0
  for (let i = 0; i + 1 < xs.length; i += 2) w += Math.max(0, Math.min(xs[i + 1], xMax) - xs[i])
  return w
}

function edgePolyline(p: PatternPiece, names: string[]): XY[] {
  const n = p.points.length
  const out: XY[] = []
  for (let i = 0; i < n; i++) {
    if (!names.includes(p.edgeLabels?.[p.points[i].id] ?? '')) continue
    out.push(...flattenPoints([p.points[i], p.points[(i + 1) % n]], false, 24))
  }
  return out
}

function edgeLength(p: PatternPiece, name: string): number {
  const line = edgePolyline(p, [name])
  let s = 0
  for (let i = 0; i + 1 < line.length; i++) s += Math.hypot(line[i + 1].x - line[i].x, line[i + 1].y - line[i].y)
  return s
}

function distToPolyline(q: XY, line: XY[]): number {
  let best = Infinity
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]
    const b = line[i + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const L = dx * dx + dy * dy
    const t = L > 0 ? clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / L, 0, 1) : 0
    best = Math.min(best, Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t))
  }
  return best
}

function insidePoly(poly: XY[], q: XY): boolean {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}

/**
 * Widths of a skirt panel by distance from its waist seam, in `step` mm bands: the area of each
 * band divided by its depth. Works for straight, A-line, gored and circle panels alike.
 */
/**
 * A wrap front runs on past the centre front: that part lies over the other front and adds
 * nothing to the round. Its width is the short level edge either side of the wrap edge.
 */
function wrapOverlap(p: PatternPiece): number {
  const names = edgeNames(p)
  const n = p.points.length
  const k = names.indexOf('Wrap edge')
  if (k < 0) return 0
  const seg = (j: number) => {
    const a = p.points[(j + n) % n]
    const b = p.points[(j + 1 + n) % n]
    return Math.abs(b.y - a.y) < Math.abs(b.x - a.x) * 0.3 ? Math.hypot(b.x - a.x, b.y - a.y) : Infinity
  }
  const lap = Math.min(seg(k - 1), seg(k + 1))
  return Number.isFinite(lap) ? Math.min(lap, bbox(flattenPoints(p.points, true, 8)).w * 0.45) : 0
}

export function widthsFromEdge(p: PatternPiece, anchor: XY[], step = 10): number[] {
  const poly = flattenPoints(p.points, true, 16)
  const wedges = dartWedges(p)
  const bb = bbox(poly)
  const cell = Math.max(3, Math.sqrt((bb.w * bb.h) / 40000))
  const bands: number[] = []
  for (let y = bb.minY + cell / 2; y < bb.maxY; y += cell) {
    for (let x = bb.minX + cell / 2; x < bb.maxX; x += cell) {
      const q = { x, y }
      if (!insidePoly(poly, q) || wedges.some((w) => insidePoly(w, q))) continue
      const k = Math.floor(distToPolyline(q, anchor) / step)
      bands[k] = (bands[k] ?? 0) + cell * cell
    }
  }
  return Array.from({ length: bands.length }, (_, k) => (bands[k] ?? 0) / step)
}

type Role =
  | 'skirt'
  | 'bodice'
  | 'top'
  | 'sleeve'
  | 'trouser'
  | 'waistband'
  | 'hemband'
  | 'cuff'
  | 'neckband'
  | 'collar'
  | 'hood'
  | 'kangaroo'
  | 'chestPocket'
  | 'beltLoops'
  | 'welt'
  | 'inside'

export function roleOf(p: PatternPiece): Role | null {
  if (!p.closed || p.points.length < 3) return null
  const name = p.name
  if (has(p, 'Sleeve cap')) return 'sleeve'
  // A raglan sleeve: no cap, its seams run up to the neckline.
  if (has(p, 'Raglan seam') && has(p, 'Underarm seam')) return 'sleeve'
  if (has(p, 'Crotch seam')) return 'trouser'
  if (/pocket bag|facing|fly shield|interfacing|lining|sleeve placket/i.test(name)) return 'inside'
  if (/waistband/i.test(name)) return 'waistband'
  if (/hem band/i.test(name)) return 'hemband'
  if (/cuff/i.test(name)) return 'cuff'
  if (/neckband|neck band|binding/i.test(name)) return 'neckband'
  if (/collar/i.test(name)) return 'collar'
  if (/\bhood\b/i.test(name)) return 'hood'
  if (/kangaroo/i.test(name)) return 'kangaroo'
  if (/chest pocket|patch pocket/i.test(name)) return 'chestPocket'
  if (/belt loop/i.test(name)) return 'beltLoops'
  if (/^welt$/i.test(name)) return 'welt'
  const armhole = has(p, 'Armhole') || has(p, 'Sleeve hem') || has(p, 'Raglan seam')
  if (armhole && has(p, 'Waist')) return 'bodice'
  if (armhole && (has(p, 'Hem') || has(p, 'Band seam'))) return 'top'
  if ((has(p, 'Waist') || has(p, 'Casing')) && has(p, 'Hem') && !has(p, 'Neckline')) return 'skirt'
  return null
}

/** Garment distance-round by height (10 mm steps), summed over the torso pieces. */
class Profile {
  readonly map = new Map<number, number>()
  add(y: number, w: number) {
    const k = Math.round(y / 10)
    this.map.set(k, (this.map.get(k) ?? 0) + w)
  }
  at(y: number): number | null {
    const k0 = Math.floor(y / 10)
    const a = this.map.get(k0)
    const b = this.map.get(k0 + 1)
    if (a != null && b != null) return lerp(a, b, y / 10 - k0)
    return a ?? b ?? null
  }
  /** Even out sampling noise (moving average over ±radius steps). */
  smooth(radius: number) {
    const ks = [...this.map.keys()].sort((a, b) => a - b)
    const src = new Map(this.map)
    for (const k of ks) {
      let s = 0
      let n = 0
      for (let d = -radius; d <= radius; d++) {
        const v = src.get(k + d)
        if (v != null) {
          s += v
          n++
        }
      }
      this.map.set(k, s / n)
    }
  }
  /** The last samples at a hem only partly cover their step: don't let them pull the hem in. */
  fixTail(count: number) {
    const ks = [...this.map.keys()].sort((a, b) => a - b)
    for (let j = Math.min(count, ks.length - 1) - 1; j >= 0; j--) {
      const k = ks[j]
      const above = this.map.get(ks[j + 1])!
      this.map.set(k, Math.max(this.map.get(k)!, above))
    }
  }
  range(): [number, number] | null {
    if (!this.map.size) return null
    const ks = [...this.map.keys()]
    return [Math.min(...ks) * 10, Math.max(...ks) * 10]
  }
}

// ── The garment ─────────────────────────────────────────────────────────────

export function buildGarment3D(pieces: PatternPiece[], m: BodyMeasurements, body: BodyModel = buildBodyModel(m)): Garment3D {
  const B = body
  const used: string[] = []
  const inside: string[] = []
  const skipped: string[] = []
  const torso = new Profile()
  let torsoTop = -Infinity
  const roles = new Map<PatternPiece, Role>()
  for (const p of pieces) {
    const role = roleOf(p)
    if (!role) {
      if (p.closed && p.points.length >= 3) skipped.push(p.name)
      continue
    }
    roles.set(p, role)
    if (role === 'inside') inside.push(p.name)
    else used.push(p.name)
  }
  const byRole = (r: Role) => [...roles.entries()].filter(([, role]) => role === r).map(([p]) => p)
  const skirts = byRole('skirt')
  const uppers = [...byRole('bodice'), ...byRole('top')]
  const trousers = byRole('trouser')
  const sleevePiece = byRole('sleeve')[0] ?? null
  const kimono = uppers.some((p) => has(p, 'Sleeve hem'))
  const grooves: Groove[] = []
  const ease = 6

  // Skirts: measured from the waist seam down (circle skirts too).
  // Each piece's lowest levels (its width at the hem, steady over the last few samples).
  const tailSamples = new Map<PatternPiece, { y: number; w: number }[]>()
  const track = (p: PatternPiece, y: number, w: number) => {
    const list = tailSamples.get(p) ?? []
    list.push({ y, w })
    tailSamples.set(p, list)
  }
  for (const p of skirts) {
    const anchor = edgePolyline(p, ['Waist', 'Casing'])
    const widths = widthsFromEdge(p, anchor, 10)
    const mult = multiplicity(p)
    const lap = wrapOverlap(p)
    widths.forEach((w, k) => {
      torso.add(B.waistY - (k + 0.5) * 10, Math.max(0, w - lap) * mult)
      track(p, B.waistY - (k + 0.5) * 10, Math.max(0, w - lap) * mult)
    })
    torsoTop = Math.max(torsoTop, B.waistY)
  }

  // Bodices and tops stand upright: measure across, level by level.

  const upperInfo: { p: PatternPiece; anchorY: number; anchorBodyY: number }[] = []
  for (const p of uppers) {
    const role = roles.get(p)
    const poly = flattenPoints(p.points, true, 16)
    const names = edgeNames(p)
    const n = p.points.length
    const sideStart = names.indexOf('Side seam')
    let k = sideStart
    while (k >= 0 && names[(k + 1) % n] === 'Side seam') k = (k + 1) % n
    let sideTop = p.points[Math.max(0, sideStart)]
    const sideBottom = p.points[(Math.max(0, k) + 1) % n]
    if (kimono) {
      // Cut in one with the sleeve: the side seam curves out along the underarm first. The body
      // starts where it turns straight down.
      for (let j = sideStart; j >= 0 && j !== (k + 1) % n; j = (j + 1) % n) {
        const a = p.points[j]
        const b2 = p.points[(j + 1) % n]
        if (Math.abs(b2.x - a.x) < Math.abs(b2.y - a.y) * 0.25) {
          sideTop = a
          break
        }
      }
    }
    const anchorY = role === 'bodice' ? sideBottom.y : sideTop.y
    const anchorBodyY = role === 'bodice' ? B.waistY : B.underarmY - (kimono ? 30 : 20)
    const xMax = kimono ? sideTop.x + 2 : Infinity
    const bb = bbox(poly)
    const wedges = dartWedges(p)
    for (let y = bb.minY + 1; y < bb.maxY; y += 10) {
      const w = widthAtY(poly, y, xMax) - wedges.reduce((s2, wd) => s2 + widthAtY(wd, y), 0)
      torso.add(anchorBodyY + (anchorY - y), Math.max(0, w) * multiplicity(p))
      track(p, anchorBodyY + (anchorY - y), Math.max(0, w) * multiplicity(p))
    }
    torsoTop = Math.max(torsoTop, anchorBodyY + (anchorY - bb.minY))
    upperInfo.push({ p, anchorY, anchorBodyY })
  }

  // Trousers: each leg is a front and a back; above the crotch both legs go round the hips.
  const legLevels = new Map<number, { round: number; leg: number }>()
  let legHemY = Infinity
  for (const p of trousers) {
    const poly = flattenPoints(p.points, true, 16)
    const names = edgeNames(p)
    const top = p.points[Math.max(0, names.indexOf('Side seam'))].y
    const bb = bbox(poly)
    legHemY = Math.min(legHemY, B.waistY - (bb.maxY - top))
    const wedges = dartWedges(p)
    // The fly extension folds under: not part of the round.
    const fly = edgePolyline(p, ['Fly extension'])
    const flyBox = fly.length ? bbox(fly) : null
    for (let y = top + 1; y < bb.maxY; y += 10) {
      const h = Math.round((B.waistY - (y - top)) / 10) * 10
      const flyW = flyBox && y >= flyBox.minY && y <= flyBox.maxY ? flyBox.w : 0
      const w = Math.max(0, widthAtY(poly, y) - flyW - wedges.reduce((s2, wd) => s2 + widthAtY(wd, y), 0))
      const e = legLevels.get(h) ?? { round: 0, leg: 0 }
      e.round += w * 2
      e.leg += w
      legLevels.set(h, e)
    }
  }
  legHemY = Math.max(legHemY, B.ankleY + 10)
  if (trousers.length) {
    let hipRound = Infinity
    const sorted = [...legLevels.entries()].sort((a, b) => b[0] - a[0])
    for (const [h, e] of sorted) if (h >= B.hipY) hipRound = e.round
    for (const [h, e] of sorted) if (h >= B.crotchY) torso.add(h, h < B.hipY ? Math.min(e.round, hipRound) : e.round)
    torsoTop = Math.max(torsoTop, B.waistY)
  }

  // Pieces that end higher than the others (a front cut longer for the bust, a curved hem):
  // carry their last width down to the lowest hem of the same kind of piece, or the round
  // halves there. (A bodice ends at the waist seam: the skirt carries on below it.)
  const tails = new Map<PatternPiece, { y: number; w: number }>()
  for (const [p, list] of tailSamples) {
    const low = [...list].sort((a, b) => a.y - b.y).slice(0, 3)
    if (low.length) tails.set(p, { y: low[0].y, w: Math.max(...low.map((q) => q.w)) })
  }
  if (!trousers.length) {
    for (const role of new Set(roles.values())) {
      const group = [...tails].filter(([p]) => roles.get(p) === role).map(([, t]) => t)
      if (group.length < 2) continue
      const lowest = Math.min(...group.map((t) => t.y))
      for (const t of group)
        for (let y = t.y - 10; y > lowest - 5; y -= 10) torso.add(y, t.w * (1 - smooth(0, 120, t.y - y) * 0.15))
    }
  }
  if (!trousers.length) torso.fixTail(3)
  torso.smooth(3)
  const range = torso.range()
  const cloth: ClothPart[] = []
  const buttons: Garment3D['buttons'] = []
  const cut: CutShape = { neck: null, armhole: null }
  if (!range) return { cloth, buttons, cut, centreY: B.waistY, heightMm: B.topY, span: { top: B.napeY, bottom: B.crotchY }, used, inside, skipped, handsCovered: 0 }
  const reachesShoulders = torsoTop > B.underarmY + 20
  const topY = reachesShoulders ? B.napeY + 5 : Math.min(torsoTop, B.napeY)
  // Trouser legs split off a little above the crotch: the turn in under the seat then falls
  // inside each leg's own smooth start, not on the join.
  const legTopY = B.crotchY + 60
  const hemY = trousers.length ? legTopY : Math.max(range[0], B.ankleY + 20)

  // ── Seams, darts and stitching pressed into the cloth ──
  const vertical = (t: number, depth = 0.9, width = 2.2, from = topY, to = hemY): Groove => ({
    pts: [
      { t, u: from },
      { t, u: to },
    ],
    depth,
    width,
  })
  const horizontal = (u: number, depth = 0.8, width = 2): Groove => ({
    pts: Array.from({ length: 25 }, (_, k) => ({ t: -Math.PI + (TAU * k) / 24, u })),
    depth,
    width,
  })
  if ([...skirts, ...uppers, ...trousers].some((p) => has(p, 'Side seam'))) grooves.push(vertical(0), vertical(Math.PI))
  const frontOpening = uppers.some((p) => has(p, 'Front opening'))
  const fronts = [...skirts, ...uppers].filter((p) => /front/i.test(p.name))
  const backs = [...skirts, ...uppers].filter((p) => /back/i.test(p.name))
  if (fronts.some((p) => !p.cutOnFold && !has(p, 'Wrap edge')) && !frontOpening) grooves.push(vertical(Math.PI / 2))
  if (backs.some((p) => !p.cutOnFold)) {
    const onlySkirt = !backs.some((p) => !p.cutOnFold && uppers.includes(p))
    grooves.push(vertical(-Math.PI / 2, 0.9, 2.2, onlySkirt ? B.waistY : topY, hemY))
  }
  if (trousers.length) grooves.push(vertical(-Math.PI / 2, 0.9, 2.2, B.waistY, hemY), vertical(Math.PI / 2, 0.9, 2.2, B.waistY - 190, hemY))
  const gores = skirts.filter((p) => has(p, 'Gore seam'))
  if (gores.length) {
    const n = gores.reduce((s, p) => s + multiplicity(p), 0)
    for (let k = 0; k < n; k++) grooves.push(vertical(Math.PI / 2 + (TAU * (k + 0.5)) / n, 0.9, 2.2, B.waistY, hemY))
  }
  if (skirts.length && uppers.some((p) => roles.get(p) === 'bodice')) grooves.push(horizontal(B.waistY, 1.1, 2.2))
  const hemBand = byRole('hemband')[0]
  if (!trousers.length && !hemBand) grooves.push(horizontal(hemY + 22, 0.45, 1.4))
  if ([...skirts, ...trousers].some((p) => has(p, 'Casing'))) grooves.push(horizontal(B.waistY - 32, 0.5, 1.4))
  if (frontOpening) {
    // A button stand: stitching either side of the centre front.
    const off = 16 / 125
    grooves.push(vertical(Math.PI / 2 - off, 0.6, 1.4), vertical(Math.PI / 2 + off, 0.6, 1.4))
  }
  // Darts, from the pieces themselves: front and back, mirrored.
  for (const p of [...skirts, ...uppers]) {
    if (!p.darts?.length) continue
    const front = /front/i.test(p.name)
    if (!front && !/back/i.test(p.name)) continue
    const poly = flattenPoints(p.points, true, 16)
    const info = upperInfo.find((u) => u.p === p)
    const waistLine = skirts.includes(p) ? edgePolyline(p, ['Waist', 'Casing']) : []
    const left = bbox(poly).minX
    const toBody = (q: XY): { t: number; u: number } => {
      const w = Math.max(1, widthAtY(poly, q.y))
      const f = clamp((q.x - left) / w, 0, 1)
      const t = front ? Math.PI / 2 - (f * Math.PI) / 2 : -Math.PI / 2 + (f * Math.PI) / 2
      if (info) return { t, u: info.anchorBodyY + (info.anchorY - q.y) }
      let wy = q.y
      let best = Infinity
      for (const w2 of waistLine)
        if (Math.abs(w2.x - q.x) < best) {
          best = Math.abs(w2.x - q.x)
          wy = w2.y
        }
      return { t, u: B.waistY - (q.y - wy) }
    }
    for (const d of p.darts) {
      const w = dartWedge(p, d)
      if (!w) continue
      const a = toBody(w.apex)
      const tip = toBody(w.dartPoint)
      for (const mirror of [false, true]) {
        const mt = (t: number) => (mirror ? (front ? Math.PI - t : -Math.PI - t) : t)
        grooves.push({
          pts: [
            { t: mt(a.t), u: a.u },
            { t: mt(tip.t), u: tip.u },
          ],
          depth: 1.2,
          width: 2,
          fade: true,
        })
      }
    }
  }
  // Fly front: the J of stitching on the wearer's left front.
  const hasFly = trousers.some((p) => has(p, 'Fly extension'))
  if (hasFly) {
    const tx = (x: number) => Math.PI / 2 - x / 150
    grooves.push({
      pts: [
        { t: tx(38), u: B.waistY },
        { t: tx(38), u: B.waistY - 150 },
        { t: tx(24), u: B.waistY - 182 },
        { t: tx(1), u: B.waistY - 192 },
      ],
      depth: 0.7,
      width: 1.4,
    })
  }

  // Raglan seams: from the neckline, a third of the way out, down round to the underarm.
  for (const p of uppers) {
    if (!has(p, 'Raglan seam')) continue
    const front = /front/i.test(p.name)
    if (!front && !/back/i.test(p.name)) continue
    const neckLine = edgePolyline(p, ['Neckline'])
    const depth = neckLine.length ? bbox(neckLine).h : front ? 70 : 20
    const tc = front ? Math.PI / 2 : -Math.PI / 2
    for (const ts of [0, Math.PI]) {
      const toSide = wrap(ts - tc)
      const pts: { t: number; u: number }[] = []
      for (let k = 0; k <= 8; k++) {
        const f = k / 8
        // Steep over the shoulder at first, then round to the side just ahead of the side seam.
        pts.push({ t: tc + toSide * lerp(0.3, 0.9, Math.sqrt(f)), u: lerp(B.napeY - 4 - depth * 0.55, B.underarmY - 15, f) })
      }
      grooves.push({ pts, depth: 1.4, width: 2.8 })
    }
  }

  // ── The torso shell, ring by ring from the top down ──
  const M = 240
  const ys: number[] = []
  // (Finer over the shoulders: there the surface is almost level and coarse rings cut into it.)
  for (let y = topY; y > hemY + 8; y -= y > B.shoulderY - 50 ? 3 : 8) ys.push(y)
  for (let y = hemY + 8; y > hemY; y -= 2) ys.push(y)
  ys.push(hemY)
  const hangStart = uppers.length ? B.bustY : B.waistY + 1
  let maxT = 0
  for (const y of ys) if (y < hangStart) maxT = Math.max(maxT, torso.at(y) ?? 0)
  const torsoStyle: FoldStyle = { n: foldCount(maxT, 7, 22), seed: 1.3 }
  const rings: Ring[] = []
  const radii: Float64Array[] = []
  // (Before seams are pressed in: what collars and hoods lie on. They bridge a seam's groove.)
  const plainRadii: Float64Array[] = []
  let prev: Float64Array | null = null
  const draped: Draped[] = []
  const hulls: Float64Array[] = []
  // (Skirts, and trousers with an elastic casing, can be gathered at the waist.)
  let gatherRatio: number | null = skirts.length || trousers.some((p) => has(p, 'Casing')) ? null : 0
  for (const y of ys) {
    const hull = bodyHull(B, y, M, true)
    for (let i = 0; i < M; i++) hull[i] += ease
    let T = uppers.length && y > B.underarmY - 15 ? null : torso.at(y)
    // Ease into the pattern's width below the underarm, rather than stepping out.
    if (T != null && uppers.length) T = lerp(T, polarPerimeter(hull), smooth(B.underarmY - 110, B.underarmY - 15, y))
    const flareOK = trousers.length ? 0 : skirts.length && y < B.waistY ? smooth(0, 110, B.waistY - y) : smooth(0, 110, hangStart - y)
    // Gathered (much wider than the body at the waist): fine folds under the band.
    if (gatherRatio == null && T != null && y <= B.waistY + 5 && y < hangStart) gatherRatio = T / polarPerimeter(hull)
    const gather = gatherRatio == null ? 0 : clamp((gatherRatio - 1.12) / 0.25, 0, 1) * (1 - smooth(0, 200, B.waistY - y))
    // Hanging from the waist (or the bust), the cloth swings out at most about 22°.
    const hangFrom = skirts.length && y < B.waistY ? B.waistY : hangStart
    const maxOut = y < hangFrom ? 0.33 * (hangFrom - y) + 25 : Infinity
    // Trousers: under the seat the crotch seam draws the cloth in; it does not hang straight down.
    const hangs = y < hangStart && !(trousers.length && y < B.hipY - 20)
    const res = drapeRing(hull, hangs ? prev : null, T, flareOK, torsoStyle, gather, maxOut)
    prev = res.base
    draped.push(res)
    hulls.push(hull)
  }
  // Cloth does not change shape ring by ring: even it out up and down (never inside the body).
  smoothRings(draped, hulls, 0, 20)
  // Where the hands hang into wide cloth, it goes behind them (the hand rests on it); over
  // them only where the body leaves no room. Around the hand it eases in and out again: above
  // and below it, and to either side.
  const elbowY = Math.max(...B.arms.map((a) => a.elbow.y))
  let handsCovered = 0
  const behind: { y: number; i: number; r: number }[] = []
  draped.forEach((res, k) => {
    const y = ys[k]
    if (y > elbowY + 20) return
    const clear = (rr: number, t: number) => handSdf(B, rr * Math.cos(t), y, rr * Math.sin(t)) >= 6
    for (let i = 0; i < M; i++) {
      const t = (TAU * i) / M
      // Is there a hand between the body and the cloth (or through the cloth)?
      let hit = -1
      for (let rr = hulls[k][i]; rr <= res.r[i] + 6; rr += 4)
        if (!clear(rr, t)) {
          hit = rr
          break
        }
      if (hit < 0) continue
      const inn = hit - 4
      if (inn >= hulls[k][i] && clear(inn, t)) behind.push({ y, i, r: Math.min(res.r[i], inn) })
      else {
        let out = hit
        while (!clear(out, t) && out < hit + 200) out += 3
        res.r[i] = Math.max(res.r[i], out)
        handsCovered++
      }
    }
  })
  if (behind.length) {
    const span = M / 4
    draped.forEach((res, k) => {
      const y = ys[k]
      let moved = false
      const eff = new Float64Array(M).fill(Infinity)
      for (const h of behind) {
        const dy = h.y - y
        // Falls past the hand nearly straight, then swings out; eases in from above more quickly.
        const base = h.r + (dy > 0 ? 0.45 * dy : -1.1 * dy)
        if (base > 1e5) continue
        for (let d = -span; d <= span; d++) {
          const i = (h.i + d + M) % M
          const v = base + 0.7 * Math.abs(d) * (TAU / M) * h.r
          if (v < eff[i]) eff[i] = v
        }
      }
      for (let i = 0; i < M; i++)
        if (res.r[i] > eff[i]) {
          res.r[i] = Math.max(hulls[k][i], eff[i])
          moved = true
        }
      if (moved)
        for (let pass = 0; pass < 3; pass++) {
          const c = res.r.slice()
          for (let i = 0; i < M; i++) res.r[i] = Math.max(hulls[k][i], (c[(i - 1 + M) % M] + 2 * c[i] + c[(i + 1) % M]) / 4)
        }
    })
  }
  draped.forEach((res, k) => {
    const y = ys[k]
    plainRadii.push(res.r.slice())
    for (let i = 0; i < M; i++) res.r[i] -= grooveAt(grooves, (TAU * i) / M, y, res.r[i])
    radii.push(res.r)
    const ring = ringFromPolar(res.r, y, 0, 0, res.ao)
    const near = trousers.length || hemBand ? 0 : smooth(hemY + 120, hemY, y)
    if (near > 0)
      ring.pts.forEach((p, i) => {
        // Where the cloth stands out in a fold it hangs a little lower.
        p.y -= near * res.fold[i] * 0.45
      })
    rings.push(ring)
  })
  cloth.push({ name: 'Body', mesh: buildShell(rings, { rimStart: !reachesShoulders, rimEnd: !trousers.length }), cut: reachesShoulders })

  const ringIndex = (y: number) => {
    let k = 0
    while (k + 2 < ys.length && ys[k + 1] > y) k++
    return { k, u: clamp((ys[k] - y) / (ys[k] - ys[k + 1] || 1), 0, 1) }
  }
  /** A point on the torso shell at (x, y), on the front or the back, and its outward direction. */
  const shellPoint = (x: number, y: number, front: boolean): { p: V3; n: V3 } | null => {
    const { k, u } = ringIndex(y)
    for (let i = 0; i < M; i++) {
      const t0 = (TAU * i) / M
      const t1 = (TAU * (i + 1)) / M
      const mid = Math.sin((t0 + t1) / 2)
      if (front ? mid <= 0 : mid >= 0) continue
      const r0 = lerp(radii[k][i], radii[k + 1][i], u)
      const r1 = lerp(radii[k][(i + 1) % M], radii[k + 1][(i + 1) % M], u)
      const x0 = r0 * Math.cos(t0)
      const x1 = r1 * Math.cos(t1)
      if ((x0 - x) * (x1 - x) > 0) continue
      const s = x1 === x0 ? 0 : (x - x0) / (x1 - x0)
      const tm = lerp(t0, t1, s)
      return { p: v3(x, y, lerp(r0 * Math.sin(t0), r1 * Math.sin(t1), s)), n: v3(Math.cos(tm), 0, Math.sin(tm)) }
    }
    return null
  }
  /**
   * A point on the front of the shell, `s` mm round the surface from the centre front (+ to the
   * wearer's left); with `back`, from the centre back.
   */
  const shellPointArc = (s: number, y: number, back = false): { p: V3; n: V3 } | null => {
    const { k, u } = ringIndex(y)
    const at = (i: number) => {
      const j = ((i % M) + M) % M
      const t = (TAU * j) / M
      const rr = lerp(radii[k][j], radii[k + 1][j], u)
      return { x: rr * Math.cos(t), z: rr * Math.sin(t), t }
    }
    const step = s >= 0 ? -1 : 1
    let i = back ? (3 * M) / 4 : M / 4
    let acc = 0
    let p = at(i)
    for (let n = 0; n < M / 2; n++) {
      const q = at(i + step)
      const d = Math.hypot(q.x - p.x, q.z - p.z)
      if (acc + d >= Math.abs(s)) {
        const f = (Math.abs(s) - acc) / (d || 1)
        const tm = p.t + wrap(q.t - p.t) * f
        return { p: v3(lerp(p.x, q.x, f), y, lerp(p.z, q.z, f)), n: v3(Math.cos(tm), 0, Math.sin(tm)) }
      }
      acc += d
      i += step
      p = q
    }
    return null
  }
  const shellRadius = (t: number, y: number, plain = false): number => {
    if (y > ys[0] || y < ys[ys.length - 1]) return 0
    const { k, u } = ringIndex(y)
    const i = angleIndex(t, M)
    const rr = plain ? plainRadii : radii
    return lerp(rr[k][i], rr[k + 1][i], u)
  }
  /** Keep a point outside the torso shell (collars and hoods lie on it). */
  const onShell = (q: V3, gap: number): V3 => {
    const minR = shellRadius(Math.atan2(q.z, q.x), q.y, true) + gap
    const rq = Math.hypot(q.x, q.z)
    return minR > gap && rq < minR ? v3((q.x * minR) / rq, q.y, (q.z * minR) / rq) : q
  }

  // ── Neckline and armholes, from the pattern ──
  if (reachesShoulders) {
    const neckOf = (p: PatternPiece | undefined) => {
      if (!p) return null
      const line = edgePolyline(p, ['Neckline'])
      if (line.length < 2) return null
      const bb = bbox(line)
      // The centre is the piece's left edge (pieces sit anywhere on the page).
      const centre = bbox(flattenPoints(p.points, true, 8)).minX
      return { depth: bb.h, halfW: bb.maxX - Math.max(centre, bb.minX - 2) }
    }
    const frontPiece = uppers.find((p) => /front/i.test(p.name))
    const nf = neckOf(frontPiece)
    const nb = neckOf(uppers.find((p) => /back/i.test(p.name)))
    cut.neck = {
      baseY: B.napeY - 4,
      halfW: Math.max(B.neckR + 6, nf?.halfW ?? nb?.halfW ?? B.neckR + 12),
      front: Math.max(25, nf?.depth ?? 70),
      back: Math.max(8, nb?.depth ?? 20),
    }
    if (!sleevePiece && !kimono) {
      const front = frontPiece ?? uppers[0]
      const shoulderLen = edgeLength(front, 'Shoulder seam')
      const names = edgeNames(front)
      const sideTop = front.points[Math.max(0, names.indexOf('Side seam'))]
      let outer: XY | null = null
      front.points.forEach((pt, i) => {
        if (names[i] === 'Armhole' && (!outer || pt.x > outer.x)) outer = pt
      })
      const depth = outer ? Math.max(60, sideTop.y - (outer as XY).y) : 180
      const under = stationAt(B, B.underarmY)
      const armholeLen = edgeLength(front, 'Armhole') * 2
      const h = depth * 0.95
      cut.armhole = {
        bottomY: B.shoulderY - h,
        topY: B.shoulderY + 6,
        innerX: under.a * 0.62,
        outerX: Math.min(B.shoulderX + 8, cut.neck.halfW + Math.max(25, shoulderLen) * 0.95),
        zc: -8,
        // An oval this tall, about as long round as the armhole.
        rz: clamp(armholeLen / Math.PI - h / 2, 40, 80),
      }
    }
  }

  // ── Trouser legs, carried down from the seat ──
  if (trousers.length) {
    const sortedLevels = [...legLevels.entries()].sort((a, b) => b[0] - a[0])
    const legProfile = new Profile()
    for (const [h, e] of sortedLevels) legProfile.add(h, e.leg)
    legProfile.smooth(3)
    const legWidthAt = (y: number) => legProfile.at(y) ?? 0
    const maxLeg = Math.max(1, ...sortedLevels.filter(([h]) => h <= B.crotchY).map(([, e]) => e.leg))
    const LM = 160
    const seat = rings[rings.length - 1]
    for (const side of [0, 1] as const) {
      const s = side ? 1 : -1
      const style: FoldStyle = { n: foldCount(maxLeg * 1.6, 5, 12), seed: 2.1 + side }
      // The seat's last ring, cut down the middle: where this leg starts.
      const half: XY[] = []
      for (const p of seat.pts) if (s * p.x >= 0) half.push({ x: p.x, y: p.z })
      // (Closed a little past the centre line: the two legs overlap there, no slit between them.)
      half.push({ x: -s * 2, y: Math.min(...half.map((q) => q.y)) }, { x: -s * 2, y: Math.max(...half.map((q) => q.y)) })
      const halfHull = convexHull(half)
      // The seat's own outline on this side (in order round it, closed a little past the centre
      // line, as above): the leg's first rings are exactly this shape, so nothing shows where
      // they meet.
      const outline = (ring: Ring): XY[] => {
        const n = ring.pts.length
        const keep = (p: V3) => s * p.x >= -2
        let first = 0
        while (first < n && !(keep(ring.pts[first]) && !keep(ring.pts[(first - 1 + n) % n]))) first++
        const out: XY[] = []
        for (let k = 0; k < n; k++) {
          const p = ring.pts[(first + k) % n]
          if (!keep(p)) break
          out.push({ x: p.x, y: p.z })
        }
        out.push({ x: -s * 2, y: out[out.length - 1].y }, { x: -s * 2, y: out[0].y })
        return out
      }
      const topC = (legAt(B, side, Math.min(legTopY, B.crotchY + 50)) ?? { c: { x: s * 60, y: 0 } }).c
      const seatR = polarRadii(outline(seat), LM, topC.x, topC.y)
      // ... and carry on down at the slope the seat was going at (a change of slope shows as a line).
      const above = rings.reduce((best, r) => (Math.abs(r.c.y - (legTopY + 24)) < Math.abs(best.c.y - (legTopY + 24)) ? r : best), seat)
      const seatSlope = new Float64Array(LM)
      if (above !== seat) {
        const r1 = polarRadii(outline(above), LM, topC.x, topC.y)
        const dy = above.c.y - legTopY
        for (let i = 0; i < LM; i++) seatSlope[i] = clamp((r1[i] - seatR[i]) / dy, -0.6, 0.6)
      }
      const legGrooves: Groove[] = [vertical(side ? 0 : Math.PI, 0.9, 2.2, B.crotchY + 5, legHemY - 5), vertical(side ? Math.PI : 0, 0.9, 2.2, B.crotchY + 5, legHemY - 5)]
      if (hasFly) legGrooves.push(vertical(Math.PI / 2, -0.9, 1.6, B.crotchY - 60, legHemY))
      if (!has(trousers[0], 'Casing')) legGrooves.push(horizontal(legHemY + 25, 0.45, 1.4))
      const legYs: number[] = []
      // (The first ring lies exactly on the seat's last one, so they share their edge: no gap,
      // and no overlap to flicker.)
      for (let y = legTopY; y > legHemY + 8; y -= 8) legYs.push(y)
      for (let y = legHemY + 8; y > legHemY; y -= 2) legYs.push(y)
      legYs.push(legHemY)
      const lr: Ring[] = []
      const legDraped: Draped[] = []
      const legHulls: Float64Array[] = []
      const legCentres: XY[] = []
      let prevL: Float64Array | null = null
      for (const y of legYs) {
        const l = legAt(B, side, Math.min(y, B.crotchY + 50)) ?? { c: { x: s * 60, y: 0 }, r: 40 }
        // (Down to the crotch the legs are still one: the inner sides meet on the centre line.)
        const t = smooth(B.crotchY - 15, B.crotchY - 135, y)
        const dShape = polarRadii(halfHull, LM, l.c.x, l.c.y)
        const hull = new Float64Array(LM)
        for (let i = 0; i < LM; i++) hull[i] = Math.max(l.r + ease, lerp(dShape[i], l.r + ease, t))
        // From the seat into the leg over the first 12 cm, not in one step.
        // (At the crotch line the pattern is widest, but that width goes between the legs.)
        const Tleg = lerp(polarPerimeter(dShape), legWidthAt(y), smooth(0, 220, legTopY - y))
        const res = drapeRing(hull, prevL, Tleg, smooth(0, 260, legTopY - y), style)
        prevL = res.base
        legDraped.push(res)
        legHulls.push(hull)
        legCentres.push(l.c)
      }
      smoothRings(legDraped, legHulls, 1, 24)
      legDraped.forEach((res, k) => {
        const y = legYs[k]
        for (let i = 0; i < LM; i++) res.r[i] -= grooveAt(legGrooves, (TAU * i) / LM, y, res.r[i])
        // Into the seat's exact shape over the top 5 cm.
        const w = smooth(legTopY - 50, legTopY, y)
        if (w > 0) {
          const c = legCentres[k]
          for (let i = 0; i < LM; i++) {
            const t = (TAU * i) / LM
            // (The seat's radius measured from this ring's centre, near enough: the centres
            // differ by a few mm at most here.)
            const sr = seatR[i] + seatSlope[i] * (y - legTopY) + (topC.x - c.x) * Math.cos(t) + (topC.y - c.y) * Math.sin(t)
            res.r[i] = lerp(res.r[i], sr, w)
          }
        }
        lr.push(ringFromPolar(res.r, y, legCentres[k].x, legCentres[k].y, res.ao))
      })
      cloth.push({ name: side ? 'Left leg' : 'Right leg', mesh: buildShell(lr, { rimStart: false }), cut: false })
    }
  }

  // ── Sleeves ──
  /**
   * `cap`: a set-in sleeve's cap rises on the outside of the arm, up over the shoulder point,
   * and starts low at the underarm: over its first `len` mm the outer side of each ring is
   * carried up the arm by up to `rise`, and kept clear of the body.
   */
  const sleeveRings = (
    arm: Arm,
    from: number,
    to: number,
    radiusAt: (t: number) => { hull: number; T: number | null },
    style: FoldStyle,
    rib = 0,
    cap?: { len: number; rise: number },
  ) => {
    const SM = 120
    const rs: Ring[] = []
    let prevS: Float64Array | null = null
    const steps: number[] = []
    for (let t = from; t < to - 6; t += 8) steps.push(t)
    for (let t = Math.max(from, to - 6); t < to; t += 2) steps.push(t)
    steps.push(to)
    // The seam runs along the inside of the arm, toward the body.
    const seam = vertical(arm.side > 0 ? Math.PI : 0, 0.9, 2, from, to)
    for (const t of steps) {
      const { c, d, r } = armAt(arm, clamp(t, 0, arm.upper + arm.fore))
      const center = t < 0 ? add(arm.joint, mul(arm.d1, t)) : c
      const ref = v3(0, 0, 1)
      const e2 = unit(sub(ref, mul(d, dot(ref, d))))
      const e1 = cross(e2, d)
      const { hull: h0, T } = radiusAt(t)
      const hull = new Float64Array(SM).fill(Math.max(h0, t >= 0 ? r + ease : r * 0.5))
      const res = drapeRing(hull, prevS, T, smooth(0, 120, t - from), style)
      prevS = res.base
      const pts: V3[] = []
      const capW = cap ? 1 - smooth(from, from + cap.len, t) : 0
      const base: V3[] = []
      const dirs: V3[] = []
      const lifts = new Float64Array(SM)
      for (let i = 0; i < SM; i++) {
        const th = (TAU * i) / SM
        const dir = add(mul(e1, Math.cos(th)), mul(e2, Math.sin(th)))
        let rr = res.r[i] - grooveAt([seam], Math.atan2(dir.z, dir.x), t, res.r[i])
        if (rib) rr += rib * Math.sin(th * Math.round((TAU * res.r[i]) / 5.5))
        const q = add(center, mul(dir, rr))
        base.push(q)
        dirs.push(dir)
        if (!cap || capW <= 0) continue
        const outward = Math.max(0, dir.x * arm.side)
        let lift = cap.rise * capW * Math.pow(outward, 1.5)
        // Never above the shoulder seam: the cap meets it at the shoulder point.
        const over = q.y + d.y * -lift - (B.shoulderY - 12)
        if (over > 0) lift = Math.max(0, lift - over / Math.max(0.3, -d.y))
        if (lift > 0.5) {
          // Nor above the shoulder itself where it lands (under the bodice's cloth).
          const cand = sub(q, mul(d, lift))
          const inside = (y: number) => bodySdf(B, cand.x, y, cand.z) <= ease - 2.5
          let hi = B.shoulderY + 30
          let lo = hi
          while (lo > B.shoulderY - 120 && !inside(lo)) lo -= 6
          hi = Math.min(hi, lo + 6)
          for (let k = 0; k < 5; k++) {
            const mid = (lo + hi) / 2
            if (inside(mid)) lo = mid
            else hi = mid
          }
          if (cand.y > lo) lift = Math.max(0, lift - (cand.y - lo) / Math.max(0.3, -d.y))
        }
        lifts[i] = lift
      }
      // Even the lift out round the ring: the cap's edge is a smooth curve.
      if (cap && capW > 0)
        for (let pass = 0; pass < 6; pass++) {
          const c0 = lifts.slice()
          for (let i = 0; i < SM; i++) lifts[i] = (c0[(i - 1 + SM) % SM] + 2 * c0[i] + c0[(i + 1) % SM]) / 4
        }
      for (let i = 0; i < SM; i++) {
        let q = base[i]
        if (lifts[i] > 0.5) {
          q = sub(q, mul(d, lifts[i]))
          // Over the shoulder the cap must clear the body, and the body's own cloth: lift it
          // off along the body's normal (so it slides over the shoulder, not out sideways).
          // Right at the armhole the cap tucks under the bodice's cloth; then it lies over it.
          const want = lerp(ease + 3, ease - 2.5, smooth(0.55, 0.95, capW))
          for (let k = 0; k < 6; k++) {
            const f = bodySdf(B, q.x, q.y, q.z)
            if (f >= want - 0.3) break
            const e = 1.5
            const g = unit(
              v3(
                bodySdf(B, q.x + e, q.y, q.z) - bodySdf(B, q.x - e, q.y, q.z),
                bodySdf(B, q.x, q.y + e, q.z) - bodySdf(B, q.x, q.y - e, q.z),
                bodySdf(B, q.x, q.y, q.z + e) - bodySdf(B, q.x, q.y, q.z - e),
              ),
            )
            q = add(q, mul(g, want - f))
          }
        }
        pts.push(q)
      }
      rs.push({ pts, c: center, ao: Array.from(res.ao) })
    }
    return rs
  }
  const cuffPiece = byRole('cuff')[0]
  const cuffInfo = cuffPiece
    ? (() => {
        const bb = bbox(flattenPoints(cuffPiece.points, true, 8))
        const knit = has(cuffPiece, 'Band seam')
        return { h: clamp(knit ? bb.h / 2 : bb.h > 70 ? bb.h / 2 : bb.h, 20, 90), circ: bb.w, knit }
      })()
    : null
  if (sleevePiece) {
    const poly = flattenPoints(sleevePiece.points, true, 16)
    const bb = bbox(poly)
    let bicepY = Infinity
    const names = edgeNames(sleevePiece)
    sleevePiece.points.forEach((pt, i) => {
      if (names[i] === 'Underarm seam' || names[(i - 1 + names.length) % names.length] === 'Underarm seam') bicepY = Math.min(bicepY, pt.y)
    })
    if (!isFinite(bicepY)) bicepY = bb.minY + bb.h * 0.25
    const capH = Math.max(1, bicepY - bb.minY)
    const bicepW = widthAtY(poly, bicepY + 2)
    // A raglan sleeve's top lies over the shoulder, up to the neck (the body's torso already
    // covers that): the arm starts about 60% of the way down its raglan seams.
    const raglan = has(sleevePiece, 'Raglan seam')
    const over = raglan ? capH * 0.6 : 0
    for (const arm of B.arms) {
      const t0 = raglan ? -arm.rTop * 0.5 : arm.rTop * 0.05
      const sleeveEnd = Math.min(t0 + bb.h - over, arm.upper + arm.fore + 25)
      const cuffT = cuffInfo ? sleeveEnd - cuffInfo.h : sleeveEnd
      const style: FoldStyle = { n: foldCount(bicepW * 2, 4, 9), seed: 3.3 + arm.side }
      const rs = sleeveRings(
        arm,
        t0,
        cuffT,
        (t) => {
          const y = bb.minY + over + (t - t0)
          if (raglan && y < bicepY) {
            // Close round the shoulder at first, out to the sleeve's width at the underarm.
            const u = clamp((y - bb.minY - over) / Math.max(1, capH - over), 0, 1)
            return { hull: lerp(arm.rTop + 3, Math.max(arm.rTop + ease, bicepW / TAU), smooth(0, 1, u)), T: null }
          }
          if (y < bicepY) {
            const u = clamp((y - bb.minY) / capH, 0, 1)
            return { hull: lerp(arm.rTop * 1.1 + 3, Math.max(arm.rTop + ease, bicepW / TAU), Math.sin((u * Math.PI) / 2)), T: null }
          }
          let T = widthAtY(poly, y)
          if (cuffInfo) T = lerp(T, Math.max(cuffInfo.circ, T * 0.75), smooth(cuffT - 70, cuffT, t))
          return { hull: 0, T }
        },
        style,
        0,
        kimono || raglan ? undefined : { len: Math.min(capH, 110), rise: arm.rTop * 0.85 },
      )
      cloth.push({ name: 'Sleeve', mesh: buildShell(rs, { rimStart: false, rimEnd: !cuffInfo }), cut: false })
      if (cuffInfo) {
        const cr = sleeveRings(
          arm,
          cuffT - 4,
          sleeveEnd,
          (t) => {
            const { r } = armAt(arm, Math.min(t, arm.upper + arm.fore))
            return { hull: Math.max(r + 5, cuffInfo.circ / TAU), T: null }
          },
          { n: 6, seed: 1 },
          cuffInfo.knit ? 0.7 : 0
        )
        cloth.push({ name: 'Cuff', mesh: buildShell(cr, { thick: 2.5 }), cut: false })
      }
    }
  } else if (kimono) {
    // Sleeves cut in one with the body: a short wide tube from the shoulder.
    const tops = uppers.filter((p) => has(p, 'Sleeve hem'))
    const hemSpan = tops.reduce((s, p) => s + bbox(edgePolyline(p, ['Sleeve hem'])).h, 0)
    const bbT = bbox(flattenPoints(tops[0].points, true, 8))
    const ext = Math.max(80, bbT.w - B.shoulderX * 0.9)
    for (const arm of B.arms) {
      // It grows out of the body: close round the top of the arm at first, widening to the hem.
      const from = -arm.rTop * 0.5
      const to = Math.min(ext, arm.upper + arm.fore)
      const hemT = Math.max(hemSpan, TAU * (arm.rTop + 10))
      const startT = Math.min(hemT, TAU * (arm.rTop + ease + 8))
      const rs = sleeveRings(arm, from, to, (t) => ({
        hull: 0,
        // (Its open end starts inside the shoulder, narrow, so it never shows.)
        T: t < 0 ? lerp(TAU * arm.rTop * 0.6, startT, smooth(from, 0, t)) : lerp(startT, hemT, smooth(0, to * 0.8, t)),
      }), {
        n: 7,
        seed: 2,
      })
      cloth.push({ name: 'Sleeve', mesh: buildShell(rs, { rimStart: false }), cut: false })
    }
  }

  // ── Bands ──
  const BM = 480
  const band = (name: string, yTop: number, yBottom: number, ringAt: (y: number) => Float64Array, rib: number, stitch: number[] = []) => {
    const rs: Ring[] = []
    const n = Math.max(4, Math.ceil((yTop - yBottom) / 3))
    for (let k = 0; k <= n; k++) {
      const y = lerp(yTop, yBottom, k / n)
      const base = ringAt(y)
      const r = new Float64Array(BM)
      for (let i = 0; i < BM; i++) {
        r[i] = base[i]
        if (rib) r[i] += rib * Math.sin(((TAU * i) / BM) * Math.round((TAU * base[i]) / 5.5))
        for (const gy of stitch) r[i] -= 0.5 * Math.exp(-(((y - gy) / 1.3) ** 2))
      }
      rs.push(ringFromPolar(r, y))
    }
    cloth.push({ name, mesh: buildShell(rs, { thick: 2.5 }), cut: false })
  }
  const waistband = byRole('waistband')[0]
  if (waistband) {
    const bb = bbox(flattenPoints(waistband.points, true, 8))
    const h = clamp(bb.h > 45 ? bb.h / 2 : bb.h, 20, 60)
    const yTop = B.waistY + h - 4
    const yBot = B.waistY - 6
    const atWaist = bodyHull(B, B.waistY, BM, false)
    const cache = new Map<number, Float64Array>()
    const ringAt = (y: number) => {
      const key = Math.round(y)
      let r = cache.get(key)
      if (!r) {
        const hy = bodyHull(B, key, BM, false)
        r = new Float64Array(BM)
        for (let i = 0; i < BM; i++) r[i] = Math.max(atWaist[i] + ease + 4, hy[i] + ease + 3, shellRadius((TAU * i) / BM, Math.min(y, B.waistY - 1)) + 3)
        cache.set(key, r)
      }
      return r
    }
    band('Waistband', yTop, yBot, ringAt, 0, [yTop - 4, yBot + 4])
    if (byRole('beltLoops').length) {
      for (const t of [0.42, 1.0, 1.62, Math.PI - 0.42, Math.PI - 1.0, -Math.PI / 2 + 0.3, -Math.PI / 2 - 0.3]) {
        const rs: Ring[] = []
        for (let k = 0; k <= 6; k++) {
          const y = lerp(yTop + 3, yBot - 4, k / 6)
          const r0 = ringAt(clamp(y, yBot, yTop))[angleIndex(t, BM)] + 2.5
          const pts: V3[] = []
          for (let j = 0; j <= 4; j++) {
            const tt = t + ((j / 4 - 0.5) * 11) / r0
            pts.push(v3(r0 * Math.cos(tt), y, r0 * Math.sin(tt)))
          }
          rs.push({ pts, c: v3(0, y, 0), ao: [1, 1, 1, 1, 1] })
        }
        cloth.push({ name: 'Belt loop', mesh: buildShell(rs, { closed: false, thick: 2 }), cut: false })
      }
    }
  }
  if (hemBand) {
    const bb = bbox(flattenPoints(hemBand.points, true, 8))
    const h = clamp(bb.h / 2, 30, 120)
    const cache = new Map<number, Float64Array>()
    band(
      'Hem band',
      hemY + 6,
      hemY - h,
      (y) => {
        const key = Math.round(y)
        let r = cache.get(key)
        if (!r) {
          const hy = bodyHull(B, key, BM, false)
          r = new Float64Array(BM)
          for (let i = 0; i < BM; i++) r[i] = Math.max(hy[i] + ease + 2, shellRadius((TAU * i) / BM, hemY + 3) * 0.97 + 1)
          cache.set(key, r)
        }
        return r
      },
      0.7
    )
  }

  // ── Neckband, collar and hood, round the neckline ──
  const neck = cut.neck
  const necklineRing = (n: number, from: number, to: number, lift: number): Ring | null => {
    if (!neck) return null
    const pts: V3[] = []
    const full = to - from >= TAU - 1e-6
    // Where the preview cuts the neckline (as the shader does): >= 0 is kept.
    const keep = (x: number, y: number, z: number) => {
      const ax = Math.abs(x)
      const depth = lerp(neck.back, neck.front, smooth(-25, 25, z))
      const sx = Math.pow(Math.max(0, 1 - (ax * ax) / (neck.halfW * neck.halfW)), 0.75)
      return Math.min(Math.max(neck.baseY - depth * sx - y, ax - neck.halfW), neck.baseY + 1 - y)
    }
    const yLow = neck.baseY - Math.max(neck.front, neck.back) - 40
    const yHigh = Math.min(neck.baseY + 2, ys[0] - 1)
    for (let k = 0; k < n; k++) {
      const phi = from + ((to - from) * k) / (full ? n : n - 1)
      const c = Math.cos(phi)
      const sn = Math.sin(phi)
      const at = (y: number) => {
        const r = shellRadius(phi, y)
        return v3(r * c, y, r * sn)
      }
      // Up the shell in this direction to the cut edge. (Round the side of the neck the edge
      // runs over the top of the shoulder: following the surface keeps the ring in one piece.)
      let lo = yLow
      let hi = yLow
      for (let y = yLow; y <= yHigh; y += 3) {
        const q = at(y)
        if (keep(q.x, q.y, q.z) < 0) break
        lo = y
        hi = y + 3
      }
      for (let it = 0; it < 14; it++) {
        const mid = (lo + hi) / 2
        const q = at(mid)
        if (keep(q.x, q.y, q.z) >= 0) lo = mid
        else hi = mid
      }
      const q = at(Math.min(yHigh, lo + lift))
      pts.push(add(q, mul(v3(c, 0, sn), 2.5)))
    }
    // The cloth's surface is folded and pressed here and there: the edge of a band sewn along it
    // runs smooth, not from bump to bump. (Ends of an open ring stay put.)
    for (let pass = 0; pass < 6; pass++) {
      const src = pts.slice()
      for (let k = full ? 0 : 1; k < (full ? n : n - 1); k++) {
        const a = src[(k - 1 + n) % n]
        const b = src[(k + 1) % n]
        pts[k] = mul(add(add(a, b), mul(src[k], 2)), 0.25)
      }
    }
    return { pts, c: v3(0, neck.baseY - 30, 0), ao: new Array(n).fill(1) }
  }
  const neckband = byRole('neckband')[0]
  if (neckband && neck) {
    const bb = bbox(flattenPoints(neckband.points, true, 8))
    const h = clamp(bb.h / 2, 12, 40)
    // The band lies along the cloth across the neckline: from a little below the cut edge to a
    // little above it, each edge of it a ring traced on the surface (so it follows the neckline
    // round the neck and over the shoulders in one smooth piece), rounded out in the middle.
    const lower = necklineRing(220, 0, TAU, -h * 0.8)
    const upper = necklineRing(220, 0, TAU, h * 0.1)
    if (lower && upper) {
      const rs: Ring[] = []
      for (let k = 0; k <= 6; k++) {
        const s = k / 6
        // Rounded over: fullest a little above the middle, where the band is folded.
        const puff = 2.6 * Math.sin(Math.PI * Math.pow(s, 0.8))
        const pts = lower.pts.map((p, i) => {
          const q = add(mul(p, 1 - s), mul(upper.pts[i], s))
          return add(q, mul(unit(v3(q.x, 0, q.z)), puff))
        })
        // (Shaded a little where it is sewn on, at the bottom.)
        rs.push({ pts, c: v3(0, lerp(lower.c.y, upper.c.y, s) + h * s, 0), ao: pts.map(() => 1 - 0.16 * (1 - smooth(0, 0.35, s))) })
      }
      ribRings(rs, 0.6, true)
      cloth.push({ name: 'Neckband', mesh: buildShell(rs, { thick: 2.5 }), cut: false })
    }
  }
  /**
   * Cloth that rises from the neckline, turns over and lies back down on the body (a collar's
   * stand and fall, a hood lying on the back): `stand` up, then `fall` down, bulging `bulge`.
   */
  const foldBack = (p: V3, s: number, stand: number, fall: number, bulge: number, turn = 14): V3 => {
    const out = unit(v3(p.x, 0, p.z))
    const sStand = stand / (stand + turn + fall)
    const sTurn = (stand + turn) / (stand + turn + fall)
    let q: V3
    if (s <= sStand) {
      const u = s / sStand
      q = add(p, add(mul(out, -4 * u), v3(0, stand * u, 0)))
    } else if (s <= sTurn) {
      // Round the top of the turn.
      const u = (s - sStand) / (sTurn - sStand)
      const a = Math.PI * u
      q = add(p, add(mul(out, -4 + (turn / 2) * (1 - Math.cos(a))), v3(0, stand + (turn / 2) * Math.sin(a), 0)))
    } else {
      const u = (s - sTurn) / (1 - sTurn)
      q = add(p, add(mul(out, -4 + turn + bulge * Math.sin(Math.PI * u) + 6 * u), v3(0, stand - fall * u, 0)))
    }
    return onShell(q, 3.5)
  }
  // A shirt collar on a stand: the stand rises close round the neck and buttons shut at the
  // front; the collar turns over it, falling deepest at its points, which spread apart.
  const collarStand = byRole('collar').find((p) => /stand/i.test(p.name))
  const collar = byRole('collar').find((p) => p !== collarStand) ?? collarStand
  if (collar && neck && collarStand && collar !== collarStand) {
    const standBB = bbox(flattenPoints(collarStand.points, true, 8))
    const collarBB = bbox(flattenPoints(collar.points, true, 8))
    const stand = clamp(standBB.h * 0.8, 25, 36)
    // The collar at the centre back, and at its points (the outline is deepest there).
    const fallBack = clamp(collarBB.h * 0.55, stand + 6, 60)
    const fallPoint = clamp(collarBB.h * 0.95, fallBack, 85)
    const gap = 0.04
    const r0 = necklineRing(160, Math.PI / 2 + gap, Math.PI / 2 + TAU - gap, -4)
    if (r0) {
      const nP = r0.pts.length
      const info = r0.pts.map((p, i) => {
        const phi = Math.PI / 2 + gap + ((TAU - 2 * gap) * i) / (nP - 1)
        const front = Math.max(0, Math.sin(phi))
        // Leans in toward the neck as it rises.
        const out = unit(v3(p.x, 0, p.z))
        const top = add(p, add(mul(out, -5), v3(0, stand, 0)))
        // Along the ring, away from the centre front.
        const away = mul(v3(-Math.sin(phi), 0, Math.cos(phi)), i < nP / 2 ? 1 : -1)
        return { p, out, top, away, front, fall: lerp(fallBack, fallPoint, front * front) }
      })
      const standRings: Ring[] = []
      for (let k = 0; k <= 6; k++) {
        const u = k / 6
        standRings.push({ pts: info.map((q) => onShell(add(q.p, add(mul(q.out, -5 * u), v3(0, stand * u, 0))), 2)), c: v3(0, r0.c.y + 10, 0), ao: info.map(() => 0.85 + 0.15 * u) })
      }
      cloth.push({ name: 'Collar stand', mesh: buildShell(standRings, { closed: false, thick: 2.5, testRing: standRings.length - 1 }), cut: false })
      const turn = 8
      const collarRings: Ring[] = []
      const steps = 16
      for (let k = 0; k <= steps; k++) {
        const v = k / steps
        const pts = info.map((q) => {
          let r: V3
          if (v < 0.25) {
            // Round the top of the stand.
            const a = (Math.PI * v) / 0.25
            r = add(q.top, add(mul(q.out, (turn / 2) * (1 - Math.cos(a)) + 1), v3(0, (turn / 2) * Math.sin(a), 0)))
          } else {
            const w = (v - 0.25) / 0.75
            const spread = 22 * Math.pow(q.front, 6) * w
            r = add(q.top, add(add(mul(q.out, turn + 2 + 4 * Math.sin(Math.PI * w) + 4 * w), v3(0, -q.fall * w, 0)), mul(q.away, spread)))
          }
          return onShell(r, 3.5)
        })
        collarRings.push({ pts, c: v3(0, r0.c.y + 10, 0), ao: info.map(() => 1) })
      }
      cloth.push({ name: 'Collar', mesh: buildShell(collarRings, { closed: false, thick: 2.5, testRing: collarRings.length - 1 }), cut: false })
    }
  } else if (collar && neck) {
    const bb = bbox(flattenPoints(collar.points, true, 8))
    const fall = clamp(bb.h * 0.6, 35, 75)
    const stand = 28
    const gap = 0.14
    const r0 = necklineRing(160, Math.PI / 2 + gap, Math.PI / 2 + TAU - gap, -4)
    if (r0) {
      const rs: Ring[] = []
      const steps = 18
      for (let k = 0; k <= steps; k++) {
        const s2 = k / steps
        rs.push({ pts: r0.pts.map((p) => foldBack(p, s2, stand, fall, 3)), c: v3(0, r0.c.y + 10, 0), ao: r0.ao.map(() => (s2 < 0.3 ? 0.82 : 1)) })
      }
      cloth.push({ name: 'Collar', mesh: buildShell(rs, { closed: false, thick: 2.5, testRing: rs.length - 1 }), cut: false })
    }
  }
  const hood = byRole('hood')[0]
  if (hood && neck) {
    const bb = bbox(flattenPoints(hood.points, true, 8))
    const H = clamp(bb.h, 250, 450)
    // The two front edges meet at the centre front of the neckline.
    const gap = 0.04
    const r0 = necklineRing(160, Math.PI / 2 + gap, Math.PI / 2 + TAU - gap, -3)
    if (r0) {
      const rs: Ring[] = []
      const steps = 26
      const nP = r0.pts.length
      for (let k = 0; k <= steps; k++) {
        const s2 = k / steps
        const pts: V3[] = []
        const ao: number[] = []
        for (let i = 0; i < nP; i++) {
          const phi = Math.PI / 2 + gap + ((TAU - 2 * gap) * i) / (nP - 1)
          const backness = Math.max(0, -Math.sin(phi))
          // Lies longest down the back; the front edges taper away over the shoulders.
          // Toward the front edges it lies flatter: a low band, like a shawl collar.
          const e2 = Math.min(1, Math.min(i, nP - 1 - i) / (nP * 0.2))
          const edge = e2 * e2 * (3 - 2 * e2)
          const fall = (H * 0.62 * Math.pow(backness, 1.15) + 40) * (0.12 + 0.88 * edge)
          const ripple = 6 * Math.sin(phi * 6 + 0.8) * Math.max(0, s2 - 0.4)
          const stand = (28 + 18 * backness) * (0.35 + 0.65 * edge)
          const turn = 10 + 14 * edge
          pts.push(foldBack(r0.pts[i], s2, stand, fall, (24 + ripple) * (0.25 + 0.75 * backness) * edge, turn))
          ao.push(1 - 0.18 * Math.max(0, -Math.sin(phi * 6 + 0.8)) * Math.max(0, s2 - 0.4))
        }
        rs.push({ pts, c: v3(0, r0.c.y - 60, 0), ao })
      }
      // (Decide the outside where the hood lies on the back: in the roll it is ambiguous.)
      cloth.push({ name: 'Hood', mesh: buildShell(rs, { closed: false, thick: 2.5, inner: 0.55, testRing: rs.length - 1 }), cut: false })
    }
  }

  // ── Pockets and buttons on the front ──
  const patch = (name: string, xAt: (u: number, v: number) => number, yAt: (v: number) => number, nu = 16, nv = 10, back = false) => {
    const rs: Ring[] = []
    for (let k = 0; k <= nv; k++) {
      const v = k / nv
      const pts: V3[] = []
      for (let i = 0; i <= nu; i++) {
        const sp = shellPointArc(xAt(i / nu, v), yAt(v), back)
        if (!sp) return
        pts.push(add(sp.p, mul(sp.n, 3.2)))
      }
      rs.push({ pts, c: v3(0, yAt(v), 0), ao: new Array(nu + 1).fill(1) })
    }
    cloth.push({ name, mesh: buildShell(rs, { closed: false, thick: 2.2 }), cut: false })
  }
  const kangaroo = byRole('kangaroo')[0]
  if (kangaroo) {
    const bb = bbox(flattenPoints(kangaroo.points, true, 8))
    const k2 = kangaroo.cutOnFold ? 2 : 1
    const top = edgePolyline(kangaroo, ['Top edge'])
    const W = bb.w * k2
    const topW = top.length ? bbox(top).w * k2 : W * 0.6
    patch(
      'Kangaroo pocket',
      (u, v) => (u - 0.5) * lerp(W, topW, v),
      (v) => hemY + 4 + bb.h * v
    )
  }
  // Patch pockets on a skirt or shorts front: one each side, below the waist.
  const hipPocket = byRole('chestPocket').find((p) => /patch pocket/i.test(p.name))
  if (hipPocket) {
    const bb = bbox(flattenPoints(hipPocket.points, true, 8))
    const w = Math.min(bb.w, 170)
    for (const side of [-1, 1])
      patch(
        'Patch pocket',
        // (Both run the same way round, like the other pockets: s and height growing.)
        (u) => (side > 0 ? 55 + w * u : -55 - w * (1 - u)),
        (v) => B.waistY - 85 - Math.min(bb.h, 190) * (1 - v),
        8,
        8
      )
  }
  // Welts on the back: a narrow strip each side, below the waistband.
  const welt = byRole('welt')[0]
  if (welt) {
    const opening = clamp(bbox(flattenPoints(welt.points, true, 8)).w - 30, 90, 160)
    for (const side of [-1, 1])
      patch(
        'Welt',
        (u) => (side > 0 ? 45 + opening * u : -45 - opening * (1 - u)),
        (v) => B.waistY - 87 + 12 * v,
        8,
        2,
        true
      )
  }
  const chest = byRole('chestPocket').find((p) => p !== hipPocket)
  if (chest) {
    const bb = bbox(flattenPoints(chest.points, true, 8))
    patch(
      'Chest pocket',
      (u) => 50 + bb.w * u,
      (v) => B.bustY + 30 + bb.h * v,
      8,
      8
    )
  }
  if (frontOpening && neck) {
    const yTopB = neck.baseY - neck.front - 14
    const yBotB = hemY + 90
    const n = Math.max(3, Math.round((yTopB - yBotB) / 95) + 1)
    for (let k = 0; k < n; k++) {
      const y = lerp(yTopB, yBotB, k / (n - 1))
      const sp = shellPoint(0.5, y, true)
      if (sp) buttons.push({ p: add(sp.p, mul(sp.n, 1.2)), n: sp.n, r: 6 })
    }
  }

  const lowest = trousers.length ? legHemY : hemY
  const spanTop = Math.max(topY, B.waistY + 40) + (byRole('hood').length || byRole('collar').length ? 60 : 0)
  shareNormals(cloth.map((c) => c.mesh))
  return { cloth, buttons, cut, centreY: (spanTop + lowest) / 2, heightMm: B.topY, span: { top: spanTop, bottom: lowest }, used, inside, skipped, handsCovered }
}

/** The garment surfaces as an OBJ file (metres), for other 3D programs. */
/** Smooth (area-weighted) vertex normals of a mesh. */
function vertexNormals(m: Mesh3): Float32Array {
  const P = m.positions
  const I = m.indices
  const N = new Float32Array(P.length)
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t]
    const b = 3 * I[t + 1]
    const c = 3 * I[t + 2]
    const ux = P[b] - P[a]
    const uy = P[b + 1] - P[a + 1]
    const uz = P[b + 2] - P[a + 2]
    const vx = P[c] - P[a]
    const vy = P[c + 1] - P[a + 1]
    const vz = P[c + 2] - P[a + 2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    for (const k of [a, b, c]) {
      N[k] += nx
      N[k + 1] += ny
      N[k + 2] += nz
    }
  }
  for (let k = 0; k < N.length; k += 3) {
    const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1
    N[k] /= l
    N[k + 1] /= l
    N[k + 2] /= l
  }
  return N
}

/**
 * Where two parts of the cloth meet (body and legs, sleeve and cuff) their edges lie on top of
 * each other; shaded each from its own side they show a line. Average the normals of vertices
 * of different parts that lie within a few millimetres of each other and face the same way.
 */
export function shareNormals(meshes: Mesh3[], within = 2.5) {
  const normals = meshes.map(vertexNormals)
  const cell = within
  // (A numeric hash of the cell: collisions only cost a distance check.)
  const grid = new Map<number, number[]>()
  const key = (i: number, j: number, l: number) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(l, 83492791)) | 0
  const offsets: number[] = []
  for (let mi = 0; mi < meshes.length; mi++) offsets.push(mi === 0 ? 0 : offsets[mi - 1] + meshes[mi - 1].positions.length)
  const owner = (g: number) => {
    let mi = meshes.length - 1
    while (offsets[mi] > g) mi--
    return mi
  }
  meshes.forEach((m, mi) => {
    const P = m.positions
    for (let k = 0; k < P.length; k += 3) {
      const id = key(Math.floor(P[k] / cell), Math.floor(P[k + 1] / cell), Math.floor(P[k + 2] / cell))
      const list = grid.get(id)
      if (list) list.push(offsets[mi] + k)
      else grid.set(id, [offsets[mi] + k])
    }
  })
  const out = normals.map((n) => n.slice())
  meshes.forEach((m, mi) => {
    const P = m.positions
    const n = normals[mi]
    for (let k = 0; k < P.length; k += 3) {
      const ci = Math.floor(P[k] / cell)
      const cj = Math.floor(P[k + 1] / cell)
      const cl = Math.floor(P[k + 2] / cell)
      let x = n[k]
      let y = n[k + 1]
      let z = n[k + 2]
      let found = false
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          for (let dl = -1; dl <= 1; dl++) {
            const list = grid.get(key(ci + di, cj + dj, cl + dl))
            if (!list) continue
            for (const g of list) {
              const fm = owner(g)
              if (fm === mi) continue
              const fk = g - offsets[fm]
              const Q = meshes[fm].positions
              const dx = Q[fk] - P[k]
              const dy = Q[fk + 1] - P[k + 1]
              const dz = Q[fk + 2] - P[k + 2]
              if (dx * dx + dy * dy + dz * dz > within * within) continue
              const o = normals[fm]
              if (o[fk] * n[k] + o[fk + 1] * n[k + 1] + o[fk + 2] * n[k + 2] < 0.3) continue
              x += o[fk]
              y += o[fk + 1]
              z += o[fk + 2]
              found = true
            }
          }
      if (!found) continue
      const l = Math.hypot(x, y, z) || 1
      out[mi][k] = x / l
      out[mi][k + 1] = y / l
      out[mi][k + 2] = z / l
    }
  })
  meshes.forEach((m, i) => (m.normals = out[i]))
}

/**
 * The garment on a dress form. Over a wide skirt the arms hang a little further out, so that
 * the hands rest beside the cloth rather than inside it.
 */
export function dressGarment(pieces: PatternPiece[], m: BodyMeasurements): { garment: Garment3D; armSpreadDeg: number } {
  let armSpreadDeg = 15
  let garment = buildGarment3D(pieces, m, buildBodyModel(m))
  for (const deg of [22, 29]) {
    if (garment.handsCovered < 10) break
    const g = buildGarment3D(pieces, m, buildBodyModel(m, { armSpreadDeg: deg }))
    if (g.handsCovered < garment.handsCovered) {
      garment = g
      armSpreadDeg = deg
    }
  }
  return { garment, armSpreadDeg }
}

export function garmentObj(g: Garment3D): string {
  const out: string[] = ['# PatternSoft 3D preview (garment)']
  let offset = 1
  g.cloth.forEach((c, n) => {
    out.push(`o ${c.name.replace(/\s+/g, '_')}_${n + 1}`)
    const p = c.mesh.positions
    for (let i = 0; i < p.length; i += 3) out.push(`v ${(p[i] / 1000).toFixed(5)} ${(p[i + 1] / 1000).toFixed(5)} ${(p[i + 2] / 1000).toFixed(5)}`)
    const f = c.mesh.indices
    for (let i = 0; i < f.length; i += 3) out.push(`f ${f[i] + offset} ${f[i + 1] + offset} ${f[i + 2] + offset}`)
    offset += p.length / 3
  })
  return out.join('\n') + '\n'
}
