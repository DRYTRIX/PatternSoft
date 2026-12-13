/**
 * One-piece fitted sleeve whose cap is drafted to fit a given armhole: the cap height is
 * solved numerically so the cap seam is the armhole length plus a chosen amount of ease —
 * the step home sewists most often get wrong by hand.
 */
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurements } from './bodyMeasurements'
import { buildPiece, doubleNotchAt, label, notchAt, pathLength, toPathPoints, type DraftPoint } from './draftKit'
import type { PathPoint } from '../../types/visual'

export interface SleeveOptions {
  /** Ease added around the upper arm, mm. */
  bicepEaseMm: number
  /** Ease added around the wrist, mm. */
  wristEaseMm: number
  /** Extra cap length over the armhole, mm (eased in when setting the sleeve). */
  capEaseMm: number
  seamMm: number
  hemMm: number
}

export const DEFAULT_SLEEVE_OPTIONS: SleeveOptions = {
  bicepEaseMm: 50,
  wristEaseMm: 70,
  capEaseMm: 25,
  seamMm: 15,
  hemMm: 30,
}

function capPoints(bicep: number, capH: number, length: number, wristW: number): PathPoint[] {
  const mid = bicep / 2
  const inset = (bicep - wristW) / 2
  // Back half on the left, front on the right. Each half is an S-curve: concave near the
  // underarm, convex over the shoulder. The front is scooped a little deeper.
  const pts: DraftPoint[] = [
    { x: 0, y: capH, out: { x: bicep * 0.12, y: capH * 0.98 } },
    { x: bicep * 0.24, y: capH * 0.55, in: { x: bicep * 0.17, y: capH * 0.75 }, out: { x: bicep * 0.31, y: capH * 0.33 } },
    { x: mid, y: 0, in: { x: mid - bicep * 0.16, y: 0 }, out: { x: mid + bicep * 0.16, y: 0 } },
    { x: bicep * 0.77, y: capH * 0.6, in: { x: bicep * 0.7, y: capH * 0.36 }, out: { x: bicep * 0.83, y: capH * 0.82 } },
    { x: bicep, y: capH, in: { x: bicep * 0.9, y: capH * 1.0 } },
    { x: bicep - inset, y: length },
    { x: inset, y: length },
  ]
  return toPathPoints(pts)
}

export interface SleeveDraft {
  piece: PatternPiece
  capLengthMm: number
  capEaseMm: number
}

export function draftSleeve(
  m: BodyMeasurements,
  armholeMm: number,
  opts: Partial<SleeveOptions> = {}
): SleeveDraft {
  const o = { ...DEFAULT_SLEEVE_OPTIONS, ...opts }
  const bicep = m.upperArm + o.bicepEaseMm
  const wristW = Math.min(bicep, m.wrist + o.wristEaseMm)
  const length = m.armLength
  const target = armholeMm + o.capEaseMm

  // Cap length grows monotonically with cap height → bisection.
  let lo = 40
  // A short sleeve still needs room for its cap: up to all but 6 cm of the length.
  let hi = Math.max(lo + 1, length * 0.45, Math.min(length - 60, 200))
  let pts = capPoints(bicep, (lo + hi) / 2, length, wristW)
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    pts = capPoints(bicep, mid, length, wristW)
    const cap = pathLength(pts, 0, 4)
    if (cap < target) lo = mid
    else hi = mid
  }
  const capH = (lo + hi) / 2
  pts = capPoints(bicep, capH, length, wristW)
  const capLen = pathLength(pts, 0, 4)
  const backCap = pathLength(pts, 0, 2)
  const frontCap = pathLength(pts, 2, 4)

  const piece = buildPiece({
    name: 'Sleeve',
    edgeNames: ['Sleeve cap', 'Sleeve cap', 'Sleeve cap', 'Sleeve cap', 'Underarm seam', 'Hem', 'Underarm seam'],
    points: pts,
    seamMm: o.seamMm,
    seamPerSegment: { 5: o.hemMm },
    grain:
      length - capH > 180
        ? { from: { x: bicep / 2, y: capH + 40 }, to: { x: bicep / 2, y: length - 80 } }
        : { from: { x: bicep / 2, y: capH * 0.45 }, to: { x: bicep / 2, y: length - 20 } },
    notches: [
      // Shoulder notch at the top of the cap.
      notchAt(pts, 2, 0),
      // Back double notch / front single notch, matching the bodice armhole notches.
      ...doubleNotchAt(pts, 0, backCap * 0.45),
      notchAt(pts, 2, frontCap * 0.55),
    ],
    annotations: [
      label(bicep * 0.1, capH - 4, 'Bicep line'),
      label(bicep * 0.1, capH + 18, 'Back'),
      label(bicep * 0.8, capH + 18, 'Front'),
    ],
    internal: [[{ x: 0, y: capH }, { x: bicep, y: capH }]],
    cutCount: 2,
  })

  // The cap runs from the back underarm (point 0) over the top to the front underarm (point 4).
  piece.namedEdges = [{ kind: 'sleeve-cap', fromPointId: piece.points[0].id, toPointId: piece.points[4].id }]
  return { piece, capLengthMm: capLen, capEaseMm: capLen - armholeMm }
}
