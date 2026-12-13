/**
 * More garments drafted from the same body measurements: a gathered skirt, a half-circle skirt
 * and a shell top (with or without sleeves). They build on the skirt and bodice blocks and keep
 * the same conventions: centre front on the left (x = 0) and cut on the fold, centre back cut
 * twice with a seam for the zip, edges named, seams that sew together recorded for "Check".
 */
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurements } from './bodyMeasurements'
import { arcPoints } from '../generators/arcs'
import { draftBodice } from './bodiceBlock'
import { draftWaistband } from './skirtBlock'
import { buildPiece, label, notchAt, segmentLength, toPathPoints } from './draftKit'

type XY = { x: number; y: number }

export interface SimpleOptions {
  seamMm: number
  hemMm: number
}

/** Where the zip ends on a centre back seam, from the waist. */
const ZIP_MM = 180

// ── Gathered skirt ─────────────────────────────────────────────────────────

export interface GatheredSkirtOptions extends SimpleOptions {
  /** Width of the skirt as a multiple of the waist (2 = gathered to half its width). */
  fullness: number
  includeWaistband: boolean
}

/**
 * A gathered (dirndl) skirt: two rectangles, gathered into the waistband. The width is the
 * waist × fullness, but never less than the hip plus room to walk, so it always passes over
 * the hips with the zip open.
 */
export function draftGatheredSkirt(m: BodyMeasurements, opts: Partial<GatheredSkirtOptions> = {}): PatternPiece[] {
  const o: GatheredSkirtOptions = { seamMm: 15, hemMm: 30, fullness: 2, includeWaistband: true, ...opts }
  const width = Math.max(m.waist * o.fullness, m.hip + 200)
  const q = width / 4 // each half panel
  const L = m.skirtLength
  const panel = (kind: 'front' | 'back'): PatternPiece => {
    const isFront = kind === 'front'
    const points = toPathPoints([
      { x: 0, y: 0 },
      { x: q, y: 0 },
      { x: q, y: L },
      { x: 0, y: L },
    ])
    // Segments: 0 waist, 1 side seam, 2 hem, 3 centre front/back
    const piece = buildPiece({
      name: isFront ? 'Skirt front' : 'Skirt back',
      edgeNames: ['Waist', 'Side seam', 'Hem', isFront ? 'Centre front' : 'Centre back'],
      points,
      seamMm: o.seamMm,
      seamPerSegment: isFront ? { 2: o.hemMm, 3: 0 } : { 2: o.hemMm },
      grain: { from: { x: q * 0.5, y: L * 0.2 }, to: { x: q * 0.5, y: L * 0.7 } },
      notches: isFront ? [] : [notchAt(points, 3, L - ZIP_MM)],
      annotations: [label(10, 22, 'Gather to fit'), label(8, L * 0.85, isFront ? 'CF fold' : 'CB seam')],
      cutCount: isFront ? 1 : 2,
      cutOnFold: isFront,
    })
    piece.namedEdges = [{ kind: 'seam', seam: 'Skirt side seam', side: isFront ? 'a' : 'b', fromPointId: points[1].id, toPointId: points[2].id }]
    return piece
  }
  const pieces = [panel('front'), panel('back')]
  // The waistband fits the waist, not the gathered width.
  if (o.includeWaistband) pieces.push(draftWaistband(m.waist + 10, o))
  return pieces
}

// ── Half-circle skirt ──────────────────────────────────────────────────────

/**
 * A ring sector with its first straight edge on x = 0 (the centre front/back line), waist at
 * the top, spreading to the right. Points: 0 centre waist, 1 side waist, 2 side hem, 3 centre
 * hem. Segments: 0 waist, 1 side seam, 2 hem, 3 centre.
 */
function sectorPanel(innerR: number, outerR: number, sweep: number) {
  const down = Math.PI / 2
  const inner = arcPoints(innerR, down, down - sweep)
  const outer = arcPoints(outerR, down - sweep, down)
  const third = (a: XY, b: XY): XY => ({ x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 })
  const i0 = inner[0]
  const i1 = inner[inner.length - 1]
  const o0 = outer[0]
  const o1 = outer[outer.length - 1]
  i1.curve = { in: i1.curve!.in, out: third(i1, o0) }
  o0.curve = { in: third(o0, i1), out: o0.curve!.out }
  o1.curve = { in: o1.curve!.in, out: third(o1, i0) }
  i0.curve = { in: third(i0, o1), out: i0.curve!.out }
  // Shift so the centre waist sits at y = 0.
  const pts = [...inner, ...outer].map((p) => ({
    ...p,
    y: p.y - innerR,
    curve: p.curve ? { in: { ...p.curve.in, y: p.curve.in.y - innerR }, out: { ...p.curve.out, y: p.curve.out.y - innerR } } : undefined,
  }))
  return pts
}

/**
 * A half-circle skirt: front and back are each a quarter circle, the front cut on the fold and
 * the back cut twice with a centre back seam for the zip. Quarter panels fit on 140–150 cm
 * fabric; one half circle in a piece would not. The hem gets a narrow allowance: a curved hem
 * only turns up flat when it is narrow.
 */
