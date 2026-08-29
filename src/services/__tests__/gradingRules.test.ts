import { describe, it, expect } from 'vitest'
import type { GradingTable, GradeRule } from '../../types/visual'
import {
  computePointGradingBreakdown,
  computeSeamAllowanceDeltaMm,
  serializeGradeRules,
  parseGradeRuleLibrary,
  GradeRuleLibraryError,
  getPointsSharingRules,
} from '../gradingRules'

function baseGrading(overrides: Partial<GradingTable> = {}): GradingTable {
  return {
    baseSize: 'M',
    sizes: ['S', 'M', 'L', 'XL'],
    deltas: {},
    rules: [],
    bindings: {},
    ...overrides,
  }
}

describe('computePointGradingBreakdown', () => {
  it('reports zero everything for the base size', () => {
    const grading = baseGrading()
    const b = computePointGradingBreakdown(grading, 'p1', 'M')
    expect(b.step).toBe(0)
    expect(b.ruleContributions).toEqual([])
    expect(b.totalDx).toBe(0)
    expect(b.totalDy).toBe(0)
  })

  it('lists each bound rule\'s individual contribution, not just the sum', () => {
    const grading = baseGrading({
      rules: [
        { id: 'r1', name: 'Chest grade', dxExpr: 'step * 10', dyExpr: '0' },
        { id: 'r2', name: 'Waist grade', dxExpr: 'step * 5', dyExpr: 'step * 2' },
      ],
      bindings: { p1: ['r1', 'r2'] },
    })
    const b = computePointGradingBreakdown(grading, 'p1', 'L') // L is step +1 from M
    expect(b.ruleContributions).toEqual([
      { ruleId: 'r1', ruleName: 'Chest grade', dx: 10, dy: 0 },
      { ruleId: 'r2', ruleName: 'Waist grade', dx: 5, dy: 2 },
    ])
    expect(b.ruleDx).toBe(15)
    expect(b.ruleDy).toBe(2)
  })

  it('combines rule contributions with a manual override into the total', () => {
    const grading = baseGrading({
      rules: [{ id: 'r1', name: 'Chest grade', dxExpr: 'step * 10', dyExpr: '0' }],
      bindings: { p1: ['r1'] },
      deltas: { L: { p1: { dx: 2, dy: 3 } } },
    })
    const b = computePointGradingBreakdown(grading, 'p1', 'L')
    expect(b.manualDx).toBe(2)
    expect(b.manualDy).toBe(3)
    expect(b.ruleDx).toBe(10)
    expect(b.totalDx).toBe(12)
    expect(b.totalDy).toBe(3)
  })

  it('reflects step direction correctly for sizes below the base size', () => {
    const grading = baseGrading({
      rules: [{ id: 'r1', name: 'Chest grade', dxExpr: 'step * 10', dyExpr: '0' }],
      bindings: { p1: ['r1'] },
    })
    const b = computePointGradingBreakdown(grading, 'p1', 'S') // S is step -1 from M
    expect(b.step).toBe(-1)
    expect(b.ruleContributions[0].dx).toBe(-10)
  })

  it('returns an empty rule list for a point with no bindings, but still reports a manual delta', () => {
    const grading = baseGrading({ deltas: { L: { p1: { dx: 4, dy: 0 } } } })
    const b = computePointGradingBreakdown(grading, 'p1', 'L')
    expect(b.ruleContributions).toEqual([])
    expect(b.totalDx).toBe(4)
  })
})

describe('computeSeamAllowanceDeltaMm', () => {
  it('is zero at the base size and when no rules are bound', () => {
    const grading = baseGrading({
      rules: [{ id: 'r1', name: 'Plus-size allowance', dxExpr: 'step * 2', dyExpr: '0' }],
      seamAllowanceBindings: { 'piece-1': ['r1'] },
    })
    expect(computeSeamAllowanceDeltaMm(grading, 'piece-1', 'M')).toBe(0)
    expect(computeSeamAllowanceDeltaMm(grading, 'piece-2', 'L')).toBe(0)
  })

  it('sums bound rules\' dxExpr as a scalar mm delta', () => {
    const grading = baseGrading({
      rules: [
        { id: 'r1', name: 'A', dxExpr: 'step * 2', dyExpr: '0' },
        { id: 'r2', name: 'B', dxExpr: 'step', dyExpr: 'step * 100' }, // dyExpr must be ignored
      ],
      seamAllowanceBindings: { 'piece-1': ['r1', 'r2'] },
    })
    // L is step +1 from base M: r1 -> 2, r2 -> 1, total 3. dyExpr (100) must not leak in.
    expect(computeSeamAllowanceDeltaMm(grading, 'piece-1', 'L')).toBe(3)
  })
})

describe('serializeGradeRules / parseGradeRuleLibrary', () => {
  const rules: GradeRule[] = [
    { id: 'r1', name: 'Chest grade', dxExpr: 'step * 10', dyExpr: '0' },
    { id: 'r2', name: 'Waist grade', dxExpr: 'step * 5', dyExpr: 'step * 2', stepThreshold: 2, dxExprAbove: 'step * 8' },
  ]

  it('round-trips a rule set through serialize/parse', () => {
    const json = serializeGradeRules(rules, 'Misses grading')
    const file = parseGradeRuleLibrary(json)
    expect(file.name).toBe('Misses grading')
    expect(file.rules).toEqual(rules)
  })

  it('rejects invalid JSON', () => {
    expect(() => parseGradeRuleLibrary('not json')).toThrow(GradeRuleLibraryError)
  })

  it('rejects a file with no rules array', () => {
    expect(() => parseGradeRuleLibrary(JSON.stringify({ version: 1 }))).toThrow(GradeRuleLibraryError)
  })

  it('filters out malformed entries rather than importing partial/corrupt rules silently', () => {
    const json = JSON.stringify({
      version: 1,
      rules: [
        { id: 'r1', name: 'Valid', dxExpr: 'step', dyExpr: '0' },
        { id: 'r2', name: 'Missing dxExpr' }, // malformed — filtered out
        { name: 'Missing id', dxExpr: '0', dyExpr: '0' }, // malformed — filtered out
      ],
    })
    const file = parseGradeRuleLibrary(json)
    expect(file.rules).toHaveLength(1)
    expect(file.rules[0].id).toBe('r1')
  })

  it('rejects a file where every rule is malformed', () => {
    const json = JSON.stringify({ version: 1, rules: [{ name: 'no id or exprs' }] })
    expect(() => parseGradeRuleLibrary(json)).toThrow(GradeRuleLibraryError)
  })
})

describe('getPointsSharingRules', () => {
  it('returns other points bound to at least one shared rule', () => {
    const grading = baseGrading({
      bindings: { a: ['r1'], b: ['r1', 'r2'], c: ['r2'], d: ['r3'] },
    })
    expect(getPointsSharingRules(grading, 'a').sort()).toEqual(['b'])
    expect(getPointsSharingRules(grading, 'b').sort()).toEqual(['a', 'c'])
    expect(getPointsSharingRules(grading, 'd')).toEqual([])
  })

  it('never includes the point itself', () => {
    const grading = baseGrading({ bindings: { a: ['r1'] } })
    expect(getPointsSharingRules(grading, 'a')).toEqual([])
  })

  it('returns an empty list for a point with no bound rules', () => {
    const grading = baseGrading({ bindings: {} })
    expect(getPointsSharingRules(grading, 'unbound')).toEqual([])
  })
})
