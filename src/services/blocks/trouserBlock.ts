/**
 * Trousers drafted from waist, hip, body rise and waist-to-ankle: a straight-leg trouser with
 * darts, a waistband and a zip in the left side seam; the same legs with an elastic casing
 * (pull-on); and shorts.
 *
 * Each leg is traced clockwise with the crotch point on the left: centre waist, side waist,
 * hip, (knee), hem, inside leg, crotch point, then up the crotch curve and centre seam. The
 * back has a longer crotch extension and a higher, slanted centre back so it covers the seat.
 * The back is then tuned so its side seam and inside leg are exactly as long as the front's.
 */
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurements } from './bodyMeasurements'
import { draftWaistband } from './skirtBlock'
import { buildPiece, dartAt, doubleNotchAt, label, notchAt, pathLength, segmentLength, toPathPoints, type DraftPoint } from './draftKit'

export interface TrouserOptions {
  seamMm: number
  hemMm: number
  /** Fitted (darts, waistband, side zip) or pull-on (elastic casing, no darts or zip). */
  style: 'fitted' | 'pull-on'
  /** Shorts: inside leg length below the crotch, mm. Omit for full-length trousers. */
  shortsInseamMm?: number
  /** Leggings: stretch knit, smaller than the body (negative ease), close to the leg. */
  leggings?: boolean
}

const DEFAULT_TROUSERS: TrouserOptions = {
  seamMm: 15,
  hemMm: 40,
  style: 'fitted',
}

/** Casing at the top of pull-on trousers: folded down twice over 30 mm elastic. */
const CASING_MM = 70

interface LegShape {
  points: DraftPoint[]
  /** Indices of the points: side waist, hem side, hem inside, crotch, and whether there is a knee. */
  sideWaist: number
  hemSide: number
  hemInside: number
  crotch: number
  knee: boolean
  /** Waist dart width, mm (0: none). */
  dart: number
}

interface Frame {
  H: number
  rise: number
  hipY: number
  kneeY: number
  hemY: number
  knee: boolean
  pullOn: boolean
  knit: boolean
}

