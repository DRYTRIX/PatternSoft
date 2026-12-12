/**
 * Straight / A-line skirt drafted from personal measurements: front (cut on fold), back
 * (cut 2, centre-back seam for a zip) and a waistband. Based on the classic quarter-body
 * block method — hip and waist quarters plus ease, waist suppression split between the side
 * seam and one waist dart per panel.
 */
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurements } from './bodyMeasurements'
import { arrangeInRow, boundsOf, buildPiece, translatePiece, dartAt, label, notchAt, segmentLength, toPathPoints, type DraftPoint } from './draftKit'

export interface SkirtOptions {
  /** Extra width at hem per side seam, mm (0 = straight skirt). */
  flareMm: number
  /** Total hip ease, mm (default 40). */
  hipEaseMm: number
  /** Total waist ease, mm (default 10). A dress sets it so the skirt waist matches the bodice. */
  waistEaseMm?: number
  seamMm: number
  hemMm: number
  includeWaistband: boolean
}

export const DEFAULT_SKIRT_OPTIONS: SkirtOptions = {
  flareMm: 0,
  hipEaseMm: 40,
  seamMm: 15,
  hemMm: 40,
  includeWaistband: true,
}

const WAIST_EASE_TOTAL = 10
const SIDE_WAIST_RISE = 10
const MAX_DART = 35

interface PanelResult {
  piece: PatternPiece
  waistSeamLength: number
}

function draftPanel(
  m: BodyMeasurements,
  o: SkirtOptions,
  kind: 'front' | 'back'
): PanelResult {
  const hipQ = (m.hip + o.hipEaseMm) / 4 + (kind === 'front' ? 5 : -5)
  const waistQ = (m.waist + (o.waistEaseMm ?? WAIST_EASE_TOTAL)) / 4 + (kind === 'front' ? 5 : -5)
  const suppression = Math.max(0, hipQ - waistQ)
  const dartShare = kind === 'front' ? 0.45 : 0.6
  const dartW = Math.min(MAX_DART, suppression * dartShare)
  const sideTake = suppression - dartW
  const L = m.skirtLength
  const hd = m.waistToHip
  const cbDrop = kind === 'back' ? 10 : 0
  const flare = Math.max(0, o.flareMm)
  // A flared hem curves slightly upward at the side so the hem stays level when worn.
  const hemRise = flare > 0 ? Math.min(25, flare * 0.15) : 0

  const centreWaist: DraftPoint = { x: 0, y: cbDrop }
  const sideWaist: DraftPoint = {
    x: hipQ - sideTake,
    y: -SIDE_WAIST_RISE,
    // Hip curve leaves the waist angled outward, arrives at the hip vertical.
    out: { x: hipQ - sideTake * 0.35, y: -SIDE_WAIST_RISE + hd * 0.35 },
  }
  const hemSide: DraftPoint = flare > 0
    ? { x: hipQ + flare, y: L - hemRise, out: { x: hipQ + flare * 0.6, y: L + 2 } }
    : { x: hipQ, y: L }
  // The hip curve arrives tangent to the side seam below it, so a flared side seam continues
  // smoothly out of the hip curve instead of meeting it at a corner.
  const sideDx = hemSide.x - hipQ
  const sideDy = hemSide.y - hd
  const sideLen = Math.hypot(sideDx, sideDy) || 1
  const handle = hd * 0.45
  const hipPoint: DraftPoint = {
    x: hipQ,
    y: hd,
    in: { x: hipQ - (sideDx / sideLen) * handle, y: hd - (sideDy / sideLen) * handle },
  }
  const hemCentre: DraftPoint = flare > 0 ? { x: 0, y: L, in: { x: hipQ * 0.4, y: L } } : { x: 0, y: L }

  const points = toPathPoints([centreWaist, sideWaist, hipPoint, hemSide, hemCentre])
  // Segments: 0 waist, 1 hip curve, 2 side seam, 3 hem, 4 centre front/back
  const waistLen = segmentLength(points, 0)
  const dartPos = kind === 'front' ? waistLen * 0.5 : waistLen * 0.45
  const dartLen = kind === 'front' ? Math.min(100, hd * 0.5) : Math.min(140, hd * 0.7)

  const isFront = kind === 'front'
  const piece = buildPiece({
    name: isFront ? 'Skirt front' : 'Skirt back',
    edgeNames: ['Waist', 'Side seam', 'Side seam', 'Hem', isFront ? 'Centre front' : 'Centre back'],
    points,
    seamMm: o.seamMm,
    seamPerSegment: isFront ? { 3: o.hemMm, 4: 0 } : { 3: o.hemMm },
    grain: { from: { x: hipQ * 0.5, y: hd + 40 }, to: { x: hipQ * 0.5, y: L - 60 } },
    notches: [
      notchAt(points, 2, 0),
      ...(isFront ? [] : [notchAt(points, 4, segmentLength(points, 4) - hd - 10)]),
    ],
    darts: dartW >= 4 ? [dartAt(points, 0, dartPos, dartW, dartLen)] : [],
    annotations: [
      label(8, hd - 4, 'Hip line'),
      isFront ? label(8, L * 0.8, 'CF fold') : label(8, L * 0.8, 'CB seam'),
    ],
    internal: [[{ x: 0, y: hd }, { x: hipQ, y: hd }]],
    cutCount: isFront ? 1 : 2,
    cutOnFold: isFront,
  })
  // Side seam (side waist → hip → hem): front is side a, back side b. The waist is side b of the
  // "Waist seam", matched against a bodice's waist when the skirt is part of a dress.
  piece.namedEdges = [
    { kind: 'seam', seam: 'Skirt side seam', side: isFront ? 'a' : 'b', fromPointId: points[1].id, toPointId: points[3].id },
    { kind: 'seam', seam: 'Waist seam', side: 'b', fromPointId: points[0].id, toPointId: points[1].id },
  ]
  return { piece, waistSeamLength: waistLen - dartW }
}

