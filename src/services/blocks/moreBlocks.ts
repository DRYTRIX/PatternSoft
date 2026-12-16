/**
 * More garments drafted from the same body measurements: a gathered skirt, a half-circle skirt
 * and a shell top (with or without sleeves). They build on the skirt and bodice blocks and keep
 * the same conventions: centre front on the left (x = 0) and cut on the fold, centre back cut
 * twice with a seam for the zip, edges named, seams that sew together recorded for "Check".
 */
import type { PathPoint, PatternPiece } from '../../types/visual'
import { createPointId } from '../../types/visual'
import type { BodyMeasurements } from './bodyMeasurements'
import { arcPoints } from '../generators/arcs'
import { draftBodice } from './bodiceBlock'
import { draftSkirt, draftWaistband } from './skirtBlock'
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
  const o: GatheredSkirtOptions = {
    seamMm: 15,
    hemMm: 30,
    fullness: 2,
    includeWaistband: true,
    ...opts,
  }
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
      grain: {
        from: { x: q * 0.5, y: L * 0.2 },
        to: { x: q * 0.5, y: L * 0.7 },
      },
      notches: isFront ? [] : [notchAt(points, 3, L - ZIP_MM)],
      annotations: [label(10, 22, 'Gather to fit'), label(8, L * 0.85, isFront ? 'CF fold' : 'CB seam')],
      cutCount: isFront ? 1 : 2,
      cutOnFold: isFront,
    })
    piece.namedEdges = [
      {
        kind: 'seam',
        seam: 'Skirt side seam',
        side: isFront ? 'a' : 'b',
        fromPointId: points[1].id,
        toPointId: points[2].id,
      },
    ]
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
  const third = (a: XY, b: XY): XY => ({
    x: a.x + (b.x - a.x) / 3,
    y: a.y + (b.y - a.y) / 3,
  })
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
    curve: p.curve
      ? {
          in: { ...p.curve.in, y: p.curve.in.y - innerR },
          out: { ...p.curve.out, y: p.curve.out.y - innerR },
        }
      : undefined,
  }))
  return pts
}

/**
 * A half-circle skirt: front and back are each a quarter circle, the front cut on the fold and
 * the back cut twice with a centre back seam for the zip. Quarter panels fit on 140–150 cm
 * fabric; one half circle in a piece would not. The hem gets a narrow allowance: a curved hem
 * only turns up flat when it is narrow.
 */
export interface CircleSkirtOptions extends SimpleOptions {
  includeWaistband: boolean
  /** Half circle (default) or full circle. */
  full: boolean
  /** Waist seam length to fit, mm (default: the waist + 1 cm ease). */
  waistSeamMm?: number
}

