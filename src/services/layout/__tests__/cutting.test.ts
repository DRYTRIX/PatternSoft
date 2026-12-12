import { describe, expect, it } from 'vitest'
import type { PatternPiece } from '../../../types/visual'
import { DEFAULT_BODY_MEASUREMENTS, getBlock } from '../../blocks'
import { estimateFabricLengthMm, foldEdgeOf, formatFabricLength, layoutCopies, layoutCopiesOf, nestForCutting, sourceIdOf } from '../cutting'
import { applyPlacement, centerOf } from '../placement'
import { getBounds } from '../../visualEngine'

const skirt = getBlock('skirt-aline').draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 25 })
const [front, back, band] = skirt

describe('cutting copies', () => {
  it('lays a "cut 2" piece once on folded fabric and twice (one mirrored) on a single layer', () => {
    expect(back.cutCount).toBe(2)
    expect(layoutCopiesOf(back, true)).toBe(1)
    expect(layoutCopiesOf(back, false)).toBe(2)
    const single = layoutCopies([back], false)
    expect(single.map((c) => sourceIdOf(c.id))).toEqual([back.id, back.id])
    expect(single[1].piece.points[0].x).not.toBeCloseTo(single[0].piece.points[0].x)
  })

  it('lays a "cut 1 on fold" piece once either way', () => {
    expect(front.cutOnFold).toBe(true)
    expect(layoutCopiesOf(front, true)).toBe(1)
    expect(layoutCopiesOf(front, false)).toBe(1)
  })
})

describe('estimateFabricLengthMm', () => {
  it('needs at least as long as the longest piece, and more on narrow fabric', () => {
    const wide = estimateFabricLengthMm(skirt, 1500)!
    const narrow = estimateFabricLengthMm(skirt, 1120)!
    const longest = Math.max(...skirt.map((p) => Math.max(...p.points.map((q) => q.y)) - Math.min(...p.points.map((q) => q.y))))
    expect(wide).toBeGreaterThan(longest)
    expect(narrow).toBeGreaterThanOrEqual(wide)
  })

  it('says so when a piece is wider than the folded fabric', () => {
    expect(estimateFabricLengthMm([band], 100)).toBeNull()
  })
})

describe('formatFabricLength', () => {
  it('rounds up to what a shop sells', () => {
    expect(formatFabricLength(1210, 'cm')).toBe('1.3 m')
    expect(formatFabricLength(914.4 * 1.3, 'in')).toBe('1⅜ yd')
    expect(formatFabricLength(914.4 * 0.5, 'in')).toBe('½ yd')
    expect(formatFabricLength(914.4 * 2, 'in')).toBe('2 yd')
  })
})

describe('fold pieces', () => {
  it('finds the centre-front fold edge', () => {
    const f = foldEdgeOf(front)!
    expect(Math.abs(f.a.x)).toBeLessThan(0.01)
    expect(Math.abs(f.b.x)).toBeLessThan(0.01)
  })

  it('on folded fabric, puts the fold edge on the fold (x = 0)', () => {
    const copies = layoutCopies(skirt, true)
    const pls = nestForCutting(copies, { widthMm: 750, gapMm: 10 })
    const fc = copies.find((c) => c.sourceId === front.id)!
    const pl = pls.find((p) => p.pieceId === fc.id)!
    const placed = applyPlacement(fc.piece, pl, centerOf(fc.cut))
    const f = foldEdgeOf(placed)!
    expect(f.a.x).toBeCloseTo(0, 1)
    expect(f.b.x).toBeCloseTo(0, 1)
    // and nothing overlaps the fold
    for (const c of copies) {
      const b = getBounds(applyPlacement(c.cut, pls.find((p) => p.pieceId === c.id)!, centerOf(c.cut)))
      expect(b.minX).toBeGreaterThan(-1.5)
    }
  })

  it('on a single layer, opens the fold piece out to its full width', () => {
    const [folded] = layoutCopies([front], true)
    const [open] = layoutCopies([front], false)
    const w = (p: typeof front) => getBounds(p).maxX - getBounds(p).minX
    expect(open.otherHalf).toBeDefined()
    expect(Math.abs(w(open.cut) - 2 * w(folded.cut))).toBeLessThan(3)
  })
})

describe('interfacing estimate', () => {
  it('is null with nothing interfaced, and covers the interfaced pieces otherwise', async () => {
    const { estimateInterfacingMm } = await import('../cutting')
    const rect = (w: number, h: number, extra: Partial<PatternPiece> = {}): PatternPiece => ({
      id: `r${w}x${h}`,
      name: 'r',
      closed: true,
      points: [
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: w, y: 0 },
        { id: 'c', x: w, y: h },
        { id: 'd', x: 0, y: h },
      ],
      notches: [],
      seamAllowance: { defaultMm: 0, perSegment: {}, cornerMode: 'miter' },
      ...extra,
    })
    expect(estimateInterfacingMm([rect(100, 100)])).toBeNull()
    const mm = estimateInterfacingMm([rect(300, 100, { interfacingCount: 2 })])!
    // Single-layer 90 cm interfacing: two 30 × 10 cm pieces fit side by side in one 10 cm row (+ gap).
    expect(mm).toBeGreaterThanOrEqual(100)
    expect(mm).toBeLessThan(150)
    // A 80 cm band turns across the 90 cm width instead of running down it.
    expect(estimateInterfacingMm([rect(800, 40, { interfacingCount: 1 })])!).toBeLessThan(100)
  })
})