export function draftWaistband(totalWaistSeam: number, o: Pick<SkirtOptions, 'seamMm'>): PatternPiece {
  const overlap = 30
  const len = totalWaistSeam + overlap
  const h = 70 // 35 mm finished band, folded
  const points = toPathPoints([
    { x: 0, y: 0 },
    { x: len, y: 0 },
    { x: len, y: h },
    { x: 0, y: h },
  ])
  const quarter = totalWaistSeam / 4
  const band = buildPiece({
    name: 'Waistband',
    edgeNames: ['Top edge', 'End', 'Waist edge', 'End'],
    points,
    seamMm: o.seamMm,
    grain: { from: { x: len * 0.3, y: h * 0.25 }, to: { x: len * 0.7, y: h * 0.25 } },
    notches: [
      notchAt(points, 2, overlap),
      notchAt(points, 2, overlap + quarter),
      notchAt(points, 2, overlap + quarter * 2),
      notchAt(points, 2, overlap + quarter * 3),
    ],
    annotations: [label(10, h / 2 - 4, 'Fold')],
    internal: [[{ x: 0, y: h / 2 }, { x: len, y: h / 2 }]],
    cutCount: 1,
  })
  // A waistband is interfaced, or it rolls and stretches.
  return { ...band, interfacingCount: 1 }
}

export function draftSkirt(m: BodyMeasurements, opts: Partial<SkirtOptions> = {}): PatternPiece[] {
  const o = { ...DEFAULT_SKIRT_OPTIONS, ...opts }
  const front = draftPanel(m, o, 'front')
  const back = draftPanel(m, o, 'back')
  const pieces = [front.piece, back.piece]
  if (o.includeWaistband) {
    // Front is cut on the fold (×2 width), back is cut twice.
    const waistSeam = front.waistSeamLength * 2 + back.waistSeamLength * 2
    pieces.push(draftWaistband(waistSeam, o))
  }
  const row = arrangeInRow(pieces.slice(0, 2))
  if (pieces.length < 3) return row
  // Waistband goes underneath the panels — it's long and would make the sheet very wide.
  const maxY = Math.max(...row.map((p) => boundsOf(p).maxY))
  const bandBounds = boundsOf(pieces[2])
  return [...row, translatePiece(pieces[2], -bandBounds.minX, maxY + 80 - bandBounds.minY)]
}
