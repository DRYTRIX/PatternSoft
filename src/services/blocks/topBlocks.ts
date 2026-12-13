/**
 * Tops without darts: a knit T-shirt (short or long sleeves, or a T-shirt dress), a tank top
 * and a boxy woven top with grown-on (kimono) sleeves. Front and back are cut on the fold;
 * the knit ones need no opening because the fabric stretches over the head.
 *
 * Same conventions as the bodice: centre on the left (x = 0), the shoulder-neck point at
 * y = 0, traced clockwise, edges named, seams that sew together recorded for "Check".
 */
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurements } from './bodyMeasurements'
import { draftSleeve } from './sleeveBlock'
import { buildPiece, doubleNotchAt, label, notchAt, pathLength, segmentLength, toPathPoints, type DraftPoint } from './draftKit'

export interface TeeOptions {
  seamMm: number
  hemMm: number
  sleeve: 'none' | 'short' | 'long'
  /** Hem below the waist, mm (default: just below the hip). A dress goes further. */
  belowWaistMm?: number
  /** Extra width at the hem, each side seam, mm. */
  hemFlareMm: number
  /** Piece names start with this ("T-shirt", "Dress"…). */
  name: string
  /** A tank top: narrow shoulders, a deeper armhole and a scooped neck, no sleeves. */
  tank: boolean
}

const DEFAULT_TEE: TeeOptions = {
  seamMm: 10,
  hemMm: 25,
  sleeve: 'short',
  hemFlareMm: 0,
  name: 'T-shirt',
  tank: false,
}

function shoulderTip(neckX: number, length: number, drop: number) {
  const run = Math.sqrt(Math.max(1, length * length - drop * drop))
  return { x: neckX + run, y: drop }
}

/**
 * The T-shirt family. Knit: 4 cm ease at the bust (it skims, the fabric gives), no darts. The
 * neckline is finished with a rib band cut a little shorter than the neckline, so it lies flat.
 */
export function draftTee(m: BodyMeasurements, opts: Partial<TeeOptions> = {}): PatternPiece[] {
  const o: TeeOptions = { ...DEFAULT_TEE, ...opts }
  const Q = (m.bust + (o.tank ? 30 : 40)) / 4
  const hipQ = (m.hip + 40) / 4
  const nw = m.neck / 5 + (o.tank ? 35 : 10)
  const backNeck = o.tank ? 45 : 20
  const frontNeck = m.neck / 5 + (o.tank ? 85 : 22)
  const tip = shoulderTip(nw, o.tank ? Math.max(45, m.shoulder * 0.45) : m.shoulder + 5, 40)
  const scye = m.bust / 10 + (o.tank ? 170 : 145)
  const waistY = 20 + m.napeToWaist
  const below = o.belowWaistMm ?? m.waistToHip + 40
  const hemY = waistY + below
  const withHip = below > m.waistToHip + 80
  const sideX = Math.max(Q, hipQ)

  const half = (kind: 'front' | 'back'): PatternPiece => {
    const isFront = kind === 'front'
    const d = isFront ? frontNeck : backNeck
    // Front armhole scoops in further than the back (room to reach forward).
    const scoop = isFront ? 0.85 : 0.7
    const pts: DraftPoint[] = [
      { x: 0, y: d, out: { x: nw * 0.55, y: d } },
      {
        x: nw,
        y: 0,
        in: isFront ? { x: nw, y: d * 0.45 } : { x: nw * 0.85, y: 8 },
      },
      {
        x: tip.x,
        y: tip.y,
        out: { x: tip.x - 6, y: tip.y + (scye - tip.y) * 0.45 },
      },
      { x: Q, y: scye, in: { x: Q - (Q - tip.x) * scoop, y: scye } },
      ...(withHip ? [{ x: sideX, y: waistY + m.waistToHip }] : []),
      { x: (withHip ? sideX : Math.max(Q, hipQ)) + o.hemFlareMm, y: hemY },
      { x: 0, y: hemY },
    ]
    const points = toPathPoints(pts)
    const hemI = withHip ? 5 : 4
    const finishedEdge = o.sleeve === 'none' ? 10 : o.seamMm
    const piece = buildPiece({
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
      seamPerSegment: {
        0: o.tank ? 10 : o.seamMm,
        2: finishedEdge,
        [hemI]: o.hemMm,
        [hemI + 1]: 0,
      },
      grain: {
        from: { x: Q * 0.45, y: scye * 0.6 },
        to: { x: Q * 0.45, y: hemY - 60 },
      },
      notches: [isFront ? notchAt(points, 2, pathLength(points, 2, 3) * 0.6) : doubleNotchAt(points, 2, pathLength(points, 2, 3) * 0.6)].flat(),
      annotations: [label(8, hemY - 40, isFront ? 'CF fold' : 'CB fold'), label(8, waistY - 4, 'Waist')],
      internal: [
        [
          { x: 0, y: waistY },
          { x: Q * 0.3, y: waistY },
        ],
      ],
      cutCount: 1,
      cutOnFold: true,
    })
    piece.namedEdges = [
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
        fromPointId: points[1].id,
        toPointId: points[2].id,
      },
    ]
    return piece
  }
  const front = half('front')
  const back = half('back')
  const pieces = [back, front]

  if (o.sleeve !== 'none') {
    const armhole = segmentLength(front.points, 2) + segmentLength(back.points, 2)
    const short = o.sleeve === 'short'
    const sm: BodyMeasurements = short
      ? {
          ...m,
          armLength: Math.max(200, m.armLength * 0.38),
          wrist: m.upperArm,
        }
      : m
    const s = draftSleeve(sm, armhole, {
      seamMm: o.seamMm,
      hemMm: 20,
      capEaseMm: 3, // knit: the cap is (just over) the armhole length, nothing to ease
      bicepEaseMm: 40,
      wristEaseMm: short ? 20 : 50,
    })
    pieces.push(s.piece)
  }

  if (!o.tank) pieces.push(neckband((segmentLength(front.points, 0) + segmentLength(back.points, 0)) * 2, o.seamMm))
  return pieces
}