export function draftCircleSkirt(m: BodyMeasurements, opts: Partial<CircleSkirtOptions> = {}): PatternPiece[] {
  const o = {
    seamMm: 15,
    hemMm: 10,
    includeWaistband: true,
    full: false,
    ...opts,
  }
  const waist = o.waistSeamMm ?? m.waist + 10
  // Half circle: π r = waist; full circle: 2π r = waist.
  const r = waist / (o.full ? 2 * Math.PI : Math.PI)
  const L = m.skirtLength
  // Every panel is an eighth of a circle (π/4): a half circle is front (on the fold) + back ×2.
  // A full circle adds four side panels — a quarter circle in one piece would not fit on
  // 150 cm fabric folded in half.
  const sweep = Math.PI / 4
  const hem = Math.min(o.hemMm, 15)
  const panel = (kind: 'front' | 'back' | 'side'): PatternPiece => {
    const isFront = kind === 'front'
    const isSide = kind === 'side'
    const points = sectorPanel(r, r + L, sweep)
    const gx = (r + L) * Math.sin(sweep) * 0.3
    const piece = buildPiece({
      name: isSide ? 'Skirt side panel' : isFront ? 'Skirt front' : 'Skirt back',
      edgeNames: ['Waist', 'Side seam', 'Hem', isSide ? 'Side seam' : isFront ? 'Centre front' : 'Centre back'],
      points,
      seamMm: o.seamMm,
      seamPerSegment: isFront ? { 2: hem, 3: 0 } : { 2: hem },
      grain: { from: { x: gx, y: L * 0.35 }, to: { x: gx, y: L * 0.8 } },
      notches: kind === 'back' ? [notchAt(points, 3, L - ZIP_MM)] : [],
      annotations: [
        ...(isSide ? [] : [label(8, L * 0.9, isFront ? 'CF fold' : 'CB seam')]),
        label(gx + 6, L * 0.3, 'Let it hang 24 h before hemming'),
      ],
      cutCount: isSide ? 4 : isFront ? 1 : 2,
      cutOnFold: isFront,
    })
    // Front and back sew to side panels (full) or to each other (half). Each side panel has a
    // seam on both edges: one counted with the front's, one with the back's.
    piece.namedEdges = [
      {
        kind: 'seam',
        seam: 'Skirt side seam',
        side: isFront ? 'a' : 'b',
        fromPointId: points[1].id,
        toPointId: points[2].id,
      },
      ...(isSide
        ? [
            {
              kind: 'seam' as const,
              seam: 'Skirt side seam',
              side: 'a' as const,
              fromPointId: points[3].id,
              toPointId: points[0].id,
            },
          ]
        : []),
      {
        kind: 'seam',
        seam: 'Waist seam',
        side: 'b',
        fromPointId: points[0].id,
        toPointId: points[1].id,
      },
    ]
    return piece
  }
  const front = panel('front')
  const back = panel('back')
  const pieces = o.full ? [front, back, panel('side')] : [front, back]
  if (o.includeWaistband) pieces.push(draftWaistband(waist, o))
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
export interface ShellOptions extends SimpleOptions {
  /** Hem below the waist, mm (default: a little below the hip). */
  belowWaistMm?: number
  /** Extra width at the hem, each side seam, mm (a dress flares a little to walk in). */
  hemFlareMm: number
  /** Piece names start with this ("Top", "Dress"). */
  name: string
}

export function draftShellTop(m: BodyMeasurements, opts: Partial<ShellOptions> = {}) {
  const o = { seamMm: 15, hemMm: 25, hemFlareMm: 0, name: 'Top', ...opts }
  const b = draftBodice(m, { seamMm: o.seamMm, bustEaseMm: 100 })
  const below = o.belowWaistMm ?? m.waistToHip + 50
  const hipEase = 100
  // A long garment gets a point at the hip, so the side seam clears the hip and then flares.
  const withHip = below > m.waistToHip + 80

  const extend = (piece: PatternPiece, kind: 'front' | 'back'): PatternPiece => {
    const isFront = kind === 'front'
    const pts = piece.points
    const under = pts[3]
    const waistSide = pts[4]
    const centreWaist = pts[5]
    const hipQ = (m.hip + hipEase) / 4 + (isFront ? 5 : -5)
    const hemY = waistSide.y + below
    const sideX = Math.max(under.x, hipQ)
    // Straight down from the underarm, or out to the hip when the hip is wider.
    const hipSide = {
      ...waistSide,
      x: sideX,
      y: waistSide.y + m.waistToHip,
      curve: undefined,
    }
    const hemSide = {
      ...waistSide,
      id: createPointId(),
      x: sideX + o.hemFlareMm,
      y: hemY,
      curve: undefined,
    }
    const hemCentre = {
      ...centreWaist,
      x: 0,
      y: centreWaist.y + below,
      curve: undefined,
    }
    const points = withHip ? [...pts.slice(0, 4), hipSide, hemSide, hemCentre] : [...pts.slice(0, 4), hemSide, hemCentre]
    // The centre now runs straight from the hem to the neck: point the neck's incoming handle
    // along it (the bodice's handle pointed at its old centre waist, which bent the line).
    const neck = points[0]
    if (neck.curve) points[0] = { ...neck, curve: { ...neck.curve, in: { x: 0, y: neck.y + (hemCentre.y - neck.y) / 3 } } }
    const sideEnd = withHip ? hipSide : hemSide
    const sideXAt = (y: number) => under.x + ((sideEnd.x - under.x) * (y - under.y)) / (sideEnd.y - under.y || 1)
    const hemI = withHip ? 5 : 4
    // Zip end: 25 cm down a top; past the waist on a dress, so it steps in over the hips.
    const zipFromNeck = withHip ? centreWaist.y - pts[0].y + ZIP_MM : 250
    const centreI = hemI + 1
    // Segments: 0 neck, 1 shoulder, 2 armhole, 3 side seam (4 its continuation), hem, centre
    const oldSide = segmentLength(pts, 3)
    const newSide = segmentLength(points, 3)
    const keepOnSide = (t: number) => (t * oldSide) / newSide
    const darts = (piece.darts ?? [])
      .filter((d) => d.pointId === under.id) // the side bust dart; waist darts go
      .map((d) => ({ ...d, t: keepOnSide(d.t) }))
    const notches = piece.notches.map((n) => (n.pointId === under.id ? { ...n, t: keepOnSide(n.t) } : n))
    const gx = piece.grainLine ? piece.grainLine.from.x : 40
    const out = buildPiece({
      name: `${o.name} ${isFront ? 'front' : 'back'}`,
      edgeNames: [
        'Neckline',
        'Shoulder seam',
        'Armhole',
        'Side seam',
        ...(withHip ? ['Side seam'] : []),
        'Hem',
        isFront ? 'Centre front' : 'Centre back',
      ],
      points,
      seamMm: o.seamMm,
      seamPerSegment: isFront ? { [hemI]: o.hemMm, [centreI]: 0 } : { [hemI]: o.hemMm },
      grain: {
        from: { x: gx, y: piece.grainLine?.from.y ?? 80 },
        to: { x: gx, y: hemY - 60 },
      },
      notches: [...notches, ...(isFront ? [] : [notchAt(points, centreI, segmentLength(points, centreI) - zipFromNeck)])],
      darts,
      annotations: [
        ...(piece.pieceAnnotations ?? []).filter((a) => /BP/.test(a.text)),
        label(8, hemY - 40, isFront ? 'CF fold' : 'CB seam'),
        label(8, waistSide.y - 4, 'Waist'),
      ],
      // The waist level, marked across (handy for adding a tie or elastic later).
      internal: [
        [
          { x: 0, y: waistSide.y },
          { x: sideXAt(waistSide.y), y: waistSide.y },
        ],
      ],
      cutCount: isFront ? 1 : 2,
      cutOnFold: isFront,
    })
    out.namedEdges = [
      { kind: 'armhole', fromPointId: points[2].id, toPointId: points[3].id },
      {
        kind: 'seam',
        seam: 'Side seam',
        side: isFront ? 'a' : 'b',
        fromPointId: points[3].id,
        toPointId: points[hemI].id,
      },
      {
        kind: 'seam',
        seam: 'Shoulder seam',
        side: isFront ? 'a' : 'b',
        eased: !isFront,
        fromPointId: points[1].id,
        toPointId: points[2].id,
      },
    ]
    return out
  }
  return {
    front: extend(b.front, 'front'),
    back: extend(b.back, 'back'),
    armholeMm: b.frontArmholeMm + b.backArmholeMm,
  }
}

// ── Pull-on skirt ──────────────────────────────────────────────────────────

/**
 * A pull-on skirt with an elastic waist: two rectangles, both cut on the fold, wide enough to
 * pass over the hips, with a casing folded down at the top. No zip, no waistband.
 */
export function draftElasticSkirt(m: BodyMeasurements, opts: Partial<SimpleOptions> = {}): PatternPiece[] {
  const o = { seamMm: 15, hemMm: 30, ...opts }
  const q = Math.max(m.hip + 200, m.waist * 1.6) / 4
  const casing = 70 // folded down twice over 3 cm elastic
  const L = m.skirtLength + casing
  const panel = (kind: 'front' | 'back'): PatternPiece => {
    const isFront = kind === 'front'
    const points = toPathPoints([
      { x: 0, y: 0 },
      { x: q, y: 0 },
      { x: q, y: L },
      { x: 0, y: L },
    ])
    const piece = buildPiece({
      name: isFront ? 'Skirt front' : 'Skirt back',
      edgeNames: ['Casing', 'Side seam', 'Hem', isFront ? 'Centre front' : 'Centre back'],
      points,
      seamMm: o.seamMm,
      seamPerSegment: { 0: 0, 2: o.hemMm, 3: 0 },
      grain: {
        from: { x: q * 0.5, y: L * 0.25 },
        to: { x: q * 0.5, y: L * 0.75 },
      },
      annotations: [
        label(8, casing / 2 - 4, 'Fold · casing'),
        label(8, casing + 14, `Elastic: waist − 5 cm`),
        label(8, L * 0.85, isFront ? 'CF fold' : 'CB fold'),
      ],
      internal: [
        [
          { x: 0, y: casing / 2 },
          { x: q, y: casing / 2 },
        ],
        [
          { x: 0, y: casing },
          { x: q, y: casing },
        ],
      ],
      cutCount: 1,
      cutOnFold: true,
    })
    piece.namedEdges = [
      {
        kind: 'seam',
        seam: 'Skirt side seam',
        side: isFront ? 'a' : 'b',
        fromPointId: points[1].id,
        toPointId: points[2].id,
      },
    ]
    return piece
  }
  return [panel('front'), panel('back')]
}

// ── Six-gore skirt ─────────────────────────────────────────────────────────

/**
 * A six-gore skirt: six identical panels, fitted at the waist and hip by the seams (no darts)
 * and flaring to the hem. The zip goes in one seam at the back.
 */
export function draftGoredSkirt(
  m: BodyMeasurements,
  opts: Partial<SimpleOptions & { flareMm: number; includeWaistband: boolean }> = {}
): PatternPiece[] {
  const o = {
    seamMm: 15,
    hemMm: 30,
    flareMm: 60,
    includeWaistband: true,
    ...opts,
  }
  const w = (m.waist + 10) / 6 / 2 // half a gore at the waist
  const h = (m.hip + 40) / 6 / 2 // half a gore at the hip
  const hd = m.waistToHip
  const L = m.skirtLength
  const fl = o.flareMm
  const rise = fl > 0 ? Math.min(12, fl * 0.2) : 0
  const hemX = h + fl
  const unit = (dx: number, dy: number) => {
    const l = Math.hypot(dx, dy) || 1
    return { x: dx / l, y: dy / l }
  }
  const down = unit(hemX - h, L - rise - hd) // side seam direction below the hip
  const k = hd * 0.45
  const points = toPathPoints([
    { x: -w, y: 0, in: { x: -(w + (h - w) * 0.4), y: hd * 0.3 } },
    { x: w, y: 0, out: { x: w + (h - w) * 0.4, y: hd * 0.3 } },
    { x: h, y: hd, in: { x: h - down.x * k, y: hd - down.y * k } },
    { x: hemX, y: L - rise, out: { x: hemX * 0.4, y: L + rise / 3 } },
    { x: -hemX, y: L - rise, in: { x: -hemX * 0.4, y: L + rise / 3 } },
    { x: -h, y: hd, out: { x: -h + down.x * k, y: hd - down.y * k } },
  ])
  // Segments: 0 waist, 1–2 seam, 3 hem, 4–5 seam.
  const gore = buildPiece({
    name: 'Skirt gore',
    edgeNames: ['Waist', 'Gore seam', 'Gore seam', 'Hem', 'Gore seam', 'Gore seam'],
    points,
    seamMm: o.seamMm,
    seamPerSegment: { 3: o.hemMm },
    grain: { from: { x: 0, y: hd + 30 }, to: { x: 0, y: L - 80 } },
    notches: [notchAt(points, 2, 0), notchAt(points, 5, 0)],
    annotations: [label(-h + 10, hd - 4, 'Hip line'), label(-30, L * 0.6, 'Zip in one back seam')],
    internal: [
      [
        { x: -h, y: hd },
        { x: h, y: hd },
      ],
    ],
    cutCount: 6,
  })
  gore.namedEdges = [
    {
      kind: 'seam',
      seam: 'Gore seam',
      side: 'a',
      fromPointId: points[1].id,
      toPointId: points[3].id,
    },
    {
      kind: 'seam',
      seam: 'Gore seam',
      side: 'b',
      fromPointId: points[4].id,
      toPointId: points[0].id,
    },
  ]
  const pieces = [gore]
  if (o.includeWaistband) pieces.push(draftWaistband(segmentLength(points, 0) * 6, o))
  return pieces
}

// ── Wrap skirt ─────────────────────────────────────────────────────────────

/**
 * A wrap skirt: the A-line skirt with each front half carried past the centre front so the
 * fronts cross over, a back cut on the fold (no zip: it wraps), and a waistband with ties.
 */
export function draftWrapSkirt(m: BodyMeasurements, opts: Partial<SimpleOptions> = {}): PatternPiece[] {
  const o = { seamMm: 15, hemMm: 25, ...opts }
  const [front, back] = draftSkirt(m, {
    seamMm: o.seamMm,
    hemMm: o.hemMm,
    flareMm: Math.max(50, m.skirtLength * 0.12),
    includeWaistband: false,
  })
  // Front points: 0 CF waist, 1 side waist, 2 hip, 3 hem side, 4 CF hem. The overlap goes past
  // the CF line by most of the front's width, so the skirt stays closed when walking.
  const fp = front.points
  const cfX = fp[0].x
  const overlap = Math.round((fp[2].x - cfX) * 0.8)
  const wrapX = cfX - overlap
  const hemY = fp[4].y
  const wrapHem: PathPoint = { id: createPointId(), x: wrapX, y: hemY }
  const wrapTop: PathPoint = { id: createPointId(), x: wrapX, y: fp[0].y }
  const cfHem: PathPoint = { ...fp[4], curve: fp[4].curve ? { in: fp[4].curve.in, out: { x: fp[4].x - overlap / 3, y: hemY } } : undefined }
  const points = [...fp.slice(0, 4), cfHem, wrapHem, wrapTop]
  // Segments: 0 waist, 1–2 side, 3 hem, 4 hem (overlap), 5 wrap edge, 6 waist (overlap).
  const labels = front.edgeLabels ?? {}
  const wrapFront: PatternPiece = {
    ...front,
    name: 'Skirt front',
    points,
    cutCount: 2,
    cutOnFold: undefined,
    edgeLabels: { ...labels, [cfHem.id]: 'Hem', [wrapHem.id]: 'Wrap edge', [wrapTop.id]: 'Waist' },
    seamAllowance: { ...front.seamAllowance!, perSegment: { 3: o.hemMm, 4: o.hemMm, 5: 20 } },
    pieceAnnotations: (front.pieceAnnotations ?? []).map((a) => (a.text === 'CF fold' ? { ...a, text: 'CF line' } : a)),
    internalPaths: [
      ...(front.internalPaths ?? []),
      [
        { id: createPointId(), x: cfX, y: fp[0].y },
        { id: createPointId(), x: cfX, y: hemY },
      ],
    ],
  }
  // Back: on the fold, no zip.
  const bp = back.points
  const centre = bp.length - 1
  const wrapBack: PatternPiece = {
    ...back,
    cutOnFold: true,
    cutCount: 1,
    seamAllowance: { ...back.seamAllowance!, perSegment: { ...back.seamAllowance!.perSegment, [centre]: 0 } },
    notches: back.notches.filter((n) => n.pointId !== bp[centre].id),
    pieceAnnotations: (back.pieceAnnotations ?? []).map((a) => (a.text === 'CB seam' ? { ...a, text: 'CB fold' } : a)),
  }
  // Waistband: the waist plus the overlap; ties are sewn to its ends.
  const sewn = (p: PatternPiece, segs: number[]) =>
    segs.reduce((sum, i) => sum + segmentLength(p.points, i), 0) - (p.darts ?? []).reduce((sum, d) => sum + d.widthMm, 0)
  const band = draftWaistband(sewn(wrapFront, [0, 6]) * 2 + sewn(wrapBack, [0]) * 2 - 30, o)
  const tieLen = 800
  const tiePts = toPathPoints([
    { x: 0, y: 0 },
    { x: tieLen, y: 0 },
    { x: tieLen, y: 60 },
    { x: 0, y: 60 },
  ])
  const tie = buildPiece({
    name: 'Tie',
    edgeNames: ['Fold edge', 'Tie end', 'Long edge', 'Sewn end'],
    points: tiePts,
    seamMm: 10,
    grain: { from: { x: tieLen * 0.3, y: 15 }, to: { x: tieLen * 0.7, y: 15 } },
    annotations: [label(10, 26, 'Fold lengthwise · 3 cm wide')],
    internal: [
      [
        { x: 0, y: 30 },
        { x: tieLen, y: 30 },
      ],
    ],
    cutCount: 2,
  })
  return [wrapFront, wrapBack, band, tie]
}
