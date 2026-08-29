import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { rotateDart } from '../visualEngine'

// A 200x100 rectangle (non-square, so rotated positions don't land on a
// symmetric tie between two edges) with a dart anchored at the midpoint of
// the bottom edge (p0->p1), and a pivot at the rectangle's center — a
// stand-in for a fixed interior reference point (e.g. a bust point) the
// dart should keep facing as it moves.
function rectangleWithDart(): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Test',
    points: [
      { id: 'p0', x: 0, y: 0 },
      { id: 'p1', x: 200, y: 0 },
      { id: 'p2', x: 200, y: 100 },
      { id: 'p3', x: 0, y: 100 },
      { id: 'pivot', x: 100, y: 50 },
    ],
    closed: true,
    notches: [],
    darts: [{ id: 'd1', pointId: 'p0', t: 0.5, widthMm: 20, lengthMm: 30, side: 'left' }],
  }
}

describe('rotateDart', () => {
  it('rotates the anchor around the pivot toward the target and snaps it onto the boundary', () => {
    const piece = rectangleWithDart()
    // Current anchor (100,0) is straight below the pivot (100,50). Rotating
    // to face p1 (200,0) sweeps ~63.43° — see the pivot/target/anchor math —
    // landing at (144.72, 27.64), whose nearest boundary point is on the
    // bottom edge (p0->p1) at t ≈ 0.7236 (within the boundary sampler's
    // resolution — 1/50 steps, so +/-0.01 — of the analytic value).
    const rotated = rotateDart(piece, 'd1', 'pivot', 'p1')
    const dart = rotated.darts!.find((d) => d.id === 'd1')!
    expect(dart.pointId).toBe('p0')
    expect(dart.t).toBeCloseTo(0.7236, 1)
  })

  it('keeps width, length, and side unchanged', () => {
    const piece = rectangleWithDart()
    const rotated = rotateDart(piece, 'd1', 'pivot', 'p1')
    const dart = rotated.darts!.find((d) => d.id === 'd1')!
    expect(dart.widthMm).toBe(20)
    expect(dart.lengthMm).toBe(30)
    expect(dart.side).toBe('left')
  })

  it('does not modify the piece boundary', () => {
    const piece = rectangleWithDart()
    const rotated = rotateDart(piece, 'd1', 'pivot', 'p1')
    expect(rotated.points).toEqual(piece.points)
  })

  it('is a no-op when the dart id is unknown', () => {
    const piece = rectangleWithDart()
    expect(rotateDart(piece, 'does-not-exist', 'pivot', 'p1')).toBe(piece)
  })

  it('is a no-op when the pivot or target point id is unknown', () => {
    const piece = rectangleWithDart()
    expect(rotateDart(piece, 'd1', 'missing-pivot', 'p1')).toBe(piece)
    expect(rotateDart(piece, 'd1', 'pivot', 'missing-target')).toBe(piece)
  })
})
