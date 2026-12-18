/**
 * Openings: turn a piece cut on the fold (a bodice or skirt front, a back) into two halves that
 * open at that edge, with a button extension and buttonholes, or a plain seam for a zip.
 *
 * Buttons: the edge moves out by the extension (the overlap, about the button's diameter), the
 * old fold line stays marked as the centre line, and buttonholes are marked on it: horizontal,
 * starting 3 mm past the centre line into the extension, as long as the button plus 3 mm. Buttons
 * are sewn on the centre line of the other half, at the same heights.
 *
 * Zip: the fold becomes a seam with an allowance, and the zip's end is marked with a notch.
 *
 * Either way the piece is cut twice (a left and a right half) instead of once on the fold.
 * Grading follows: the new points move with the centre line in every size.
 */
import type { GradingTable, Notch, PathPoint, PatternPiece, PieceAnnotation } from '../types/visual'
import { createPointId } from '../types/visual'
import { foldSegmentIndex } from './layout/cutting'
import { getEffectiveSeamAllowance, pieceHitTest } from './visualEngine'
import { t } from '../i18n'

type XY = { x: number; y: number }

export type OpeningKind = 'buttons' | 'zip'

export interface OpeningOptions {
  kind: OpeningKind
  /** Button diameter (buttons only). */
  buttonMm: number
  /** Number of buttons (buttons only). */
  count: number
  /** First button: distance from the top of the edge (the neckline or waist end). */
  firstMm: number
  /** Last button: distance from the bottom of the edge. */
  lastFromBottomMm: number
  /** Zip length from the top (zip only). */
  zipMm: number
}

export const DEFAULT_OPENING: OpeningOptions = {
  kind: 'buttons',
  buttonMm: 15,
  count: 5,
  firstMm: 15,
  lastFromBottomMm: 60,
  zipMm: 180,
}

export interface OpeningPlan {
  /** Segment on the fold. */
  segment: number
  /** Ends of the fold edge, "top" being the end nearer y = min (neckline / waist). */
  top: XY
  bottom: XY
  lengthMm: number
  /** Points along the edge where buttons go (centre line), top first. */
  buttons: XY[]
  /** Unit vector pointing out of the piece, across the edge. */
  outward: XY
  extensionMm: number
}

export interface OpeningResult {
  piece: PatternPiece
  grading: GradingTable
  plan: OpeningPlan
}

const sub = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y })
const add = (a: XY, b: XY): XY => ({ x: a.x + b.x, y: a.y + b.y })
const mul = (a: XY, s: number): XY => ({ x: a.x * s, y: a.y * s })
const lerp = (a: XY, b: XY, t: number): XY => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const r2 = (v: number) => Math.round(v * 100) / 100
const rp = (p: XY): XY => ({ x: r2(p.x), y: r2(p.y) })

/**
 * The edge a piece can open at: its fold, or else a straight centre front / centre back seam
 * (a skirt or bodice back cut twice). Null when it has neither.
 */
export function openingSegment(piece: PatternPiece): number | null {
  const fold = foldSegmentIndex(piece)
  if (fold != null) return fold
  return centreSeamIndex(piece)
}

function centreSeamIndex(piece: PatternPiece): number | null {
  if (!piece.closed || piece.cutOnFold) return null
  const n = piece.points.length
  for (let i = 0; i < n; i++) {
    const a = piece.points[i]
    const b = piece.points[(i + 1) % n]
    if (!/^centre (front|back)$/i.test(piece.edgeLabels?.[a.id] ?? '')) continue
    if (a.curve && b.curve) continue // curved: not an edge to put buttons or a zip on
    return i
  }
  return null
}

/** True when the piece opens at its fold (rather than at a seam it already has). */
export function opensAtFold(piece: PatternPiece): boolean {
  return foldSegmentIndex(piece) != null
}

