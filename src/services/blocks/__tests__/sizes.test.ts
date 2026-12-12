import { describe, expect, it } from 'vitest'
import { STANDARD_SIZES, addDraftedSizes, createStandardSizedPattern, canDraftMoreSizes, createDraftedPattern, removeSize, sortSizeNames } from '..'
import { applyGradingToPiece, getSegmentLengthMm } from '../../visualEngine'
import { sizeLabelFor } from '../../../utils/pieceLabel'
import { boundsOf } from '../draftKit'

const size = (id: string) => STANDARD_SIZES.find((s) => s.id === id)!

describe('drafted sizes', () => {
  const base = createDraftedPattern('skirt-aline', '40', size('40').m, { seamMm: 15, hemMm: 25 })

  it('records how the pattern was drafted', () => {
    expect(canDraftMoreSizes(base.pieces, base.grading)).toBe(true)
    expect(base.pieces.every((p, i) => p.draftRef?.index === i)).toBe(true)
  })

  it('makes each added size match a fresh draft of that size', () => {
    const { grading, skippedPieces } = addDraftedSizes(base.pieces, base.grading, [
      { name: '44', measurements: size('44').m },
      { name: '36', measurements: size('36').m },
    ])
    expect(skippedPieces).toEqual([])
    expect(grading.sizes).toEqual(['36', '40', '44'])
    const fresh = createDraftedPattern('skirt-aline', '44', size('44').m, { seamMm: 15, hemMm: 25 }).pieces
    base.pieces.forEach((p, i) => {
      const graded = applyGradingToPiece(p, grading, '44')
      // Same shape as a fresh draft (measured from each piece's top-left corner)…
      const g0 = boundsOf(graded)
      const f0 = boundsOf(fresh[i])
      graded.points.forEach((pt, k) => {
        expect(pt.x - g0.minX).toBeCloseTo(fresh[i].points[k].x - f0.minX, 1)
        expect(pt.y - g0.minY).toBeCloseTo(fresh[i].points[k].y - f0.minY, 1)
      })
      // …nested on the base piece: the sheet layout's shift isn't part of the grading.
      const b0 = boundsOf(p)
      expect(g0.minX).toBeCloseTo(b0.minX, 1)
      expect(g0.minY).toBeCloseTo(b0.minY, 1)
      expect(sizeLabelFor(graded, grading.baseSize, '44')).toBe('44')
    })
  })

  it('carries hand adjustments to the base over to the other sizes', () => {
    // Lengthen the front by 50 mm: move its two hem points down.
    const front = base.pieces[0]
    const hemYs = Math.max(...front.points.map((p) => p.y))
    const lengthened = {
      ...front,
      points: front.points.map((p) => (Math.abs(p.y - hemYs) < 1 ? { ...p, y: p.y + 50 } : p)),
    }
    const pieces = [lengthened, ...base.pieces.slice(1)]
    const { grading } = addDraftedSizes(pieces, base.grading, [{ name: '44', measurements: size('44').m }])
    const graded = applyGradingToPiece(lengthened, grading, '44')
    const fresh = createDraftedPattern('skirt-aline', '44', size('44').m, { seamMm: 15, hemMm: 25 }).pieces[0]
    const freshHem = Math.max(...fresh.points.map((p) => p.y))
    expect(Math.max(...graded.points.map((p) => p.y))).toBeCloseTo(freshHem + 50, 6)
  })

  it('skips pieces whose outline was edited, without failing the rest', () => {
    const front = base.pieces[0]
    const edited = { ...front, points: [...front.points, { id: 'extra', x: 10, y: 10 }] }
    const { grading, skippedPieces } = addDraftedSizes([edited, ...base.pieces.slice(1)], base.grading, [
      { name: '42', measurements: size('42').m },
    ])
    expect(skippedPieces).toEqual([front.name])
    expect(Object.keys(grading.deltas['42']).length).toBeGreaterThan(0)
  })

  it('moves curve handles with their points so curves keep their shape', () => {
    const { grading } = addDraftedSizes(base.pieces, base.grading, [{ name: '46', measurements: size('46').m }])
    const p = base.pieces[0]
    const graded = applyGradingToPiece(p, grading, '46')
    const fresh = createDraftedPattern('skirt-aline', '46', size('46').m, { seamMm: 15, hemMm: 25 }).pieces[0]
    // Lengths of curved edges should be close to the fresh draft (handles not left behind).
    for (let i = 0; i < p.points.length; i++) {
      expect(getSegmentLengthMm(graded, i)).toBeCloseTo(getSegmentLengthMm(fresh, i), 0)
    }
  })

  it('removes a size and its measurements', () => {
    const { grading } = addDraftedSizes(base.pieces, base.grading, [{ name: '42', measurements: size('42').m }])
    const after = removeSize(grading, '42')
    expect(after.sizes).toEqual(['40'])
    expect(after.deltas['42']).toBeUndefined()
    expect(after.draftSource?.measurementsBySize['42']).toBeUndefined()
  })

  it('sorts numeric sizes numerically and keeps named sizes after them', () => {
    expect(sortSizeNames(['44', 'Anna', '36', '40'])).toEqual(['36', '40', '44', 'Anna'])
  })
})

describe('createStandardSizedPattern', () => {
  it('drafts every standard size, editable from EU 40', () => {
    const { pieces, grading } = createStandardSizedPattern('skirt-aline')
    expect(grading.baseSize).toBe('40')
    expect(grading.sizes).toEqual(STANDARD_SIZES.map((s) => s.id))
    expect(pieces.length).toBe(3)
    expect(Object.keys(grading.deltas)).toEqual(expect.arrayContaining(['36', '46']))
  })
})