function legShape(f: Frame, m: BodyMeasurements, kind: 'front' | 'back', tune: { sideRise: number; crotchDrop: number }): LegShape {
  const isFront = kind === 'front'
  const width = isFront ? f.H / 4 - 10 : f.H / 4 + 10
  // A knit stretches round the crotch: shorter extensions.
  const ext = isFront ? f.H * (f.knit ? 0.05 : 0.06) : f.H * (f.knit ? 0.09 : 0.12)
  const side = ext + width // side seam x at the hip
  const crease = side / 2
  const kneeHalf = f.knit ? f.H * 0.075 + (isFront ? 0 : 10) : f.H * 0.105 + (isFront ? 0 : 20) + (f.pullOn ? 10 : 0)
  const hemHalf = f.knit ? f.H * 0.05 + (isFront ? 0 : 8) : f.H * 0.095 + (isFront ? 0 : 20) + (f.pullOn ? 10 : 0)
  const crotchY = f.rise + tune.crotchDrop
  const top = f.pullOn ? -CASING_MM : 0

  // Centre: the front is straight up from the crotch curve; the back slants and rises at CB.
  const cbRise = isFront ? 0 : 20
  const slant = isFront ? (f.pullOn ? 0 : 10) : f.pullOn ? 20 : 40
  const centreTop = { x: ext + slant, y: top - cbRise }
  const centreLowY = f.hipY
  const centreLowX = ext + (slant * (f.rise - centreLowY)) / (f.rise - (top - cbRise))

  // Waist width: fitted trousers take the waist (plus a dart); pull-on stays hip-wide.
  const waistQ = (m.waist + 20) / 4 + (isFront ? -5 : 5)
  const supp = Math.max(0, side - centreTop.x - waistQ)
  const dart = f.pullOn ? 0 : Math.min(isFront ? 20 : 30, supp * (isFront ? 0.35 : 0.6))
  const sideWaistX = f.pullOn ? side : centreTop.x + waistQ + dart
  const sideTopY = top - tune.sideRise

  const kneeSide = crease + kneeHalf
  let hemSideX = crease + hemHalf
  let hemInsideX = crease - hemHalf
  if (!f.knee) {
    // Shorts: the leg at the hem, between the crotch line and the knee; a little flared.
    const t = (f.hemY - crotchY) / Math.max(1, f.kneeY - crotchY)
    hemSideX = side + (kneeSide - side) * t + 15
    hemInsideX = 0 + (crease - kneeHalf) * t - 15
  }

  const pts: DraftPoint[] = [
    { x: centreTop.x, y: centreTop.y },
    {
      x: sideWaistX,
      y: sideTopY,
      out: f.pullOn
        ? undefined
        : {
            x: sideWaistX + (side - sideWaistX) * 0.6,
            y: sideTopY + (f.hipY - sideTopY) * 0.4,
          },
    },
    {
      x: side,
      y: f.hipY,
      in: f.pullOn ? undefined : { x: side, y: f.hipY - (f.hipY - sideTopY) * 0.4 },
      out: { x: side, y: f.hipY + (f.rise - f.hipY) * 0.9 },
    },
  ]
  if (f.knee)
    pts.push({
      x: kneeSide,
      y: f.kneeY,
      in: {
        x: kneeSide + (side - kneeSide) * 0.15,
        y: f.kneeY - (f.kneeY - f.rise) * 0.35,
      },
    })
  pts.push({ x: hemSideX, y: f.hemY }, { x: hemInsideX, y: f.hemY })
  if (f.knee)
    pts.push({
      x: crease - kneeHalf,
      y: f.kneeY,
      out: { x: crease - kneeHalf - 2, y: f.kneeY - (f.kneeY - crotchY) * 0.4 },
    })
  pts.push(
    {
      x: 0,
      y: crotchY,
      in: {
        x: (f.knee ? crease - kneeHalf : hemInsideX) * 0.4,
        y: crotchY + 25,
      },
      out: { x: ext * 0.5, y: crotchY },
    },
    {
      x: centreLowX,
      y: centreLowY,
      in: {
        x: centreLowX - (slant * (crotchY - centreLowY) * 0.55) / (f.rise - (top - cbRise)),
        y: centreLowY + (crotchY - centreLowY) * 0.55,
      },
    }
  )
  const knee = f.knee ? 1 : 0
  return {
    points: pts,
    sideWaist: 1,
    hemSide: 3 + knee,
    hemInside: 4 + knee,
    crotch: 5 + 2 * knee,
    knee: f.knee,
    dart,
  }
}

