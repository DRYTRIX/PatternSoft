import { describe, expect, it } from 'vitest'
import { getSeamAllowanceOffsetPolyline } from '../visualEngine'
import type { PatternPiece } from '../../types/visual'

/** A 100 mm square whose edges are "curves" with handles on the line (as SVG imports make). */
function curvySquare(): PatternPiece {
  const c = (x: number, y: number, ix: number, iy: number, ox: number, oy: number) => ({
    id: `${x}-${y}`,
    x,
    y,
    curve: { in: { x: ix, y: iy }, out: { x: ox, y: oy } },
  })
  return {
    id: 'sq',
    name: 'Square',
    closed: true,
    notches: [],
    points: [c(0, 0, 0, 0, 0, 0), c(100, 0, 100, 0, 100, 0), c(100, 100, 100, 100, 100, 100), c(0, 100, 0, 100, 0, 100)],
    seamAllowance: { defaultMm: 10, perSegment: {} },
  }
}

describe('seam allowance joins', () => {
  it('offsets straight edges drawn as curves by exactly the allowance (not twice)', () => {
    const sa = getSeamAllowanceOffsetPolyline(curvySquare())!
    const xs = sa.pts.map((p) => p.x)
    const ys = sa.pts.map((p) => p.y)
    expect(Math.min(...xs)).toBeCloseTo(-10, 6)
    expect(Math.max(...xs)).toBeCloseTo(110, 6)
    expect(Math.min(...ys)).toBeCloseTo(-10, 6)
    expect(Math.max(...ys)).toBeCloseTo(110, 6)
  })

  it('mitres a corner between edges with different allowances', () => {
    const p = curvySquare()
    p.seamAllowance = { defaultMm: 10, perSegment: { 3: 0 } } // left edge (0,100)->(0,0) on the fold
    const sa = getSeamAllowanceOffsetPolyline(p)!
    // Top-left corner: fold edge has no allowance, top edge 10 mm → corner at (0, -10).
    expect(sa.pts.some((q) => Math.abs(q.x) < 1e-6 && Math.abs(q.y + 10) < 1e-6)).toBe(true)
    expect(Math.min(...sa.pts.map((q) => q.x))).toBeGreaterThan(-1e-6)
  })
})

describe('trimLocalLoops', () => {
  it('cuts a small swallowtail at its crossing and leaves clean lines alone', async () => {
    const { trimLocalLoops } = await import('../visualEngine')
    const clean = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ]
    expect(trimLocalLoops(clean, false, 15)).toEqual(clean)
    // Goes right, loops back over itself, carries on right.
    const loop = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 12, y: -2 },
      { x: 8, y: -2 },
      { x: 10, y: 2 },
      { x: 20, y: 2 },
    ]
    const t = trimLocalLoops(loop, false, 15)
    expect(t.length).toBeLessThan(loop.length)
    expect(t[0]).toEqual({ x: 0, y: 0 })
    expect(t[t.length - 1]).toEqual({ x: 20, y: 2 })
  })
})
