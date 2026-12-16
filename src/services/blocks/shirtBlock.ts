/**
 * A button-up shirt: the shell top with a button stand down the centre front (the same opening
 * "Opening…" makes), the back cut on the fold, long sleeves finished with buttoned cuffs, and a
 * one-piece collar cut to the neckline.
 */
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurements } from './bodyMeasurements'
import { applyOpening } from '../opening'
import { draftShellTop } from './moreBlocks'
import { draftSleeve } from './sleeveBlock'
import { buildPiece, label, notchAt, segmentLength, toPathPoints } from './draftKit'

export interface ShirtOptions {
  seamMm: number
  hemMm: number
}

const CUFF_MM = 60 // finished cuff depth
const CUFF_OVERLAP_MM = 25
const COLLAR_MM = 40 // finished collar depth (folded)

export function draftShirt(m: BodyMeasurements, opts: Partial<ShirtOptions> = {}): PatternPiece[] {
  const o = { seamMm: 15, hemMm: 15, ...opts }
  const t = draftShellTop(m, { seamMm: o.seamMm, hemMm: o.hemMm, belowWaistMm: m.waistToHip + 70, name: 'Shirt' })
  const necklineHalf = segmentLength(t.front.points, 0) + segmentLength(t.back.points, 0)
  const backNeck = segmentLength(t.back.points, 0)

  // Back: on the fold (a shirt has no centre back seam).
  const back = t.back
  const bn = back.points.length
  const centre = bn - 1
  const cbStart = back.points[centre].id
  const shirtBack: PatternPiece = {
    ...back,
    cutOnFold: true,
    cutCount: 1,
    seamAllowance: { ...back.seamAllowance!, perSegment: { ...back.seamAllowance!.perSegment, [centre]: 0 } },
    notches: back.notches.filter((n) => n.pointId !== cbStart),
    pieceAnnotations: (back.pieceAnnotations ?? []).map((a) => (a.text === 'CB seam' ? { ...a, text: 'CB fold' } : a)),
  }

  // Front: a button stand on the centre front, 12 mm buttons about every 9–10 cm.
  const cf = segmentLength(t.front.points, t.front.points.length - 1)
  const count = Math.max(5, Math.round((cf - 115) / 95) + 1)
  const opened = applyOpening(
    t.front,
    { baseSize: 'base', sizes: ['base'], deltas: {} },
    { kind: 'buttons', buttonMm: 12, count, firstMm: 15, lastFromBottomMm: 100, zipMm: 0 }
  ).piece

  // Sleeve: shortened for the cuff, gathered (or pleated) into it.
  const sleeve = draftSleeve({ ...m, armLength: m.armLength - CUFF_MM + 10 }, t.armholeMm, {
    seamMm: o.seamMm,
    hemMm: o.seamMm,
    capEaseMm: 15,
    bicepEaseMm: 70,
    wristEaseMm: 50 + 30,
  }).piece
  sleeve.edgeLabels = Object.fromEntries(Object.entries(sleeve.edgeLabels ?? {}).map(([id, n]) => [id, n === 'Hem' ? 'Cuff seam' : n]))
  sleeve.pieceAnnotations = [...(sleeve.pieceAnnotations ?? []), label(10, sleeve.points[5].y - 40, 'Slit 8 cm at the back · pleat into the cuff')]

  return [shirtBack, opened, sleeve, cuff(m, o.seamMm), collar(necklineHalf * 2, backNeck, o.seamMm)]
}

function band(
  name: string,
  len: number,
  h: number,
  seamMm: number,
  notchAtMm: number[],
  note: string,
  cutCount: number,
  interfacing: number
): PatternPiece {
  const points = toPathPoints([
    { x: 0, y: 0 },
    { x: len, y: 0 },
    { x: len, y: h },
    { x: 0, y: h },
  ])
  const piece = buildPiece({
    name,
    edgeNames: ['Outer edge', `${name} end`, 'Sewn edge', `${name} end`],
    points,
    seamMm: Math.min(seamMm, 10),
    grain: { from: { x: len * 0.3, y: h * 0.25 }, to: { x: len * 0.7, y: h * 0.25 } },
    notches: notchAtMm.map((d) => notchAt(points, 2, d)),
    annotations: [label(10, h / 2 - 4, note)],
    internal: [
      [
        { x: 0, y: h / 2 },
        { x: len, y: h / 2 },
      ],
    ],
    cutCount,
  })
  return { ...piece, interfacingCount: interfacing }
}

function cuff(m: BodyMeasurements, seamMm: number): PatternPiece {
  const len = m.wrist + 50 + CUFF_OVERLAP_MM
  return band('Cuff', len, CUFF_MM * 2, seamMm, [CUFF_OVERLAP_MM], 'Fold · buttonhole in the overlap end', 2, 2)
}

/** A one-piece collar, folded along its length; it ends at the centre front line. */
function collar(necklineMm: number, backNeckMm: number, seamMm: number): PatternPiece {
  const len = necklineMm
  return band('Collar', len, COLLAR_MM * 2, seamMm, [len / 2 - backNeckMm, len / 2, len / 2 + backNeckMm], 'Fold · notches: shoulders and CB', 1, 1)
}