/** A folded rib band for a knit neckline: 85 % of the neckline, so it pulls in and lies flat. */
function neckband(necklineMm: number, seamMm: number): PatternPiece {
  const len = Math.round(necklineMm * 0.85)
  const h = 50 // 25 mm finished, folded
  const points = toPathPoints([
    { x: 0, y: 0 },
    { x: len, y: 0 },
    { x: len, y: h },
    { x: 0, y: h },
  ])
  return buildPiece({
    name: 'Neckband',
    edgeNames: ['Neck edge', 'Band seam', 'Neck edge', 'Band seam'],
    points,
    seamMm: Math.min(seamMm, 10),
    // Most stretch goes along the band: the grain runs across it.
    grain: { from: { x: len * 0.5, y: 8 }, to: { x: len * 0.5, y: h - 8 } },
    notches: [notchAt(points, 0, len / 4), notchAt(points, 0, len / 2), notchAt(points, 0, (len * 3) / 4)],
    annotations: [label(10, h / 2 - 4, 'Fold · stretch to fit')],
    internal: [
      [
        { x: 0, y: h / 2 },
        { x: len, y: h / 2 },
      ],
    ],
    cutCount: 1,
  })
}

export interface KimonoOptions {
  seamMm: number
  hemMm: number
}

/**
 * A boxy top in woven fabric with the sleeves cut in one with the body: no sleeve to set in,
 * the quickest top to sew. Lots of ease (it hangs from the shoulders), a deep underarm so the
 * arms move, and a wide enough neckline to go over the head without an opening.
 */
export function draftKimonoTop(m: BodyMeasurements, opts: Partial<KimonoOptions> = {}): PatternPiece[] {
  const o = { seamMm: 15, hemMm: 25, ...opts }
  const Q = (m.bust + 200) / 4
  const hipQ = (m.hip + 120) / 4
  const nw = m.neck / 5 + 20
  const backNeck = 25
  const frontNeck = m.neck / 5 + 35
  const slope = { x: 0.97, y: 0.243 } // about 14° down from level
  const open = (m.upperArm + 140) / 2
  const sideX = Math.max(Q, hipQ)
  // Shoulder plus a short sleeve; on a broad body, long enough that the sleeve clears the side.
  const reach = Math.max(m.shoulder + 180, (sideX + 80 - nw + slope.y * open) / slope.x)
  const end = { x: nw + slope.x * reach, y: slope.y * reach }
  const endLow = { x: end.x - slope.y * open, y: end.y + slope.x * open }
  // The underarm sits well below the sleeve opening, so the curve sweeps down smoothly.
  const under = { x: sideX, y: Math.max(m.bust / 10 + 230, endLow.y + 90) }
  const waistY = backNeck + m.napeToWaist
  const hemY = waistY + m.waistToHip + 20

  const half = (kind: 'front' | 'back'): PatternPiece => {
    const isFront = kind === 'front'
    const d = isFront ? frontNeck : backNeck
    const points = toPathPoints([
      { x: 0, y: d, out: { x: nw * 0.55, y: d } },
      {
        x: nw,
        y: 0,
        in: isFront ? { x: nw, y: d * 0.45 } : { x: nw * 0.85, y: 8 },
      },
      end,
      // Underarm: in from the sleeve opening, curving down into the side seam.
      {
        ...endLow,
        out: { x: endLow.x - (endLow.x - under.x) * 0.6, y: endLow.y + 4 },
      },
      { x: under.x, y: under.y, in: { x: under.x, y: under.y - (under.y - endLow.y) * 0.6 } },
      { x: sideX, y: hemY },
      { x: 0, y: hemY },
    ])
    // Segments: 0 neckline, 1 shoulder + sleeve top, 2 sleeve hem, 3 underarm, 4 side seam, 5 hem, 6 centre.
    const piece = buildPiece({
      name: isFront ? 'Top front' : 'Top back',
      edgeNames: ['Neckline', 'Shoulder seam', 'Sleeve hem', 'Side seam', 'Side seam', 'Hem', isFront ? 'Centre front' : 'Centre back'],
      points,
      seamMm: o.seamMm,
      seamPerSegment: { 0: 10, 2: 20, 5: o.hemMm, 6: 0 },
      grain: {
        from: { x: sideX * 0.4, y: under.y - 40 },
        to: { x: sideX * 0.4, y: hemY - 60 },
      },
      notches: [notchAt(points, 1, m.shoulder)],
      annotations: [label(8, hemY - 40, isFront ? 'CF fold' : 'CB fold'), label(nw + m.shoulder - 20, m.shoulder * 0.24 + 18, 'Shoulder')],
      cutCount: 1,
      cutOnFold: true,
    })
    piece.namedEdges = [
      {
        kind: 'seam',
        seam: 'Shoulder seam',
        side: isFront ? 'a' : 'b',
        fromPointId: points[1].id,
        toPointId: points[2].id,
      },
      {
        kind: 'seam',
        seam: 'Side seam',
        side: isFront ? 'a' : 'b',
        fromPointId: points[3].id,
        toPointId: points[5].id,
      },
    ]
    return piece
  }
  return [half('back'), half('front')]
}
