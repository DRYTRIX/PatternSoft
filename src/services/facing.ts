/**
 * Facings: a new piece that follows one or more edges of a piece (a neckline, an armhole, a hem)
 * for a set width, the way a pattern maker traces them off the pattern.
 *
 * - The outer edge is an exact copy of the chosen edges, curves and notches included, so it sews
 *   to the garment edge without easing.
 * - The ends run along the neighbouring seams (shoulder, side, centre front) for the facing width,
 *   so the facing's ends sit in those seams.
 * - The inner edge is the outer edge moved inwards by the width. It is the free edge (overlocked
 *   or turned under), so it gets no seam allowance; the other edges keep the piece's allowances.
 *   An edge that lies on the fold keeps no allowance, so the facing is cut on the fold too.
 */
import type { CurveHandles, GradingTable, Notch, PathPoint, PatternPiece } from '../types/visual'
import { closeDartsInFacing } from './facingDarts'
import { createPieceId, createPointId } from '../types/visual'
import { applyGradingToPiece, flattenPoints, getEffectiveSeamAllowance, getSegmentLengthMm, pieceHitTest } from './visualEngine'
import { inSentence, t as tr, tName } from '../i18n'

type XY = { x: number; y: number }

export interface FacingEdge {
  /** Index of the point where the first chosen edge starts. */
  start: number
  /** How many consecutive edges (along the outline) the facing follows. */
  count: number
}

export interface FacingResult {
  piece: PatternPiece
  /** Problems worth telling the sewist about (empty when all is well). */
  warnings: string[]
  /** Things done for the sewist worth a mention (a dart folded out). */
  notes?: string[]
}

const sub = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y })
const add = (a: XY, b: XY): XY => ({ x: a.x + b.x, y: a.y + b.y })
const mul = (a: XY, s: number): XY => ({ x: a.x * s, y: a.y * s })
const len = (a: XY) => Math.hypot(a.x, a.y)
const unit = (a: XY): XY => {
  const l = len(a)
  return l > 1e-9 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 }
}
const xy = (p: XY): XY => ({ x: p.x, y: p.y })
const third = (a: XY, b: XY): XY => ({ x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 })

/** What an edge is called: its label, a named seam, or null. */
export function edgeLabelOf(piece: PatternPiece, seg: number): string | null {
  const n = piece.points.length
  const from = piece.points[seg]?.id
  if (!from) return null
  const label = piece.edgeLabels?.[from]
  if (label) return label
  const to = piece.points[(seg + 1) % n]?.id
  const named = piece.namedEdges?.find((e) => e.fromPointId === from && e.toPointId === to)
  if (!named) return null
  if (named.kind === 'armhole') return 'Armhole'
  if (named.kind === 'sleeve-cap') return 'Sleeve cap'
  return named.seam ?? null
}

/** A name for the facing from the edges it follows: "Bodice front neck facing". */
export function facingNameFor(piece: PatternPiece, edge: FacingEdge): string {
  const n = piece.points.length
  const names = new Set(Array.from({ length: edge.count }, (_, t) => edgeLabelOf(piece, (edge.start + t) % n)))
  const base = piece.name || 'Piece'
  if (names.size === 1) {
    const only = [...names][0]
    if (only === 'Neckline') return `${base} neck facing`
    if (only === 'Armhole') return `${base} armhole facing`
    if (only === 'Hem') return `${base} hem facing`
    if (only === 'Waist') return `${base} waist facing`
  }
  if (names.has('Neckline') && names.has('Armhole')) return `${base} all-in-one facing`
  return `${base} facing`
}

/** The edges the facing follows, as segment indices along the outline. */
export function facingSegments(piece: PatternPiece, edge: FacingEdge): number[] {
  const n = piece.points.length
  return Array.from({ length: edge.count }, (_, t) => (edge.start + t) % n)
}

/** Total length of the chosen edges (what the facing is sewn to). */
export function facingEdgeLengthMm(piece: PatternPiece, edge: FacingEdge): number {
  return facingSegments(piece, edge).reduce((s, i) => s + getSegmentLengthMm(piece, i), 0)
}

/**
 * Turns a set of clicked segments into one run along the outline, or null when they don't
 * join up (two separate edges).
 */