export function draftCircleSkirt(m: BodyMeasurements, opts: Partial<SimpleOptions & { includeWaistband: boolean }> = {}): PatternPiece[] {
  const o = { seamMm: 15, hemMm: 10, includeWaistband: true, ...opts }
  const waist = m.waist + 10
  const r = waist / Math.PI // half circle: π r = waist
  const L = m.skirtLength
  const sweep = Math.PI / 4 // each half panel: an eighth of a circle; ×4 = a half circle
  const hem = Math.min(o.hemMm, 15)
  const panel = (kind: 'front' | 'back'): PatternPiece => {
    const isFront = kind === 'front'
    const points = sectorPanel(r, r + L, sweep)
    const gx = (r + L) * Math.sin(sweep) * 0.3
    const piece = buildPiece({
      name: isFront ? 'Skirt front' : 'Skirt back',
      edgeNames: ['Waist', 'Side seam', 'Hem', isFront ? 'Centre front' : 'Centre back'],
      points,
      seamMm: o.seamMm,
      seamPerSegment: isFront ? { 2: hem, 3: 0 } : { 2: hem },
      grain: { from: { x: gx, y: L * 0.35 }, to: { x: gx, y: L * 0.8 } },
      notches: isFront ? [] : [notchAt(points, 3, L - ZIP_MM)],
      annotations: [label(8, L * 0.9, isFront ? 'CF fold' : 'CB seam'), label(gx + 6, L * 0.3, 'Let it hang 24 h before hemming')],
      cutCount: isFront ? 1 : 2,
      cutOnFold: isFront,
    })
    piece.namedEdges = [{ kind: 'seam', seam: 'Skirt side seam', side: isFront ? 'a' : 'b', fromPointId: points[1].id, toPointId: points[2].id }]
    return piece
  }
  const front = panel('front')
  const back = panel('back')
  const pieces = [front, back]
  if (o.includeWaistband) pieces.push(draftWaistband((segmentLength(front.points, 0) + segmentLength(back.points, 0)) * 2, o))
  return pieces
}

// ── Shell top ──────────────────────────────────────────────────────────────

/**
 * A shell top: the bodice block with more ease, the waist darts left out (it hangs straight
 * from the bust), the side seams carried down past the hip. The side bust dart stays: it
 * shapes the front over the bust and keeps the side seams the same length. The back keeps its
 * centre back seam, so it can take a zip or buttons (Opening…) — or cut it on the fold if the
 * neckline is wide enough to pull over the head.
 */
export function draftShellTop(m: BodyMeasurements, opts: Partial<SimpleOptions> = {}) {
  const o = { seamMm: 15, hemMm: 25, ...opts }
  const b = draftBodice(m, { seamMm: o.seamMm, bustEaseMm: 100 })
  const below = m.waistToHip + 50 // hem a little below the hip
  const hipEase = 100

  const extend = (piece: PatternPiece, kind: 'front' | 'back'): PatternPiece => {
    const isFront = kind === 'front'
    const pts = piece.points
    const under = pts[3]
    const waistSide = pts[4]
    const centreWaist = pts[5]
    const hipQ = (m.hip + hipEase) / 4 + (isFront ? 5 : -5)
    const hemY = waistSide.y + below
    // Straight down from the underarm, or out to the hip when the hip is wider.
    const hemSide = { ...waistSide, x: Math.max(under.x, hipQ), y: hemY, curve: undefined }
    const hemCentre = { ...centreWaist, x: 0, y: centreWaist.y + below, curve: undefined }
    const points = [...pts.slice(0, 4), hemSide, hemCentre]
    const sideXAt = (y: number) => under.x + ((hemSide.x - under.x) * (y - under.y)) / (hemSide.y - under.y || 1)
    // Segments: 0 neck, 1 shoulder, 2 armhole, 3 side seam, 4 hem, 5 centre front/back
    const oldSide = segmentLength(pts, 3)
    const newSide = segmentLength(points, 3)
    const keepOnSide = (t: number) => (t * oldSide) / newSide
    const darts = (piece.darts ?? [])
      .filter((d) => d.pointId === under.id) // the side bust dart; waist darts go
      .map((d) => ({ ...d, t: keepOnSide(d.t) }))
    const notches = piece.notches.map((n) => (n.pointId === under.id ? { ...n, t: keepOnSide(n.t) } : n))
    const gx = piece.grainLine ? piece.grainLine.from.x : 40
    const out = buildPiece({
      name: isFront ? 'Top front' : 'Top back',
      edgeNames: ['Neckline', 'Shoulder seam', 'Armhole', 'Side seam', 'Hem', isFront ? 'Centre front' : 'Centre back'],
      points,
      seamMm: o.seamMm,
      seamPerSegment: isFront ? { 4: o.hemMm, 5: 0 } : { 4: o.hemMm },
      grain: { from: { x: gx, y: (piece.grainLine?.from.y ?? 80) }, to: { x: gx, y: hemY - 60 } },
      notches: [...notches, ...(isFront ? [] : [notchAt(points, 5, segmentLength(points, 5) - 250)])],
      darts,
      annotations: [
        ...(piece.pieceAnnotations ?? []).filter((a) => /BP/.test(a.text)),
        label(8, hemY - 40, isFront ? 'CF fold' : 'CB seam'),
        label(8, waistSide.y - 4, 'Waist'),
      ],
      // The waist level, marked across (handy for adding a tie or elastic later).
      internal: [[{ x: 0, y: waistSide.y }, { x: sideXAt(waistSide.y), y: waistSide.y }]],
      cutCount: isFront ? 1 : 2,
      cutOnFold: isFront,
    })
    out.namedEdges = [
      { kind: 'armhole', fromPointId: points[2].id, toPointId: points[3].id },
      { kind: 'seam', seam: 'Side seam', side: isFront ? 'a' : 'b', fromPointId: points[3].id, toPointId: points[4].id },
      { kind: 'seam', seam: 'Shoulder seam', side: isFront ? 'a' : 'b', eased: !isFront, fromPointId: points[1].id, toPointId: points[2].id },
    ]
    return out
  }
  return { front: extend(b.front, 'front'), back: extend(b.back, 'back'), armholeMm: b.frontArmholeMm + b.backArmholeMm }
}
