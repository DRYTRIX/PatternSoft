import { describe, expect, it } from 'vitest'
import { generateCircleSkirt, circleSkirtWaistRadius } from '../circleSkirt'
import { generateFlounce } from '../flounce'
import { getBounds, getSegmentLengthMm, getSeamAllowanceOffsetPolyline } from '../../visualEngine'
import { validateForProduction } from '../../validation'
import { createEmptyGrading } from '../../visualDefaults'

const arcLength = (p: ReturnType<typeof generateFlounce>, from: number, to: number) => {
  let l = 0
  for (let i = from; i < to; i++) l += getSegmentLengthMm(p, i)
  return l
}

describe('circle skirt', () => {
  it('half circle: one panel whose waist arc is the whole waist, hole at the top', () => {
    const p = generateCircleSkirt({ waistMm: 740, lengthMm: 550, fullness: 'half' })
    expect(p.cutCount).toBe(1)
    // inner arc = points 0..2 (180° → two 90° pieces)
    expect(arcLength(p, 0, 2)).toBeCloseTo(740, 0)
    const r = circleSkirtWaistRadius(740, 'half')
    const b = getBounds(p)
    expect(b.minY).toBeGreaterThanOrEqual(-0.01) // everything below the centre
    expect(b.maxY).toBeCloseTo(r + 550, 0)
  })

  it('full circle: two half panels, together the waist', () => {
    const p = generateCircleSkirt({ waistMm: 740, lengthMm: 550, fullness: 'full' })
    expect(p.cutCount).toBe(2)
    expect(arcLength(p, 0, 2) * 2).toBeCloseTo(740, 0)
  })

  it('passes the pattern check with a seam allowance', () => {
    const p = { ...generateCircleSkirt({ waistMm: 740, lengthMm: 550, fullness: 'quarter' }), grainLine: { from: { x: 0, y: 300 }, to: { x: 0, y: 500 } } }
    const sa = getSeamAllowanceOffsetPolyline({ ...p, seamAllowance: { defaultMm: 15, perSegment: {} } })!
    const b = getBounds(p)
    const xs = sa.pts.map((q) => q.x)
    expect(Math.max(...xs)).toBeLessThan(b.maxX + 15 * 1.5)
    const res = validateForProduction([{ ...p, seamAllowance: { defaultMm: 15, perSegment: {} } }], createEmptyGrading(['One'], 'One'))
    expect(res.issues.filter((i) => i.severity === 'error')).toEqual([])
  })
})

describe('flounce', () => {
  it('has a concave inner edge of the right length', () => {
    const p = generateFlounce({ innerRadius: 100, outerRadius: 180, sweepAngleDeg: 180 })
    expect(arcLength(p, 0, 2)).toBeCloseTo(Math.PI * 100, 0)
    // The hole: the centre of the circle is outside the piece, above it.
    expect(getBounds(p).minY).toBeGreaterThanOrEqual(-0.01)
  })
})
