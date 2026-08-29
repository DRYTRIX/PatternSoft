import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { createPointId } from '../../types/visual'
import { mirrorPiece } from '../visualEngine'

// A piece with a curved segment and a left-side notch so mirroring exercises
// points, curve control handles, grainline, and notch side all at once.
function piece(): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Test',
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 100, y: 0, curve: { in: { x: 60, y: 10 }, out: { x: 110, y: 20 } } },
      { id: createPointId(), x: 100, y: 80 },
      { id: createPointId(), x: 0, y: 80 },
    ],
    closed: true,
    notches: [{ id: 'n1', pointId: 'p0', t: 0.5, side: 'left' }],
    grainLine: { from: { x: 20, y: 10 }, to: { x: 20, y: 70 } },
  }
}

describe('mirrorPiece', () => {
  // Bounding box includes curve control handles (getBounds' behavior, matched
  // here), so with the curve handle at x=110 the bbox is x: [0,110] -> cx=55.
  it('flips x across the bounding-box center for axis "h"', () => {
    const p = piece()
    const m = mirrorPiece(p, 'h')
    expect(m.points.map((pt) => pt.x)).toEqual([110, 10, 10, 110])
    expect(m.points.map((pt) => pt.y)).toEqual(p.points.map((pt) => pt.y))
  })

  it('flips y across the bounding-box center for axis "v"', () => {
    const p = piece()
    const m = mirrorPiece(p, 'v')
    // bbox is y: [0,80] -> center 40; each y should reflect: 2*40 - y
    expect(m.points.map((pt) => pt.y)).toEqual([80, 80, 0, 0])
    expect(m.points.map((pt) => pt.x)).toEqual(p.points.map((pt) => pt.x))
  })

  it('flips curve control handles along with their point', () => {
    const m = mirrorPiece(piece(), 'h')
    const curved = m.points[1]
    expect(curved.curve).toBeDefined()
    // cx = 55; in.x=60 -> 50, out.x=110 -> 0; y unchanged
    expect(curved.curve).toEqual({ in: { x: 50, y: 10 }, out: { x: 0, y: 20 } })
  })

  it('flips the grainline', () => {
    const m = mirrorPiece(piece(), 'h')
    // cx = 55; from.x=20 -> 90, to.x=20 -> 90; y unchanged
    expect(m.grainLine).toEqual({ from: { x: 90, y: 10 }, to: { x: 90, y: 70 } })
  })

  it('swaps notch side left<->right', () => {
    const h = mirrorPiece(piece(), 'h')
    expect(h.notches[0].side).toBe('right')
    const v = mirrorPiece(h, 'v')
    expect(v.notches[0].side).toBe('left')
  })

  it('is its own inverse (mirroring twice restores the original geometry)', () => {
    const p = piece()
    const twice = mirrorPiece(mirrorPiece(p, 'h'), 'h')
    expect(twice.points.map((pt) => ({ x: pt.x, y: pt.y }))).toEqual(
      p.points.map((pt) => ({ x: pt.x, y: pt.y }))
    )
  })

  it('returns the piece unchanged when it has no points', () => {
    const empty: PatternPiece = { id: 'e', name: 'Empty', points: [], closed: false, notches: [] }
    expect(mirrorPiece(empty, 'h')).toBe(empty)
  })
})
