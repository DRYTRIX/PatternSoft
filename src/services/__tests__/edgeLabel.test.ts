import { describe, expect, it } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { getSegmentLengthMm, scaleEdgeFromStart } from '../visualEngine'
import { dartWedge, pieceLabelSpot } from '../pieceRendering'

function curvedPiece(): PatternPiece {
  return {
    id: 'p',
    name: 'Test',
    closed: true,
    notches: [],
    points: [
      { id: 'a', x: 0, y: 0, curve: { in: { x: 0, y: 0 }, out: { x: 40, y: -30 } } },
      { id: 'b', x: 100, y: 0, curve: { in: { x: 70, y: -30 }, out: { x: 100, y: 0 } } },
      { id: 'c', x: 100, y: 100 },
      { id: 'd', x: 0, y: 100 },
    ],
  }
}

describe('scaleEdgeFromStart', () => {
  it('sets a curved edge to an exact length along the curve, keeping its shape', () => {
    const piece = curvedPiece()
    const before = getSegmentLengthMm(piece, 0)
    expect(before).toBeGreaterThan(100) // longer than its 100 mm chord
    const scaled = { ...piece, points: scaleEdgeFromStart(piece.points, true, 0, 120 / before) }
    expect(getSegmentLengthMm(scaled, 0)).toBeCloseTo(120, 1)
    // The start point stays put; the far end moved along the chord.
    expect(scaled.points[0].x).toBe(0)
    expect(scaled.points[1].y).toBeCloseTo(0, 6)
  })

  it('leaves the points alone for a bad scale', () => {
    const piece = curvedPiece()
    expect(scaleEdgeFromStart(piece.points, true, 0, 0)).toBe(piece.points)
    expect(scaleEdgeFromStart(piece.points, true, 9, 2)).toBe(piece.points)
  })
})

describe('pieceLabelSpot', () => {
  it('keeps a sized label off a dart that runs through the middle of the piece', () => {
    const piece: PatternPiece = {
      id: 'p',
      name: 'Skirt',
      closed: true,
      notches: [],
      points: [
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: 200, y: 0 },
        { id: 'c', x: 200, y: 300 },
        { id: 'd', x: 0, y: 300 },
      ],
      // A long waist dart straight down the middle.
      darts: [{ id: 'dt', pointId: 'a', t: 0.5, widthMm: 30, lengthMm: 250, side: 'right' }],
      grainLine: { from: { x: 50, y: 40 }, to: { x: 50, y: 260 } },
    }
    const w = dartWedge(piece, piece.darts![0])
    expect(w).not.toBeNull()
    const boxW = 60
    const boxH = 16
    const spot = pieceLabelSpot(piece, boxW, boxH)
    const box = { minX: spot.x - boxW / 2, maxX: spot.x + boxW / 2 }
    const dartXs = [w!.leg1.x, w!.leg2.x, w!.dartPoint.x]
    const overlapsDart = box.maxX > Math.min(...dartXs) && box.minX < Math.max(...dartXs) && spot.y < w!.dartPoint.y
    expect(overlapsDart).toBe(false)
    // …and clear of the grainline at x = 50.
    expect(box.minX > 50 || box.maxX < 50).toBe(true)
  })
})
