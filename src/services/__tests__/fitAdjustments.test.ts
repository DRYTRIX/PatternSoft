import { describe, expect, it } from 'vitest'
import { lengthenLines, lengthenPiece } from '../fitAdjustments'
import { DEFAULT_BODY_MEASUREMENTS, getBlock } from '../blocks'
import { getBounds, getSegmentLengthMm } from '../visualEngine'
import { validateForProduction } from '../validation'
import { createEmptyGrading } from '../visualDefaults'

const [front] = getBlock('skirt-aline').draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 25 })

describe('lengthenLines', () => {
  it('offers the hip line by name, then the middle', () => {
    const lines = lengthenLines(front)
    expect(lines[0].label).toBe('Hip line')
    expect(lines[lines.length - 1].key).toBe('middle')
  })
})

describe('lengthenPiece', () => {
  const hip = lengthenLines(front)[0]

  it('adds exactly the amount to the piece length and keeps the waist where it was', () => {
    const before = getBounds(front)
    const after = getBounds(lengthenPiece(front, hip.y, 50))
    expect(after.maxY - after.minY).toBeCloseTo(before.maxY - before.minY + 50, 6)
    expect(after.minY).toBeCloseTo(before.minY, 6)
  })

  it('shortens with a negative amount and keeps the piece valid', () => {
    const shorter = lengthenPiece(front, hip.y, -40)
    const res = validateForProduction([shorter], createEmptyGrading(['40'], '40'))
    expect(res.issues.filter((i) => i.severity === 'error')).toEqual([])
    expect(getBounds(shorter).maxY).toBeCloseTo(getBounds(front).maxY - 40, 6)
  })

  it('keeps the centre-front fold length in step with the amount', () => {
    // Segment 3 runs hem → waist along the fold (x = 0).
    const i = front.points.findIndex((p, k) => {
      const q = front.points[(k + 1) % front.points.length]
      return Math.abs(p.x) < 0.01 && Math.abs(q.x) < 0.01
    })
    expect(i).toBeGreaterThanOrEqual(0)
    expect(getSegmentLengthMm(lengthenPiece(front, hip.y, 30), i)).toBeCloseTo(getSegmentLengthMm(front, i) + 30, 6)
  })

  it('moves the hem but not the waist darts', () => {
    const longer = lengthenPiece(front, hip.y, 50)
    expect(longer.darts).toEqual(front.darts)
  })
})