export function planOpening(piece: PatternPiece, opts: OpeningOptions): OpeningPlan | null {
  const segment = openingSegment(piece)
  if (segment == null) return null
  const n = piece.points.length
  const a = piece.points[segment]
  const b = piece.points[(segment + 1) % n]
  const lengthMm = Math.hypot(b.x - a.x, b.y - a.y)
  if (lengthMm < 1) return null
  const dir = mul(sub(b, a), 1 / lengthMm)
  const nrm = { x: -dir.y, y: dir.x }
  const mid = lerp(a, b, 0.5)
  const outward = pieceHitTest(piece, mid.x + nrm.x * 2, mid.y + nrm.y * 2) ? mul(nrm, -1) : nrm
  const [top, bottom] = a.y <= b.y ? [xy(a), xy(b)] : [xy(b), xy(a)]
  const buttons: XY[] = []
  if (opts.kind === 'buttons' && opts.count > 0) {
    const first = Math.max(0, Math.min(lengthMm, opts.firstMm))
    const last = Math.max(first, Math.min(lengthMm, lengthMm - opts.lastFromBottomMm))
    const count = Math.max(1, Math.round(opts.count))
    for (let i = 0; i < count; i++) {
      const d = count === 1 ? first : first + ((last - first) * i) / (count - 1)
      buttons.push(lerp(top, bottom, d / lengthMm))
    }
  }
  return { segment, top, bottom, lengthMm, buttons, outward, extensionMm: opts.kind === 'buttons' ? opts.buttonMm : 0 }
}

function xy(p: XY): XY {
  return { x: p.x, y: p.y }
}