export function draftTrousers(m: BodyMeasurements, opts: Partial<TrouserOptions> = {}): PatternPiece[] {
  const o: TrouserOptions = { ...DEFAULT_TROUSERS, ...opts }
  const pullOn = o.style === 'pull-on'
  // Woven trousers need room to sit; leggings sit close (the knit stretches).
  const rise = m.crotchDepth + (o.leggings ? 0 : 15)
  const fullKnee = (rise + m.outseam) / 2 - 50
  const shorts = o.shortsInseamMm != null
  const f: Frame = {
    H: o.leggings ? m.hip - 40 : m.hip + (pullOn ? 80 : 50),
    rise,
    hipY: Math.min(m.waistToHip, rise - 40),
    kneeY: fullKnee,
    hemY: shorts ? rise + o.shortsInseamMm! : m.outseam,
    knee: !shorts,
    pullOn,
    knit: !!o.leggings,
  }

  const frontShape = legShape(f, m, 'front', { sideRise: 0, crotchDrop: 0 })
  const front = toPathPoints(frontShape.points)
  const frontSide = pathLength(front, frontShape.sideWaist, frontShape.hemSide)
  const frontInseam = pathLength(front, frontShape.hemInside, frontShape.crotch)

  // Tune the back: lower its crotch point until the inside legs match, then raise or lower the
  // side waist until the side seams match. Both lengths change monotonically.
  const backWith = (tune: { sideRise: number; crotchDrop: number }) => {
    const s = legShape(f, m, 'back', tune)
    const pts = toPathPoints(s.points)
    return {
      s,
      pts,
      side: pathLength(pts, s.sideWaist, s.hemSide),
      inseam: pathLength(pts, s.hemInside, s.crotch),
    }
  }
  const solve = (fn: (v: number) => number, lo: number, hi: number) => {
    // fn(v) decreasing in v; find fn(v) = 0, clamped to [lo, hi].
    if (fn(lo) <= 0) return lo
    if (fn(hi) >= 0) return hi
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2
      if (fn(mid) > 0) lo = mid
      else hi = mid
    }
    return (lo + hi) / 2
  }
  const crotchDrop = solve((d) => backWith({ sideRise: 0, crotchDrop: d }).inseam - frontInseam, 0, 40)
  const sideRise = solve((r) => frontSide - backWith({ sideRise: r, crotchDrop }).side, -30, 30)
  const backTuned = backWith({ sideRise, crotchDrop })

  const leg = (kind: 'front' | 'back', shape: LegShape, points: ReturnType<typeof toPathPoints>): PatternPiece => {
    const isFront = kind === 'front'
    const n = points.length
    const crotchI = shape.crotch
    const edgeNames = points.map((_, i) => {
      if (i === 0) return f.pullOn ? 'Casing' : 'Waist'
      if (i >= shape.sideWaist && i < shape.hemSide) return 'Side seam'
      if (i === shape.hemSide) return 'Hem'
      if (i >= shape.hemInside && i < crotchI) return 'Inside leg seam'
      if (i === crotchI) return 'Crotch seam'
      return isFront ? 'Centre front seam' : 'Centre back seam'
    })
    const waistLen = segmentLength(points, 0)
    const crease = points[shape.hemSide].x / 2 + points[shape.hemInside].x / 2
    const dart = shape.dart
    const notches = [
      // Knee notches on the side seam and the inside leg.
      ...(shape.knee ? [notchAt(points, 3, 0), notchAt(points, shape.hemInside + 1, 0)] : []),
      ...(isFront
        ? [notchAt(points, crotchI, segmentLength(points, crotchI) * 0.5)]
        : doubleNotchAt(points, crotchI, segmentLength(points, crotchI) * 0.5)),
      ...(f.pullOn ? [] : [notchAt(points, 1, 200)]),
    ]
    const piece = buildPiece({
      name: `${o.leggings ? 'Leggings' : shorts ? 'Shorts' : 'Trouser'} ${isFront ? 'front' : 'back'}`,
      edgeNames,
      points,
      seamMm: o.seamMm,
      seamPerSegment: { [shape.hemSide]: o.hemMm },
      grain: {
        from: { x: crease, y: f.hipY + 30 },
        to: { x: crease, y: f.hemY - 80 },
      },
      notches,
      darts: dart >= 6 ? [dartAt(points, 0, waistLen * 0.5, dart, isFront ? 90 : 120)] : [],
      annotations: [
        label(crease - 30, f.hipY + 60, isFront ? 'Front' : 'Back'),
        ...(f.pullOn
          ? [label(points[0].x + 4, -CASING_MM / 2 - 4, 'Fold · casing for 3 cm elastic')]
          : [label(points[2].x - 90, 220, 'Zip: left side')]),
        label(8, f.hipY - 4, 'Hip line'),
      ],
      internal: [
        [
          { x: points[n - 1].x, y: f.hipY },
          { x: points[2].x, y: f.hipY },
        ],
        // The crease line, from the hip to the hem.
        [
          { x: crease, y: f.rise },
          { x: crease, y: f.hemY },
        ],
        ...(f.pullOn
          ? [
              [
                { x: points[0].x, y: -CASING_MM / 2 },
                { x: points[1].x, y: -CASING_MM / 2 },
              ],
            ]
          : []),
      ],
      cutCount: 2,
    })
    piece.namedEdges = [
      {
        kind: 'seam',
        seam: 'Side seam',
        side: isFront ? 'a' : 'b',
        fromPointId: points[shape.sideWaist].id,
        toPointId: points[shape.hemSide].id,
      },
      {
        kind: 'seam',
        seam: 'Inside leg seam',
        side: isFront ? 'a' : 'b',
        fromPointId: points[shape.hemInside].id,
        toPointId: points[crotchI].id,
      },
    ]
    return piece
  }

  const frontPiece = leg('front', frontShape, front)
  const backPiece = leg('back', backTuned.s, backTuned.pts)
  const pieces = [frontPiece, backPiece]
  if (!pullOn) {
    const sewn = (p: PatternPiece) => segmentLength(p.points, 0) - (p.darts ?? []).reduce((s, d) => s + d.widthMm, 0)
    pieces.push(draftWaistband((sewn(frontPiece) + sewn(backPiece)) * 2, o))
  }
  return pieces
}
