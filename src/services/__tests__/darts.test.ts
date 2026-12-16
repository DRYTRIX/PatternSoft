import { describe, expect, it } from 'vitest'
import { DEFAULT_BODY_MEASUREMENTS, draftBodice, draftSkirt } from '../blocks'
import { applyDartCaps, dartCap, dartInwardSide, dartPositionMm, dartTAtMm, transferDart } from '../darts'
import { dartWedge } from '../pieceRendering'
import { checkBoundarySelfIntersection, getSeamAllowanceOffsetPolyline, getSegmentLengthMm, pieceHitTest } from '../visualEngine'
import { seamMatches } from '../fit/seamFit'
import type { PatternPiece } from '../../types/visual'

const m = DEFAULT_BODY_MEASUREMENTS
const square = (): PatternPiece => ({
  id: 'sq',
  name: 'Square',
  closed: true,
  points: [
    { id: 'a', x: 0, y: 0 },
    { id: 'b', x: 200, y: 0 },
    { id: 'c', x: 200, y: 200 },
    { id: 'd', x: 0, y: 200 },
  ],
  notches: [],
  seamAllowance: { defaultMm: 10, perSegment: {}, cornerMode: 'miter' },
})

describe('darts', () => {
  it('points into the piece whichever way the edge runs', () => {
    const sq = square()
    for (let i = 0; i < 4; i++) {
      const side = dartInwardSide(sq, i, 0.5)
      const w = dartWedge(sq, { id: 'x', pointId: sq.points[i].id, t: 0.5, widthMm: 20, lengthMm: 60, side })!
      expect(pieceHitTest(sq, w.dartPoint.x, w.dartPoint.y)).toBe(true)
    }
  })

  it('a tilted dart aims away from square', () => {
    const sq = square()
    const straight = dartWedge(sq, { id: 'x', pointId: 'a', t: 0.5, widthMm: 20, lengthMm: 100, side: 'left' })!
    const tilted = dartWedge(sq, { id: 'x', pointId: 'a', t: 0.5, widthMm: 20, lengthMm: 100, side: 'left', tiltDeg: 20 })!
    expect(Math.abs(tilted.dartPoint.x - straight.dartPoint.x)).toBeCloseTo(100 * Math.sin((20 * Math.PI) / 180), 0)
  })

  it('the cutting line stands up in a cap over the dart, pressed either way', () => {
    const sq = { ...square(), darts: [{ id: 'd1', pointId: 'a', t: 0.5, widthMm: 30, lengthMm: 100, side: 'left' as const }] }
    const cap = dartCap(sq, sq.darts[0], 10)!
    // The top edge runs along y = 0; the cutting line at y = -10; the cap stands above it.
    expect(cap.peak.y).toBeLessThan(-10)
    expect(cap.x1.x).toBeLessThan(cap.peak.x)
    const toEnd = dartCap(sq, { ...sq.darts[0], press: 'end' }, 10)!
    expect(toEnd.peak.y).toBeCloseTo(cap.peak.y, 3)
    const cut = getSeamAllowanceOffsetPolyline(sq)!
    expect(cut.pts.some((p) => Math.abs(p.x - cap.peak.x) < 0.01 && Math.abs(p.y - cap.peak.y) < 0.01)).toBe(true)
    expect(applyDartCaps(sq, cut.pts, true, () => 10).length).toBeGreaterThanOrEqual(cut.pts.length)
  })

  it('a drafted skirt has caps over its waist darts', () => {
    const [front] = draftSkirt(m)
    const d = front.darts![0]
    expect(dartCap(front, d, 15)).not.toBeNull()
  })

  it('moves the bust dart from the side seam to the shoulder: same shaping, seams still match', () => {
    const { front, back } = draftBodice(m)
    const bust = front.darts!.find((d) => d.pointId === front.points[3].id)!
    const before = dartWedge(front, bust)!
    const angle = (w: typeof before) =>
      Math.abs(
        Math.atan2(w.leg1.y - w.dartPoint.y, w.leg1.x - w.dartPoint.x) - Math.atan2(w.leg2.y - w.dartPoint.y, w.leg2.x - w.dartPoint.x)
      )
    const moved = transferDart(front, bust.id, 1, 0.5)!
    expect(moved).not.toBeNull()
    expect(checkBoundarySelfIntersection(moved)).toBe(false)
    const nd = moved.darts!.find((d) => d.id === bust.id)!
    expect(moved.points.findIndex((p) => p.id === nd.pointId)).toBeGreaterThan(0)
    const after = dartWedge(moved, nd)!
    // Same dart point, same opening angle.
    expect(after.dartPoint.x).toBeCloseTo(before.dartPoint.x, 0)
    expect(after.dartPoint.y).toBeCloseTo(before.dartPoint.y, 0)
    let a = angle(after)
    if (a > Math.PI) a = 2 * Math.PI - a
    let b = angle(before)
    if (b > Math.PI) b = 2 * Math.PI - b
    expect(a).toBeCloseTo(b, 2)
    // The side seam no longer has a dart, and still matches the back's.
    for (const s of seamMatches([moved, back]).filter((s) => s.seam === 'Side seam')) expect(Math.abs(s.diffMm)).toBeLessThan(3)
    expect(getSeamAllowanceOffsetPolyline(moved)).not.toBeNull()
    // The straight side seam stays straight on both sides of where the dart closed.
    for (let i = 0; i < moved.points.length; i++) {
      const a = moved.points[i]
      const b = moved.points[(i + 1) % moved.points.length]
      if (moved.edgeLabels?.[a.id] !== 'Side seam') continue
      expect(getSegmentLengthMm(moved, i)!).toBeCloseTo(Math.hypot(b.x - a.x, b.y - a.y), 0)
    }
  })

  it('reads and sets a dart’s position along its edge in mm', () => {
    const sq = { ...square(), darts: [{ id: 'd1', pointId: 'a', t: 0.25, widthMm: 20, lengthMm: 60, side: 'left' as const }] }
    expect(dartPositionMm(sq, sq.darts[0])!.atMm).toBeCloseTo(50, 0)
    expect(dartTAtMm(sq, sq.darts[0], 150)).toBeCloseTo(0.75, 2)
  })
})
