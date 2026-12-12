import { describe, expect, it } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { STANDARD_SIZES, createDraftedPattern } from '../blocks'
import { addFullness } from '../fitAdjustments'
import { checkBoundarySelfIntersection, flattenPoints, getBounds } from '../visualEngine'
import { pieceEdgeLengthMm } from '../patternEdges'
import { foldSegmentIndex } from '../layout/cutting'

const m = STANDARD_SIZES.find((s) => s.id === '40')!.m
const flat = (p: PatternPiece) => flattenPoints(p.points, true)
const skirt = () => createDraftedPattern('skirt-straight', '40', m, { seamMm: 15, hemMm: 30 }).pieces
const opts = { kind: 'flare' as const, ratio: 1.5, hemMm: 200, slashes: 3 }

describe('adding fullness', () => {
  it('flare: the hem widens by about the amount, the waist and the fold stay', () => {
    const front = skirt()[0]
    const out = addFullness(front, opts, flat)
    const waist0 = pieceEdgeLengthMm({ ...front, darts: [] }, 'Waist')
    const waist1 = pieceEdgeLengthMm({ ...out, darts: [] }, 'Waist')
    expect(Math.abs(waist1 - waist0)).toBeLessThan(waist0 * 0.02)
    const hem0 = pieceEdgeLengthMm(front, 'Hem')
    const hem1 = pieceEdgeLengthMm(out, 'Hem')
    expect(hem1 - hem0).toBeGreaterThan(150)
    expect(hem1 - hem0).toBeLessThan(230)
    const fi = foldSegmentIndex(front)!
    for (const k of [fi, (fi + 1) % front.points.length]) {
      const was = front.points[k]
      expect(out.points.find((p) => p.id === was.id)).toMatchObject({ x: was.x, y: was.y })
    }
    // The waist bends at each slash and is smoothed: three new points, all with handles.
    expect(out.points).toHaveLength(front.points.length + 3)
    expect(checkBoundarySelfIntersection(out)).toBe(false)
  })

  it('gathers: everything widens by the ratio from the fold, darts go', () => {
    const front = skirt()[0]
    const out = addFullness(front, { ...opts, kind: 'gather', ratio: 2 }, flat)
    const b0 = getBounds(front)
    const b1 = getBounds(out)
    expect(b1.minX).toBeCloseTo(b0.minX, 3)
    expect(b1.maxX - b1.minX).toBeCloseTo((b0.maxX - b0.minX) * 2, 0)
    expect(out.darts).toHaveLength(0)
    expect(b1.maxY - b1.minY).toBeCloseTo(b0.maxY - b0.minY, 3)
  })

  it('a back with its centre seam on the left keeps that seam in place', () => {
    const back = skirt()[1]
    const out = addFullness(back, opts, flat)
    const cb = back.points.findIndex((p) => /centre back/i.test(back.edgeLabels?.[p.id] ?? ''))
    expect(cb).toBeGreaterThanOrEqual(0)
    for (const k of [cb, (cb + 1) % back.points.length]) {
      const was = back.points[k]
      expect(out.points.find((p) => p.id === was.id)!.x).toBeCloseTo(was.x, 3)
    }
  })
})

describe('flaring a sleeve', () => {
  it('spreads both sides evenly about the middle, keeping the cap length', async () => {
    const { draftSleeve } = await import('../blocks')
    const sleeve = draftSleeve(m, 440, { seamMm: 15 }).piece
    const out = addFullness(sleeve, { ...opts, hemMm: 200, slashes: 4 }, flat)
    const b0 = getBounds(sleeve)
    const b1 = getBounds(out)
    const mid0 = (b0.minX + b0.maxX) / 2
    // Grows about equally to both sides.
    expect(Math.abs(mid0 - b1.minX - (b1.maxX - mid0))).toBeLessThan(15)
    const cap0 = pieceEdgeLengthMm(sleeve, 'Sleeve cap')
    const cap1 = pieceEdgeLengthMm(out, 'Sleeve cap')
    expect(Math.abs(cap1 - cap0)).toBeLessThan(cap0 * 0.03)
    const hem0 = pieceEdgeLengthMm(sleeve, 'Hem')
    expect(pieceEdgeLengthMm(out, 'Hem') - hem0).toBeGreaterThan(140)
    expect(checkBoundarySelfIntersection(out)).toBe(false)
  })
})

describe('puff', () => {
  it('a puff sleeve: the cap gets longer, the hem stays', async () => {
    const { draftSleeve } = await import('../blocks')
    const sleeve = draftSleeve(m, 440, { seamMm: 15 }).piece
    const out = addFullness(sleeve, { ...opts, kind: 'puff', hemMm: 120, slashes: 4 }, flat)
    const hem0 = pieceEdgeLengthMm(sleeve, 'Hem')
    expect(Math.abs(pieceEdgeLengthMm(out, 'Hem') - hem0)).toBeLessThan(hem0 * 0.03)
    expect(pieceEdgeLengthMm(out, 'Sleeve cap') - pieceEdgeLengthMm(sleeve, 'Sleeve cap')).toBeGreaterThan(80)
    expect(checkBoundarySelfIntersection(out)).toBe(false)
  })
})