export function edgeRunFromSegments(n: number, segments: number[]): FacingEdge | null {
  const set = new Set(segments.map((s) => ((s % n) + n) % n))
  if (!set.size || set.size >= n) return null
  // The run starts at a chosen segment whose previous segment isn't chosen.
  const starts = [...set].filter((s) => !set.has((s - 1 + n) % n))
  if (starts.length !== 1) return null
  return { start: starts[0], count: set.size }
}

/** Points of one segment, flattened (curves and arcs sampled), from point i to point i+1. */
function segmentPolyline(piece: PatternPiece, i: number): XY[] {
  const n = piece.points.length
  const a = piece.points[i]
  const b = piece.points[(i + 1) % n]
  return flattenPoints([a, b], false, 32)
}

/** The point `dist` mm along a polyline from its start (clamped to its end). */
function walk(poly: XY[], dist: number): { p: XY; short: boolean } {
  let left = dist
  for (let k = 0; k < poly.length - 1; k++) {
    const d = len(sub(poly[k + 1], poly[k]))
    if (d >= left && d > 0) return { p: add(poly[k], mul(sub(poly[k + 1], poly[k]), left / d)), short: false }
    left -= d
  }
  return { p: xy(poly[poly.length - 1]), short: true }
}

/** Direction the outline leaves point p towards q (its handle if the segment is curved). */
function outDir(p: PathPoint, q: PathPoint): XY {
  const h = p.curve && q.curve ? p.curve.out : q
  const d = unit(sub(h, p))
  return len(d) > 0 ? d : unit(sub(q, p))
}

function inDir(prev: PathPoint, p: PathPoint): XY {
  const h = p.curve && prev.curve ? p.curve.in : prev
  const d = unit(sub(p, h))
  return len(d) > 0 ? d : unit(sub(p, prev))
}

