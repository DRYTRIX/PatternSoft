import { describe, it, expect } from 'vitest'
import type { GradingTable, PatternPiece } from '../../../types/visual'
import { createPointId } from '../../../types/visual'
import { buildTechPackData } from '../specSheet'

function squarePiece(overrides: Partial<PatternPiece> = {}): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Front',
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 100, y: 0 },
      { id: createPointId(), x: 100, y: 80 },
      { id: createPointId(), x: 0, y: 80 },
    ],
    closed: true,
    notches: [],
    ...overrides,
  }
}

function grading(overrides: Partial<GradingTable> = {}): GradingTable {
  return { baseSize: 'M', sizes: ['S', 'M', 'L'], deltas: {}, rules: [], ...overrides }
}

describe('buildTechPackData', () => {
  it('computes BOM area/perimeter in m/m2 from the piece geometry', () => {
    const data = buildTechPackData([squarePiece()], grading(), 'Test Style')
    expect(data.bom).toHaveLength(1)
    // 100mm x 80mm square: area 8000mm^2 = 0.008 m^2; perimeter 360mm = 0.36 m.
    expect(data.bom[0].areaM2).toBeCloseTo(0.008, 6)
    expect(data.bom[0].perimeterM).toBeCloseTo(0.36, 6)
  })

  it('defaults cut count to 1 and fabric group to "Main fabric" when unset', () => {
    const data = buildTechPackData([squarePiece()], grading(), 'Test Style')
    expect(data.bom[0].cutCount).toBe(1)
    expect(data.bom[0].fabricGroup).toBe('Main fabric')
  })

  it('respects an explicit cutCount and group', () => {
    const data = buildTechPackData([squarePiece({ cutCount: 2, group: 'Lining' })], grading(), 'Test Style')
    expect(data.bom[0].cutCount).toBe(2)
    expect(data.bom[0].fabricGroup).toBe('Lining')
  })

  it('excludes open (non-closed) pieces and pieces with fewer than 3 points', () => {
    const open = squarePiece({ id: 'p-open', closed: false })
    const tooFew = squarePiece({ id: 'p-few', points: [{ id: createPointId(), x: 0, y: 0 }] })
    const data = buildTechPackData([squarePiece(), open, tooFew], grading(), 'Test Style')
    expect(data.bom).toHaveLength(1)
  })

  it('reports POM width/height per size using the real graded bounding box, not just the base size repeated', () => {
    const piece = squarePiece({
      seamAllowance: { defaultMm: 0 },
    })
    const g = grading({
      rules: [{ id: 'r1', name: 'Widen', dxExpr: 'step * 20', dyExpr: '0' }],
      bindings: { [piece.points[1].id]: ['r1'], [piece.points[2].id]: ['r1'] },
    })
    const data = buildTechPackData([piece], g, 'Test Style')
    const pom = data.pom[0]
    expect(pom.bySize.M.widthMm).toBeCloseTo(100, 6)
    // L is step +1: the two right-hand points move +20mm in x, widening the piece.
    expect(pom.bySize.L.widthMm).toBeCloseTo(120, 6)
    expect(pom.bySize.S.widthMm).toBeCloseTo(80, 6)
  })

  it('falls back to [baseSize] when grading.sizes is empty', () => {
    const data = buildTechPackData([squarePiece()], grading({ sizes: [] }), 'Test Style')
    expect(data.sizes).toEqual(['M'])
    expect(Object.keys(data.pom[0].bySize)).toEqual(['M'])
  })
})
