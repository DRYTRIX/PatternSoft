import { describe, it, expect } from 'vitest'
import { evaluatePointGraph, computeDependencyLinks, type FormulaPointInput } from '../formulaGraph'

describe('evaluatePointGraph', () => {
  it('matches flat evaluation when no point references another (backward compatible)', () => {
    const rows: FormulaPointInput[] = [
      { id: 'a', name: 'A', xExpr: '0', yExpr: '0' },
      { id: 'b', name: 'B', xExpr: 'waist/4 + ease/4', yExpr: '0' },
      { id: 'c', name: 'C', xExpr: 'waist/4 + ease/4', yExpr: '200' },
      { id: 'd', name: 'D', xExpr: '0', yExpr: '200' },
    ]
    const result = evaluatePointGraph(rows, { waist: 760, ease: 30 })
    expect(result.errors).toEqual([])
    expect(result.points.map((p) => [p.x, p.y])).toEqual([
      [0, 0],
      [197.5, 0],
      [197.5, 200],
      [0, 200],
    ])
  })

  it('resolves a point that references another point’s coordinates, regardless of table order', () => {
    const rows: FormulaPointInput[] = [
      { id: 'a', name: 'A', xExpr: '0', yExpr: '0' },
      { id: 'b', name: 'B', xExpr: '100', yExpr: '0' },
      { id: 'c', name: 'C', xExpr: 'B_x', yExpr: '200' },
    ]
    const result = evaluatePointGraph(rows, {})
    expect(result.errors).toEqual([])
    expect(result.points.find((p) => p.id === 'c')).toEqual({ id: 'c', x: 100, y: 200 })
  })

  it('resolves a chain regardless of declaration order (dependency order, not row order)', () => {
    const rows: FormulaPointInput[] = [
      // C depends on B, but is declared before it.
      { id: 'c', name: 'C', xExpr: 'B_x + 20', yExpr: 'B_y + 20' },
      { id: 'a', name: 'A', xExpr: '0', yExpr: '0' },
      { id: 'b', name: 'B', xExpr: 'A_x + 100', yExpr: 'A_y + 50' },
    ]
    const result = evaluatePointGraph(rows, {})
    expect(result.errors).toEqual([])
    // Output preserves input row order, values reflect dependency-order resolution.
    expect(result.points.map((p) => p.id)).toEqual(['c', 'a', 'b'])
    expect(result.points.find((p) => p.id === 'b')).toEqual({ id: 'b', x: 100, y: 50 })
    expect(result.points.find((p) => p.id === 'c')).toEqual({ id: 'c', x: 120, y: 70 })
  })

  it('reports a circular dependency as unresolved instead of looping forever', () => {
    const rows: FormulaPointInput[] = [
      { id: 'a', name: 'A', xExpr: 'B_x', yExpr: '0' },
      { id: 'b', name: 'B', xExpr: 'A_x', yExpr: '0' },
    ]
    const result = evaluatePointGraph(rows, {})
    expect(result.points).toEqual([])
    expect(result.errors).toHaveLength(2)
    // Neither point ever resolves, so each keeps its real last evaluation error
    // (unknown variable) rather than a generic fallback message.
    expect(result.errors.join(' ')).toMatch(/Unknown variable/)
  })

  it('resolves points that do not depend on the cycle even when a cycle exists elsewhere', () => {
    const rows: FormulaPointInput[] = [
      { id: 'a', name: 'A', xExpr: 'B_x', yExpr: '0' },
      { id: 'b', name: 'B', xExpr: 'A_x', yExpr: '0' },
      { id: 'ok', name: 'OK', xExpr: '50', yExpr: '50' },
    ]
    const result = evaluatePointGraph(rows, {})
    expect(result.points).toEqual([{ id: 'ok', x: 50, y: 50 }])
    expect(result.errors).toHaveLength(2)
  })

  it('reports a missing x/y expression without resolving the point', () => {
    const rows: FormulaPointInput[] = [{ id: 'a', name: 'A', xExpr: '', yExpr: '0' }]
    const result = evaluatePointGraph(rows, {})
    expect(result.points).toEqual([])
    expect(result.errors[0]).toContain('missing x/y')
  })
})

describe('computeDependencyLinks', () => {
  it('links a point to what it references and back', () => {
    const rows: FormulaPointInput[] = [
      { id: 'a', name: 'A', xExpr: '0', yExpr: '0' },
      { id: 'b', name: 'B', xExpr: 'A_x + 100', yExpr: '0' },
      { id: 'c', name: 'C', xExpr: 'B_x', yExpr: 'A_y + 200' },
    ]
    const links = computeDependencyLinks(rows)
    expect(links.get('b')).toEqual({ dependsOn: ['a'], dependents: ['c'] })
    // C references both B and A once each (B_x and A_y) — order follows first occurrence.
    expect(links.get('c')).toEqual({ dependsOn: ['b', 'a'], dependents: [] })
    expect(links.get('a')).toEqual({ dependsOn: [], dependents: ['b', 'c'] })
  })

  it('does not treat a self-reference or duplicate reference as a link', () => {
    const rows: FormulaPointInput[] = [
      { id: 'a', name: 'A', xExpr: 'A_x', yExpr: '0' },
      { id: 'b', name: 'B', xExpr: 'A_x + A_x', yExpr: 'A_y' },
    ]
    const links = computeDependencyLinks(rows)
    expect(links.get('a')).toEqual({ dependsOn: [], dependents: ['b'] })
    expect(links.get('b')).toEqual({ dependsOn: ['a'], dependents: [] })
  })

  it('returns empty links for points with no cross-references', () => {
    const rows: FormulaPointInput[] = [{ id: 'a', name: 'A', xExpr: 'waist/4', yExpr: '0' }]
    const links = computeDependencyLinks(rows)
    expect(links.get('a')).toEqual({ dependsOn: [], dependents: [] })
  })
})
