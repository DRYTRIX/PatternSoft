/**
 * Close-fitting bodice block (front + back) drafted from personal measurements, with a
 * side bust dart and waist darts. Simplified from the classic metric bodice block: armhole
 * depth and back/chest widths are proportional to bust, the front is lengthened for the bust
 * and that extra length is taken out again in the side bust dart so the side seams match.
 */
import type { PatternPiece } from '../../types/visual'
import { STANDARD_CUP_DIFF_MM, type BodyMeasurements } from './bodyMeasurements'
import {
  buildPiece,
  dartAt,
  doubleNotchAt,
  label,
  notchAt,
  pathLength,
  segmentLength,
  toPathPoints,
  type DraftPoint,
} from './draftKit'

export interface BodiceOptions {
  /** Total bust ease, mm (default 60 — a comfortable fitted block). */
  bustEaseMm: number
  seamMm: number
}

export const DEFAULT_BODICE_OPTIONS: BodiceOptions = { bustEaseMm: 60, seamMm: 15 }

export interface BodiceDraft {
  front: PatternPiece
  back: PatternPiece
  /** Armhole seam lengths, used to fit the sleeve cap. */
  frontArmholeMm: number
  backArmholeMm: number
}

export function bodiceGeometry(m: BodyMeasurements, o: BodiceOptions) {
  const B = m.bust
  // The frame (shoulders, back, armholes) is drafted from the bust a B cup would have at this
  // high bust. Anything above that goes to the front only: a full bust adjustment, built in.
  // A smaller difference takes a little out of the front (small bust adjustment).
  const highBust = m.highBust > 0 ? m.highBust : B - STANDARD_CUP_DIFF_MM
  const F = Math.min(B, highBust + STANDARD_CUP_DIFF_MM)
  const cupExtra = Math.max(-25, B - (highBust + STANDARD_CUP_DIFF_MM))
  const halfBody = (B + o.bustEaseMm) / 2
  const backQ = (F + o.bustEaseMm) / 4 - 10
  const frontQ = halfBody - backQ
  const scye = F / 10 + 125 // nape → underarm level
  const neckW = m.neck / 5 - 2
  const backWidth = F * 0.195 + 5
  const chestWidth = F * 0.184 + 5
  // Extra front length for the bust: the cup adds about as much length as width per half front.
  const bustExtra = Math.max(8, Math.max(12, (F - 760) * 0.12 + 15) + cupExtra / 2)
  return { halfBody, backQ, frontQ, scye, neckW, backWidth, chestWidth, bustExtra, frame: F, cupExtra }
}

function shoulderTip(neckX: number, neckY: number, length: number, drop: number) {
  const run = Math.sqrt(Math.max(1, length * length - drop * drop))
  return { x: neckX + run, y: neckY + drop }
}

