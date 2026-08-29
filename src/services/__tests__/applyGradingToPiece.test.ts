import { describe, it, expect } from 'vitest'
import type { GradingTable, PatternPiece } from '../../types/visual'
import { createPointId } from '../../types/visual'
import { applyGradingToPiece } from '../visualEngine'

function squarePiece(overrides: Partial<PatternPiece> = {}): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Test',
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
  return { baseSize: 'M', sizes: ['S', 'M', 'L', 'XL'], deltas: {}, rules: [], ...overrides }
}

describe('applyGradingToPiece seam allowance grading', () => {
  it('leaves the typed seam allowance unchanged when no seam-allowance rule is bound', () => {
    const piece = squarePiece({ seamAllowance: { defaultMm: 10 } })
    const g = grading()
    const graded = applyGradingToPiece(piece, g, 'L')
    expect(graded.seamAllowance!.defaultMm).toBe(10)
  })

  it('adjusts the typed seam allowance by a bound rule\'s delta, without touching perSegment/cornerMode', () => {
    const piece = squarePiece({ seamAllowance: { defaultMm: 10, perSegment: { 0: 6 }, cornerMode: 'round' } })
    const g = grading({
      rules: [{ id: 'r1', name: 'Plus-size allowance', dxExpr: 'step * 2', dyExpr: '0' }],
      seamAllowanceBindings: { 'piece-1': ['r1'] },
    })
    const graded = applyGradingToPiece(piece, g, 'L') // step +1 -> delta +2
    expect(graded.seamAllowance!.defaultMm).toBe(12)
    expect(graded.seamAllowance!.perSegment).toEqual({ 0: 6 })
    expect(graded.seamAllowance!.cornerMode).toBe('round')
  })

  it('adjusts the deprecated seamAllowanceMm field when a piece has no typed seamAllowance', () => {
    const piece = squarePiece({ seamAllowanceMm: 8 })
    const g = grading({
      rules: [{ id: 'r1', name: 'Plus-size allowance', dxExpr: 'step * 2', dyExpr: '0' }],
      seamAllowanceBindings: { 'piece-1': ['r1'] },
    })
    const graded = applyGradingToPiece(piece, g, 'L')
    expect(graded.seamAllowanceMm).toBe(10)
  })

  it('does not mutate the original piece', () => {
    const piece = squarePiece({ seamAllowance: { defaultMm: 10 } })
    const g = grading({
      rules: [{ id: 'r1', name: 'Plus-size allowance', dxExpr: 'step * 2', dyExpr: '0' }],
      seamAllowanceBindings: { 'piece-1': ['r1'] },
    })
    applyGradingToPiece(piece, g, 'L')
    expect(piece.seamAllowance!.defaultMm).toBe(10)
  })

  it('still returns the base piece unchanged at the base size', () => {
    const piece = squarePiece({ seamAllowance: { defaultMm: 10 } })
    const g = grading({
      rules: [{ id: 'r1', name: 'Plus-size allowance', dxExpr: 'step * 2', dyExpr: '0' }],
      seamAllowanceBindings: { 'piece-1': ['r1'] },
    })
    expect(applyGradingToPiece(piece, g, 'M')).toBe(piece)
  })
})