export function applyOpening(piece: PatternPiece, grading: GradingTable, opts: OpeningOptions): OpeningResult {
  const plan = planOpening(piece, opts)
  if (!plan) throw new Error(t('This piece has no fold or centre seam to open.'))
  const n = piece.points.length
  const i = plan.segment
  const A = piece.points[i]
  const B = piece.points[(i + 1) % n]
  const sa = getEffectiveSeamAllowance(piece)
  const orig = (k: number) => sa.perSegment[((k % n) + n) % n] ?? sa.defaultMm
  const labels = piece.edgeLabels ?? {}
  const centreName = labels[A.id] ?? 'Centre'
  const edgeName = /back/i.test(centreName) || /back/i.test(piece.name) ? 'Back opening' : 'Front opening'

  let points: PathPoint[]
  const perSegment: Record<number, number> = {}
  const edgeLabels: Record<string, string> = { ...labels }
  const newPointDeltaSource: Array<{ id: string; from: string }> = []

  if (opts.kind === 'buttons') {
    const ext = mul(plan.outward, plan.extensionMm)
    const A2: PathPoint = { id: createPointId(), ...rp(add(A, ext)) }
    const B2: PathPoint = { id: createPointId(), ...rp(add(B, ext)) }
    points = [...piece.points.slice(0, i + 1), A2, B2, ...piece.points.slice(i + 1)]
    // The ends of the fold edge are corners now: drop handles pointing along the old fold.
    points = points.map((p) => {
      if ((p.id === A.id || p.id === B.id) && p.curve) {
        const other = p.id === A.id ? A2 : B2
        const third = { x: p.x + (other.x - p.x) / 3, y: p.y + (other.y - p.y) / 3 }
        return { ...p, curve: p.id === A.id ? { in: p.curve.in, out: third } : { in: third, out: p.curve.out } }
      }
      return p
    })
    // Segment indices: …, i: A→A2, i+1: A2→B2 (the new edge), i+2: B2→B, then the old i+1… shifted by 2.
    for (let k = 0; k < points.length; k++) {
      let mm: number
      if (k < i) mm = orig(k)
      else if (k === i) mm = orig(i - 1) // continues the edge before the fold (waist / hem)
      else if (k === i + 1) mm = sa.defaultMm
      else if (k === i + 2) mm = orig(i + 1) // continues the edge after it (neckline / waist)
      else mm = orig(k - 2)
      if (mm !== sa.defaultMm) perSegment[k] = mm
    }
    if (labels[piece.points[(i - 1 + n) % n].id]) edgeLabels[A.id] = labels[piece.points[(i - 1 + n) % n].id]
    else delete edgeLabels[A.id]
    edgeLabels[A2.id] = edgeName
    if (labels[B.id]) edgeLabels[B2.id] = labels[B.id]
    newPointDeltaSource.push({ id: A2.id, from: A.id }, { id: B2.id, from: B.id })
  } else {
    points = piece.points
    for (let k = 0; k < n; k++) {
      // A fold has no allowance: it gets the usual one. A seam keeps its own.
      const mm = k === i ? (orig(i) > 0 ? orig(i) : sa.defaultMm) : orig(k)
      if (mm !== sa.defaultMm) perSegment[k] = mm
    }
    edgeLabels[A.id] = edgeName
  }

  // Markings: the centre line, buttonholes (or the zip end).
  const internalPaths = [...(piece.internalPaths ?? [])]
  const annotations: PieceAnnotation[] = [...(piece.pieceAnnotations ?? [])].filter(
    (a) => !/^(CF|CB)( fold)?$/i.test(a.text.trim()),
  )
  const notches: Notch[] = [...piece.notches]
  const markDeltaT: Array<{ id: string; t: number }> = [] // new marking points, by position along the edge (0 = A, 1 = B)
  const tOf = (p: XY) => {
    const L2 = (B.x - A.x) ** 2 + (B.y - A.y) ** 2 || 1
    return ((p.x - A.x) * (B.x - A.x) + (p.y - A.y) * (B.y - A.y)) / L2
  }
  const centreLabel = /back/i.test(edgeName) ? 'CB' : 'CF'
  if (opts.kind === 'buttons') {
    const cA: PathPoint = { id: createPointId(), ...rp(A) }
    const cB: PathPoint = { id: createPointId(), ...rp(B) }
    internalPaths.push([cA, cB])
    markDeltaT.push({ id: cA.id, t: 0 }, { id: cB.id, t: 1 })
    const holeLen = opts.buttonMm + 3
    for (const p of plan.buttons) {
      const start = add(p, mul(plan.outward, 3))
      const end = sub(p, mul(plan.outward, holeLen - 3))
      const h1: PathPoint = { id: createPointId(), ...rp(start) }
      const h2: PathPoint = { id: createPointId(), ...rp(end) }
      internalPaths.push([h1, h2])
      const t = tOf(p)
      markDeltaT.push({ id: h1.id, t }, { id: h2.id, t })
    }
    const labelAt = lerp(plan.top, plan.bottom, 0.5)
    const lab: PieceAnnotation = { id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ...rp(sub(labelAt, mul(plan.outward, 6))), text: centreLabel }
    annotations.push(lab)
    markDeltaT.push({ id: lab.id, t: tOf(labelAt) })
  } else {
    // Zip end: a notch on the opening edge, zipMm from the top.
    const L = plan.lengthMm
    const fromA = A.y <= B.y ? Math.min(L, opts.zipMm) : Math.max(0, L - opts.zipMm)
    notches.push({
      id: `notch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      pointId: A.id,
      t: Math.max(0.01, Math.min(0.99, fromA / L)),
      side: 'left', // drafted notches all use 'left'; the drawing points them into the piece
      type: 'v',
      depthMm: 6,
    })
  }

  const next: PatternPiece = {
    ...piece,
    points,
    cutOnFold: undefined,
    cutCount: Math.max(2, piece.cutCount ?? 1),
    seamAllowance: { defaultMm: sa.defaultMm, perSegment, cornerMode: sa.cornerMode },
    segmentSeamAllowances: undefined,
    edgeLabels,
    internalPaths,
    pieceAnnotations: annotations,
    notches,
  }
  // Grading: new points move like the fold edge's ends; markings like the point along it.
  const deltas = { ...grading.deltas }
  for (const size of Object.keys(deltas)) {
    const d = { ...deltas[size] }
    const dA = d[A.id] ?? { dx: 0, dy: 0 }
    const dB = d[B.id] ?? { dx: 0, dy: 0 }
    for (const s of newPointDeltaSource) {
      const src = d[s.from]
      if (src) d[s.id] = { ...src }
    }
    for (const m of markDeltaT) {
      const dx = dA.dx + (dB.dx - dA.dx) * m.t
      const dy = dA.dy + (dB.dy - dA.dy) * m.t
      if (dx || dy) d[m.id] = { dx, dy }
    }
    deltas[size] = d
  }
  return { piece: next, grading: { ...grading, deltas }, plan }
}
