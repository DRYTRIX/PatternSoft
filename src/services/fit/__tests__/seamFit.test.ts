import { describe, expect, it } from 'vitest'
import { createDraftedPattern, STANDARD_SIZES } from '../../blocks'
import { capFitStatus, namedEdgeLength, sleeveCapFit } from '../seamFit'
import { applyGradingToPiece } from '../../visualEngine'

const size = STANDARD_SIZES[2]

describe('sleeve cap fit', () => {
  it('a freshly drafted bodice + sleeve has the drafted cap ease', () => {
    const { pieces } = createDraftedPattern('bodice-sleeve', size.id, size.m, { seamMm: 15, hemMm: 25 })
    const fit = sleeveCapFit(pieces)!
    expect(fit).not.toBeNull()
    expect(fit.easeMm).toBeGreaterThan(15)
    expect(fit.easeMm).toBeLessThan(35)
    expect(fit.status).toBe('good')
  })

  it('follows edits: adding a point keeps the edge, moving the underarm changes it', () => {
    const { pieces } = createDraftedPattern('bodice-sleeve', size.id, size.m, { seamMm: 15, hemMm: 25 })
    const front = pieces.find((p) => p.namedEdges?.some((e) => e.kind === 'armhole') && /front/i.test(p.name))!
    const edge = front.namedEdges![0]
    const before = namedEdgeLength(front, edge)!
    // Insert a point in the middle of the armhole: same length (roughly), still found.
    const i = front.points.findIndex((p) => p.id === edge.fromPointId)
    const a = front.points[i]
    const b = front.points[i + 1]
    const withPoint = { ...front, points: [...front.points.slice(0, i + 1), { id: 'mid', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ...front.points.slice(i + 1)] }
    expect(namedEdgeLength(withPoint, edge)).not.toBeNull()
    // Drop the underarm 3 cm: armhole gets longer, cap ease shrinks.
    const j = front.points.findIndex((p) => p.id === edge.toPointId)
    const lowered = { ...front, points: front.points.map((p, k) => (k === j ? { ...p, y: p.y + 30 } : p)) }
    expect(namedEdgeLength(lowered, edge)!).toBeGreaterThan(before + 10)
    const fit = sleeveCapFit(pieces.map((p) => (p === front ? lowered : p)))!
    expect(fit.easeMm).toBeLessThan(sleeveCapFit(pieces)!.easeMm - 10)
  })

  it('checks every drafted size', () => {
    const { pieces, grading } = createDraftedPattern('bodice-sleeve', size.id, size.m, { seamMm: 15, hemMm: 25 })
    for (const s of grading.sizes) {
      const fit = sleeveCapFit(pieces.map((p) => applyGradingToPiece(p, grading, s)))
      expect(fit).not.toBeNull()
    }
  })

  it('grades the ease', () => {
    expect(capFitStatus(-5)).toBe('short')
    expect(capFitStatus(5)).toBe('tight')
    expect(capFitStatus(25)).toBe('good')
    expect(capFitStatus(50)).toBe('full')
    expect(capFitStatus(80)).toBe('too-much')
  })
})