export function buildFacing(piece: PatternPiece, edge: FacingEdge, widthMm: number, name?: string): FacingResult {
  const pts = piece.points
  const n = pts.length
  if (!piece.closed || n < 3) throw new Error(tr('A facing needs a closed piece.'))
  if (edge.count < 1 || edge.count > n - 1) throw new Error(tr('Choose between one edge and all edges but one.'))
  if (!(widthMm > 0)) throw new Error(tr('The facing needs a width.'))
  const warnings: string[] = []
  const k = edge.count
  const at = (t: number) => pts[(edge.start + t + n) % n]

  // ── Outer edge: exact copy ────────────────────────────────────────────
  const idMap = new Map<string, string>()
  const outer: PathPoint[] = Array.from({ length: k + 1 }, (_, t) => {
    const p = at(t)
    const id = createPointId()
    if (t < k) idMap.set(p.id, id)
    const copy: PathPoint = { id, x: p.x, y: p.y }
    if (p.curve) copy.curve = { in: xy(p.curve.in), out: xy(p.curve.out) }
    if (p.arc && t < k) copy.arc = { ...p.arc }
    return copy
  })

  // ── Inner edge ────────────────────────────────────────────────────────
  // Which side is inside: try a short step along the normal and keep the one inside the piece.
  const inwardNormal = (p: XY, tangent: XY): XY => {
    const nrm = { x: -tangent.y, y: tangent.x }
    const probe = Math.min(2, widthMm / 4)
    return pieceHitTest(piece, p.x + nrm.x * probe, p.y + nrm.y * probe) ? nrm : mul(nrm, -1)
  }

  const inner: XY[] = []
  // Ends walk along the neighbouring seams.
  const prevSeg = (edge.start - 1 + n) % n
  const before = segmentPolyline(piece, prevSeg).reverse()
  const startEnd = walk(before, widthMm)
  inner[0] = startEnd.p
  for (let t = 1; t < k; t++) {
    const p = at(t)
    const tin = inDir(at(t - 1), p)
    const tout = outDir(p, at(t + 1))
    let tangent = unit(add(tin, tout))
    if (len(tangent) === 0) tangent = tout
    const nrm = inwardNormal(p, tangent)
    // Keep the width square to both edges at a corner (a mitre), within reason.
    const cos = Math.max(0.35, Math.abs(nrm.x * -tout.y + nrm.y * tout.x))
    inner[t] = add(p, mul(nrm, widthMm / cos))
  }
  const nextSeg = (edge.start + k) % n
  const after = segmentPolyline(piece, nextSeg)
  const endEnd = walk(after, widthMm)
  inner[k] = endEnd.p
  if (startEnd.short || endEnd.short) {
    warnings.push(tr('A neighbouring seam is shorter than the facing width, so the facing is narrower at that end.'))
  }

  // Inner handles: the outer edge's handles, scaled to the inner edge's size, so curves keep their shape.
  const innerCurve: Array<CurveHandles | undefined> = inner.map(() => undefined)
  const ensure = (t: number): CurveHandles => {
    if (!innerCurve[t]) {
      const prev = inner[t - 1] ?? inner[t]
      const next = inner[t + 1] ?? inner[t]
      innerCurve[t] = { in: third(inner[t], prev), out: third(inner[t], next) }
    }
    return innerCurve[t]!
  }
  for (let t = 0; t < k; t++) {
    const a = at(t)
    const b = at(t + 1)
    if (!(a.curve && b.curve)) continue
    const chordOuter = len(sub(b, a))
    const chordInner = len(sub(inner[t + 1], inner[t]))
    const s = chordOuter > 1e-6 ? chordInner / chordOuter : 1
    ensure(t).out = add(inner[t], mul(sub(a.curve.out, a), s))
    ensure(t + 1).in = add(inner[t + 1], mul(sub(b.curve.in, b), s))
  }

  // The inner edge is free (nothing is sewn to it): where the garment edge turns a corner (the
  // neck point, the shoulder tip), round it off instead of copying the corner.
  for (let t = 1; t < k; t++) {
    const prevChord = len(sub(inner[t], inner[t - 1]))
    const nextChord = len(sub(inner[t + 1], inner[t]))
    const c = ensure(t)
    const dirIn = unit(sub(inner[t], c.in))
    const dirOut = unit(sub(c.out, inner[t]))
    const cosTurn = dirIn.x * dirOut.x + dirIn.y * dirOut.y
    if (len(dirIn) > 0 && len(dirOut) > 0 && cosTurn > 0.94) continue // already smooth
    const tangent = unit(sub(inner[t + 1], inner[t - 1]))
    c.in = sub(inner[t], mul(tangent, prevChord / 3))
    c.out = add(inner[t], mul(tangent, nextChord / 3))
    // Neighbours need handles on this side too, or the segment would stay straight.
    const pc = ensure(t - 1)
    if (!(at(t - 1).curve && at(t).curve)) pc.out = third(inner[t - 1], inner[t])
    const nc = ensure(t + 1)
    if (!(at(t).curve && at(t + 1).curve)) nc.in = third(inner[t + 1], inner[t])
  }

  // ── Assemble: outer edge forwards, inner edge backwards ─────────────
  const innerPts: PathPoint[] = []
  for (let t = k; t >= 0; t--) {
    const p: PathPoint = { id: createPointId(), x: round(inner[t].x), y: round(inner[t].y) }
    const c = innerCurve[t]
    // Walking backwards, "in" and "out" swap.
    if (c) p.curve = { in: rnd(c.out), out: rnd(c.in) }
    innerPts.push(p)
  }
  const first = outer[0]
  const last = outer[k]
  const innerFirst = innerPts[0] // inner[k]
  const innerLast = innerPts[innerPts.length - 1] // inner[0]
  // The two short ends are straight: give curved points a handle along them.
  if (last.curve) last.curve.out = third(last, innerFirst)
  if (innerFirst.curve) innerFirst.curve.in = third(innerFirst, last)
  if (innerLast.curve) innerLast.curve.out = third(innerLast, first)
  if (first.curve) first.curve.in = third(first, innerLast)

  const points = [...outer, ...innerPts]

  // ── Seam allowances ───────────────────────────────────────────────────
  const sa = getEffectiveSeamAllowance(piece)
  const orig = (i: number) => sa.perSegment[i] ?? sa.defaultMm
  const perSegment: Record<number, number> = {}
  // A faced edge is sewn with an ordinary seam, not turned up as a hem.
  let hadHem = false
  for (let t = 0; t < k; t++) {
    const o = orig((edge.start + t) % n)
    if (o > sa.defaultMm) hadHem = true
    perSegment[t] = Math.min(o, sa.defaultMm)
  }
  if (hadHem) {
    const name = piece.name ? inSentence(tName(piece.name)) : tr('piece')
    warnings.push(
      tr('This edge has a hem allowance on the {0}. With a facing it is sewn with a normal seam: click the edge on the {1} and set its allowance to match the facing.', name, name),
    )
  }
  perSegment[k] = orig(nextSeg) // end along the next seam
  for (let t = k + 1; t <= 2 * k; t++) perSegment[t] = 0 // free inner edge
  perSegment[2 * k + 1] = orig(prevSeg) // end along the previous seam
  for (const key of Object.keys(perSegment)) {
    if (perSegment[Number(key)] === sa.defaultMm) delete perSegment[Number(key)]
  }
  const onFold = !!piece.cutOnFold && (orig(prevSeg) === 0 || orig(nextSeg) === 0)

  // ── Notches on the chosen edges come along ────────────────────────────
  const notches: Notch[] = piece.notches
    .filter((nt) => idMap.has(nt.pointId))
    .map((nt) => ({ ...nt, id: `notch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, pointId: idMap.get(nt.pointId)! }))

  // ── Grainline: same direction as the piece's, through the middle of the facing ──
  let grainLine: PatternPiece['grainLine'] = null
  if (piece.grainLine) {
    const dir = unit(sub(piece.grainLine.to, piece.grainLine.from))
    const poly = flattenPoints(points, true)
    const c = poly.reduce((s, p) => add(s, p), { x: 0, y: 0 })
    const centre = mul(c, 1 / Math.max(1, poly.length))
    const half = Math.min(40, Math.max(15, widthMm * 0.6))
    grainLine = { from: round2(sub(centre, mul(dir, half))), to: round2(add(centre, mul(dir, half))) }
  }

  // ── Edge names: the faced edges keep theirs, the ends are in the neighbouring seams ──
  const labels = piece.edgeLabels ?? {}
  const edgeLabels: Record<string, string> = {}
  for (let t = 0; t < k; t++) {
    const l = labels[at(t).id]
    if (l) edgeLabels[outer[t].id] = l
  }
  if (labels[pts[nextSeg].id]) edgeLabels[outer[k].id] = labels[pts[nextSeg].id]
  edgeLabels[innerPts[0].id] = 'Inner edge'
  for (let t = 1; t < k; t++) edgeLabels[innerPts[t].id] = 'Inner edge'
  if (labels[pts[prevSeg].id]) edgeLabels[innerPts[k].id] = labels[pts[prevSeg].id]

  const facing: PatternPiece = {
    id: createPieceId(),
    name: name ?? facingNameFor(piece, edge),
    points,
    closed: true,
    seamAllowance: { defaultMm: sa.defaultMm, perSegment, cornerMode: sa.cornerMode },
    grainLine,
    notches,
    edgeLabels,
    cutCount: piece.cutCount ?? 1,
    // Facings are almost always interfaced: one per facing piece cut.
    interfacingCount: piece.cutCount ?? 1,
    cutOnFold: onFold,
    labelSize: piece.labelSize,
    pieceAnnotations: [],
    internalPaths: [],
    darts: [],
  }
  // Darts on the faced edge are sewn before the facing goes on: fold them out of the facing.
  const edgeDarts = (piece.darts ?? []).filter((d) => idMap.has(d.pointId)).map((d) => ({ ...d, pointId: idMap.get(d.pointId)! }))
  if (edgeDarts.length) {
    const r = closeDartsInFacing(facing, edgeDarts, k + 1)
    const notes: string[] = []
    if (r.closed) {
      notes.push(
        r.closed === 1
          ? tr('The dart on this edge is closed in the facing, as it will be sewn in the garment.')
          : tr('The {0} darts on this edge are closed in the facing, as they will be sewn in the garment.', r.closed),
      )
    }
    if (r.skipped) {
      warnings.push(
        tr('A dart on this edge is shorter than the facing is wide (or sits on a corner), so it could not be closed: fold it out of the facing by hand before cutting.'),
      )
    }
    return { piece: r.piece, warnings, notes }
  }
  return { piece: facing, warnings }
}

function round(v: number) {
  return Math.round(v * 100) / 100
}
function rnd(p: XY): XY {
  return { x: round(p.x), y: round(p.y) }
}
function round2(p: XY): XY {
  return rnd(p)
}

/**
 * Grading for a facing made on the base size: each other size gets the facing traced off that
 * size's graded piece, stored as point deltas, so the facing follows every size.
 */
export function gradeFacing(
  source: PatternPiece,
  edge: FacingEdge,
  widthMm: number,
  facing: PatternPiece,
  grading: GradingTable,
): GradingTable {
  const deltas = { ...grading.deltas }
  for (const size of grading.sizes) {
    if (size === grading.baseSize) continue
    let sized: PatternPiece
    try {
      sized = buildFacing(applyGradingToPiece(source, grading, size), edge, widthMm).piece
    } catch {
      continue
    }
    if (sized.points.length !== facing.points.length) continue
    // The facing may have been moved on the sheet: deltas are relative to the unmoved base facing.
    const base = buildFacing(source, edge, widthMm).piece
    const d = { ...(deltas[size] ?? {}) }
    facing.points.forEach((p, i) => {
      const dx = sized.points[i].x - base.points[i].x
      const dy = sized.points[i].y - base.points[i].y
      if (Math.abs(dx) > 1e-6 || Math.abs(dy) > 1e-6) d[p.id] = { dx, dy }
    })
    deltas[size] = d
  }
  return { ...grading, deltas }
}

/**
 * After the pieces a facing was made from change (new measurements), each facing follows: it is
 * made again from the old and the new piece, and moves by the difference, so changes made to the
 * facing by hand (and where it sits on the sheet) are kept. Sizes are graded again.
 */
export function followFacings(
  before: PatternPiece[],
  after: PatternPiece[],
  grading: GradingTable,
): { pieces: PatternPiece[]; grading: GradingTable; followed: string[]; skipped: string[] } {
  const followed: string[] = []
  const skipped: string[] = []
  let g = grading
  const pieces = after.map((f) => {
    const rec = f.facingOf
    if (!rec) return f
    const oldSrc = before.find((p) => p.id === rec.pieceId)
    const newSrc = after.find((p) => p.id === rec.pieceId)
    if (!oldSrc || !newSrc || oldSrc === newSrc) return f
    const start = oldSrc.points.findIndex((p) => p.id === rec.startPointId)
    if (start < 0 || newSrc.points.length !== oldSrc.points.length) {
      skipped.push(f.name || 'Facing')
      return f
    }
    const edge = { start, count: rec.count }
    let oldF: PatternPiece
    let newF: PatternPiece
    try {
      oldF = buildFacing(oldSrc, edge, rec.widthMm).piece
      newF = buildFacing(newSrc, edge, rec.widthMm).piece
    } catch {
      skipped.push(f.name || 'Facing')
      return f
    }
    if (oldF.points.length !== f.points.length || newF.points.length !== f.points.length) {
      skipped.push(f.name || 'Facing')
      return f
    }
    const d = (i: number) => ({ x: newF.points[i].x - oldF.points[i].x, y: newF.points[i].y - oldF.points[i].y })
    const handle = (i: number, which: 'in' | 'out', fallback: XY): XY => {
      const o = oldF.points[i].curve?.[which]
      const nw = newF.points[i].curve?.[which]
      return o && nw ? { x: nw.x - o.x, y: nw.y - o.y } : fallback
    }
    const points = f.points.map((p, i) => {
      const dd = d(i)
      const moved: PathPoint = { ...p, x: round(p.x + dd.x), y: round(p.y + dd.y) }
      if (p.curve) {
        const hi = handle(i, 'in', dd)
        const ho = handle(i, 'out', dd)
        moved.curve = { in: rnd(add(p.curve.in, hi)), out: rnd(add(p.curve.out, ho)) }
      }
      return moved
    })
    // The grainline moves with the facing's middle.
    const avg = f.points.reduce((s, _p, i) => add(s, d(i)), { x: 0, y: 0 })
    const shift = mul(avg, 1 / Math.max(1, f.points.length))
    const next: PatternPiece = {
      ...f,
      points,
      grainLine: f.grainLine ? { from: rnd(add(f.grainLine.from, shift)), to: rnd(add(f.grainLine.to, shift)) } : f.grainLine,
    }
    if (g.sizes.length > 1) g = gradeFacing(newSrc, edge, rec.widthMm, next, g)
    followed.push(f.name || 'Facing')
    return next
  })
  return { pieces, grading: g, followed, skipped }
}
