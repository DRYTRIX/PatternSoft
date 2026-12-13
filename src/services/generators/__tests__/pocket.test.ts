import { describe, expect, it } from 'vitest'
import { generateInSeamPocketBag, generatePatchPocket } from '../pocket'
import { checkBoundarySelfIntersection, getBounds, getSegmentLengthMm } from '../../visualEngine'
import { pathLength } from '../../blocks/draftKit'

describe('pocket shapes', () => {
  it('patch pocket: finished size plus the fold-over, rounded corners, fold marked', () => {
    const p = generatePatchPocket({ widthMm: 150, depthMm: 170, cornerMm: 30, hemMm: 30 })
    const b = getBounds(p)
    expect(b.maxX - b.minX).toBeCloseTo(150, 3)
    expect(b.maxY - b.minY).toBeCloseTo(200, 3)
    expect(p.points).toHaveLength(6)
    expect(p.internalPaths).toHaveLength(1)
    expect(p.cutCount).toBe(2)
    expect(checkBoundarySelfIntersection(p)).toBe(false)
    // A quarter circle of radius 30 is about 47 mm along the curve.
    expect(getSegmentLengthMm(p, 2)).toBeCloseTo((Math.PI / 2) * 30, 0)
  })

  it('patch pocket with square corners', () => {
    const p = generatePatchPocket({ widthMm: 150, depthMm: 170, cornerMm: 0, hemMm: 0 })
    expect(p.points).toHaveLength(4)
    expect(p.internalPaths).toHaveLength(0)
  })

  it('in-seam bag: notches mark the hand opening on the straight edge', () => {
    const p = generateInSeamPocketBag({ widthMm: 180, heightMm: 260, openingMm: 160, openingFromTopMm: 30 })
    expect(p.notches).toHaveLength(2)
    expect(p.notches.every((n) => n.pointId === p.points[4].id)).toBe(true)
    const side = getSegmentLengthMm(p, 4)
    const along = p.notches.map((n) => n.t * side)
    expect(Math.abs(along[1] - along[0])).toBeCloseTo(160, 0)
    expect(side - along[1]).toBeCloseTo(30, 0) // 3 cm below the top of the bag
    expect(p.cutCount).toBe(4)
    expect(checkBoundarySelfIntersection(p)).toBe(false)
    expect(pathLength(p.points, 0, 5)).toBeGreaterThan(600)
  })
})

describe('bias strip', () => {
  it('has its grainline at 45°, so it is cut on the bias', async () => {
    const { generateBiasStrip } = await import('../biasStrip')
    const g = generateBiasStrip({ lengthMm: 450, widthMm: 40 }).grainLine!
    const angle = (Math.atan2(g.to.y - g.from.y, g.to.x - g.from.x) * 180) / Math.PI
    expect(Math.abs(Math.abs(angle) - 45)).toBeLessThan(0.01)
  })
})

import { SHAPES, finish, num } from '../catalog'
import { getSeamAllowanceOffsetPolyline as saOf, checkBoundarySelfIntersection as crosses } from '../../visualEngine'

describe('every shape in the catalog', () => {
  it('builds a clean piece from its defaults, with a cutting line when it has an allowance', () => {
    for (const s of SHAPES) {
      const p = finish(s.build(s.defaults, s.label), s.cut || 1, num(s.defaults, 'seam'))
      expect(crosses(p), s.kind).toBe(false)
      expect(p.grainLine, s.kind).toBeDefined()
      if (num(s.defaults, 'seam') > 0) expect(saOf(p), s.kind).not.toBeNull()
    }
  })
})