export function draftBodice(m: BodyMeasurements, opts: Partial<BodiceOptions> = {}): BodiceDraft {
  const o = { ...DEFAULT_BODICE_OPTIONS, ...opts }
  const g = bodiceGeometry(m, o)
  const W = m.waist + 40 // waist ease for a bodice block
  const NW = m.napeToWaist

  // ---------------- Back (CB on the left, x = 0; nape at y = 0) ----------------
  const bSnp = { x: g.neckW, y: -20 }
  const bTip = shoulderTip(bSnp.x, bSnp.y, m.shoulder + 8, 42) // +8: shoulder ease, eased in
  const bUnder = { x: g.backQ, y: g.scye }
  const backWaistQ = W / 4 - 10
  const backSupp = Math.max(0, g.backQ - backWaistQ)
  const backDart = Math.min(30, backSupp * 0.55)
  const backSideTake = backSupp - backDart
  const bWaistSide = { x: g.backQ - backSideTake, y: NW }
  const bCbWaist = { x: 8, y: NW } // slight CB shaping at the waist

  const backPts: DraftPoint[] = [
    { x: 0, y: 0, out: { x: g.neckW * 0.55, y: 0 } },
    { ...bSnp, in: { x: g.neckW - 4, y: -6 } },
    { ...bTip, out: { x: g.backWidth + 2, y: g.scye * 0.55 } },
    { ...bUnder, in: { x: g.backWidth + (g.backQ - g.backWidth) * 0.15, y: g.scye + 2 } },
    bWaistSide,
    bCbWaist,
  ]
  const back = toPathPoints(backPts)
  const backDartNearLeg = (bWaistSide.x + bCbWaist.x) / 2 - backDart / 2
  const backGrainX = backDart >= 4 ? Math.max(25, (bCbWaist.x + backDartNearLeg) / 2) : g.backQ * 0.45
  // Segments: 0 back neck, 1 shoulder, 2 armhole, 3 side seam, 4 waist, 5 centre back
  const backArmholeMm = segmentLength(back, 2)
  const backWaistLen = segmentLength(back, 4)
  const backPiece = buildPiece({
    name: 'Bodice back',
    edgeNames: ['Neckline', 'Shoulder seam', 'Armhole', 'Side seam', 'Waist', 'Centre back'],
    points: back,
    seamMm: o.seamMm,
    // Between CB and the waist dart, so the grainline doesn't run through it.
    grain: { from: { x: backGrainX, y: g.scye * 0.6 }, to: { x: backGrainX, y: NW - 50 } },
    notches: [
      ...doubleNotchAt(back, 2, backArmholeMm * 0.55),
      notchAt(back, 3, (NW - g.scye) * 0.5),
    ],
    darts: backDart >= 4 ? [dartAt(back, 4, backWaistLen * 0.5, backDart, Math.min(150, (NW - g.scye) * 0.85))] : [],
    annotations: [label(8, NW * 0.5, 'CB')],
    cutCount: 2,
  })

  // ---------------- Front (CF on the left, x = 0; SNP level at y = 0) ----------------
  const fNeckW = g.neckW
  const fNeckD = g.neckW + 12
  const fTip = shoulderTip(fNeckW, 0, m.shoulder, 50)
  const fUnderY = g.scye + 20 // same armhole depth from the neck point as the back
  const fWaistY = NW + 20 + g.bustExtra
  // Apex moves out and down with a fuller cup.
  const bustPoint = { x: Math.max(70, g.frame * 0.1 + Math.max(0, g.cupExtra) * 0.15), y: fUnderY + 45 + Math.max(0, g.cupExtra) * 0.3 }
  const frontWaistQ = W / 4 + 10
  const frontSupp = Math.max(0, g.frontQ - frontWaistQ)
  const frontDart = Math.min(40 + Math.max(0, g.cupExtra) * 0.5, frontSupp * 0.6)
  const frontSideTake = frontSupp - frontDart
  const fWaistSide = { x: g.frontQ - frontSideTake, y: fWaistY }
  // Side bust dart closes the extra front length so front and back side seams match.
  const sideDart = g.bustExtra

  const frontPts: DraftPoint[] = [
    { x: 0, y: fNeckD, out: { x: fNeckW * 0.6, y: fNeckD } },
    { x: fNeckW, y: 0, in: { x: fNeckW - 2, y: fNeckD * 0.45 } },
    { ...fTip, out: { x: g.chestWidth - 2, y: fUnderY * 0.6 } },
    { x: g.frontQ, y: fUnderY, in: { x: g.chestWidth + (g.frontQ - g.chestWidth) * 0.1, y: fUnderY + 2 } },
    fWaistSide,
    { x: 0, y: fWaistY },
  ]
  const front = toPathPoints(frontPts)
  // Segments: 0 front neck, 1 shoulder, 2 armhole, 3 side seam, 4 waist, 5 centre front (fold)
  const frontArmholeMm = segmentLength(front, 2)
  const frontWaistLen = segmentLength(front, 4)
  const sideLen = segmentLength(front, 3)
  const sideDartPos = Math.min(sideLen * 0.4, 60)
  const sideDartLen = Math.max(40, g.frontQ - bustPoint.x - 25)
  const frontGrainX = Math.max(25, (bustPoint.x - frontDart / 2) * 0.6)
  const frontPiece = buildPiece({
    name: 'Bodice front',
    edgeNames: ['Neckline', 'Shoulder seam', 'Armhole', 'Side seam', 'Waist', 'Centre front'],
    points: front,
    seamMm: o.seamMm,
    seamPerSegment: { 5: 0 },
    // Between CF and the waist dart, above the "CF fold" note: clear of both darts.
    grain:
      frontDart >= 4
        ? { from: { x: frontGrainX, y: fNeckD + 30 }, to: { x: frontGrainX, y: fWaistY * 0.82 - 20 } }
        : { from: { x: g.frontQ * 0.4, y: fUnderY - 20 }, to: { x: g.frontQ * 0.4, y: fWaistY - 60 } },
    notches: [
      notchAt(front, 2, frontArmholeMm * 0.55),
      notchAt(front, 3, sideDartPos + sideDart / 2 + (sideLen - sideDartPos - sideDart / 2) * 0.5),
    ],
    darts: [
      ...(sideDart >= 6 ? [dartAt(front, 3, sideDartPos, sideDart, sideDartLen)] : []),
      ...(frontDart >= 4
        ? [dartAt(front, 4, frontWaistLen - bustPoint.x, frontDart, Math.max(60, fWaistY - bustPoint.y - 20))]
        : []),
    ],
    annotations: [label(8, fWaistY * 0.82, 'CF fold'), label(bustPoint.x - 5, bustPoint.y + 4, '+ BP')],
    cutCount: 1,
    cutOnFold: true,
  })

  // Seams that sew together, so "Check" can compare them (front = side a, back = side b).
  backPiece.namedEdges = [
    { kind: 'armhole', fromPointId: back[2].id, toPointId: back[3].id },
    { kind: 'seam', seam: 'Bodice side seam', side: 'b', fromPointId: back[3].id, toPointId: back[4].id },
    { kind: 'seam', seam: 'Shoulder seam', side: 'b', eased: true, fromPointId: back[1].id, toPointId: back[2].id },
    { kind: 'seam', seam: 'Waist seam', side: 'a', fromPointId: back[4].id, toPointId: back[5].id },
  ]
  frontPiece.namedEdges = [
    { kind: 'armhole', fromPointId: front[2].id, toPointId: front[3].id },
    { kind: 'seam', seam: 'Bodice side seam', side: 'a', fromPointId: front[3].id, toPointId: front[4].id },
    { kind: 'seam', seam: 'Shoulder seam', side: 'a', fromPointId: front[1].id, toPointId: front[2].id },
    { kind: 'seam', seam: 'Waist seam', side: 'a', fromPointId: front[4].id, toPointId: front[5].id },
  ]
  return {
    front: frontPiece,
    back: backPiece,
    frontArmholeMm,
    backArmholeMm,
  }
}

/** Armhole total of a drafted bodice, for callers that only need the number. */
export function bodiceArmholeMm(d: BodiceDraft): number {
  return d.frontArmholeMm + d.backArmholeMm
}

// Re-exported for tests that want to measure arbitrary runs of segments.
export { pathLength }
