import { describe, it, expect } from 'vitest'
import type { PieceGraph } from '../../types/pieceGraph'
import {
  resolvePieceGraph,
  ParametricResolutionError,
} from '../parametricEngine'
import { SHAPES } from '../generators/catalog'

function graph(overrides: Partial<PieceGraph> = {}): PieceGraph {
  return {
    id: 'piece-1',
    name: 'Test piece',
    parameters: [],
    nodes: [],
    ...overrides,
  }
}

describe('resolvePieceGraph — literal points', () => {
  it('resolves literal point exprs straight through', () => {
    const g = graph({
      nodes: [
        { id: 'a', kind: 'point', xExpr: '0', yExpr: '0' },
        { id: 'b', kind: 'point', xExpr: '100', yExpr: '80' },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a', 'b'], closed: true },
      ],
    })
    const piece = resolvePieceGraph(g, 'M')
    expect(piece.points).toEqual([
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 100, y: 80 },
    ])
    expect(piece.closed).toBe(true)
  })
})

describe('resolvePieceGraph — formula chains', () => {
  it('resolves a point formula that references another named point', () => {
    const g = graph({
      nodes: [
        { id: 'a', kind: 'point', name: 'A', xExpr: '10', yExpr: '20' },
        {
          id: 'b',
          kind: 'point',
          name: 'B',
          xExpr: 'A_x + 10',
          yExpr: 'A_y - 5',
        },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a', 'b'], closed: false },
      ],
    })
    const piece = resolvePieceGraph(g, 'M')
    expect(piece.points).toEqual([
      { id: 'a', x: 10, y: 20 },
      { id: 'b', x: 20, y: 15 },
    ])
  })

  it('resolves a point formula that references a Parameter by name', () => {
    const g = graph({
      parameters: [{ id: 'p1', name: 'waist', expr: '660' }],
      nodes: [
        { id: 'a', kind: 'point', xExpr: 'waist / 4', yExpr: '0' },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a'], closed: false },
      ],
    })
    const piece = resolvePieceGraph(g, 'M')
    expect(piece.points[0]).toEqual({ id: 'a', x: 165, y: 0 })
  })

  it('throws on a genuine cycle between two points', () => {
    const g = graph({
      nodes: [
        { id: 'a', kind: 'point', name: 'A', xExpr: 'B_x', yExpr: '0' },
        { id: 'b', kind: 'point', name: 'B', xExpr: 'A_x', yExpr: '0' },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a', 'b'], closed: false },
      ],
    })
    expect(() => resolvePieceGraph(g, 'M')).toThrow(ParametricResolutionError)
  })
})

describe('resolvePieceGraph — override nodes', () => {
  it('applies a manual override on top of a formula-driven point', () => {
    const g = graph({
      nodes: [
        { id: 'a', kind: 'point', xExpr: '10', yExpr: '10' },
        {
          id: 'ov',
          kind: 'override',
          targetPointId: 'a',
          dxExpr: '5',
          dyExpr: '-2',
          enabled: true,
        },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a'], closed: false },
      ],
    })
    const piece = resolvePieceGraph(g, 'M')
    expect(piece.points[0]).toEqual({ id: 'a', x: 15, y: 8 })
  })

  it('ignores a disabled override', () => {
    const g = graph({
      nodes: [
        { id: 'a', kind: 'point', xExpr: '10', yExpr: '10' },
        {
          id: 'ov',
          kind: 'override',
          targetPointId: 'a',
          dxExpr: '5',
          dyExpr: '-2',
          enabled: false,
        },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a'], closed: false },
      ],
    })
    const piece = resolvePieceGraph(g, 'M')
    expect(piece.points[0]).toEqual({ id: 'a', x: 10, y: 10 })
  })
})

describe('resolvePieceGraph — rollback and suppression', () => {
  const nodes: PieceGraph['nodes'] = [
    { id: 'a', kind: 'point', xExpr: '0', yExpr: '0' },
    { id: 'b', kind: 'point', xExpr: '10', yExpr: '0' },
    { id: 'bnd', kind: 'segmentPath', pointIds: ['a', 'b'], closed: false },
    {
      id: 'ov',
      kind: 'override',
      targetPointId: 'b',
      dxExpr: '5',
      dyExpr: '0',
      enabled: true,
    },
  ]

  it('applies every node when rollbackIndex is unset', () => {
    const piece = resolvePieceGraph(graph({ nodes }), 'M')
    expect(piece.points[1].x).toBe(15)
  })

  it('only resolves nodes before rollbackIndex', () => {
    const piece = resolvePieceGraph(graph({ nodes, rollbackIndex: 3 }), 'M')
    expect(piece.points[1].x).toBe(10) // override (index 3) excluded
  })

  it('throws when rollback cuts off before the boundary segmentPath node', () => {
    expect(() =>
      resolvePieceGraph(graph({ nodes, rollbackIndex: 2 }), 'M')
    ).toThrow(ParametricResolutionError)
  })

  it('a suppressed node skips its target without removing it from the timeline', () => {
    const withSuppress = [
      ...nodes,
      { id: 'sup', kind: 'suppressed' as const, wraps: 'ov' },
    ]
    const piece = resolvePieceGraph(graph({ nodes: withSuppress }), 'M')
    expect(piece.points[1].x).toBe(10)
  })
})

describe('resolvePieceGraph — per-size grading', () => {
  it('grades a point via bound rule + manual delta, matching gradingRules.ts math', () => {
    const g = graph({
      nodes: [
        { id: 'a', kind: 'point', xExpr: '100', yExpr: '50' },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a'], closed: false },
      ],
      rules: [
        {
          id: 'r1',
          name: 'Chest grade',
          dxExpr: 'step * 10',
          dyExpr: 'step * 4',
        },
      ],
      bindings: { a: ['r1'] },
      deltas: { L: { a: { dx: 1, dy: 0 } } },
    })
    const sizeContext = { baseSize: 'M', sizes: ['S', 'M', 'L'] }
    const base = resolvePieceGraph(g, 'M', sizeContext)
    expect(base.points[0]).toEqual({ id: 'a', x: 100, y: 50 })
    const graded = resolvePieceGraph(g, 'L', sizeContext) // step +1
    expect(graded.points[0]).toEqual({ id: 'a', x: 111, y: 54 }) // +10 rule +1 manual, +4 rule
  })

  it('grades a Parameter value itself by size step', () => {
    const g = graph({
      parameters: [{ id: 'p1', name: 'waist', expr: '600', gradeRuleId: 'r1' }],
      nodes: [
        { id: 'a', kind: 'point', xExpr: 'waist', yExpr: '0' },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a'], closed: false },
      ],
      rules: [
        { id: 'r1', name: 'Waist grade', dxExpr: 'step * 20', dyExpr: '0' },
      ],
    })
    const sizeContext = { baseSize: 'M', sizes: ['S', 'M', 'L'] }
    const graded = resolvePieceGraph(g, 'L', sizeContext)
    expect(graded.points[0].x).toBe(620)
  })

  it('grades a seam allowance default via a bound rule', () => {
    const g = graph({
      nodes: [
        { id: 'a', kind: 'point', xExpr: '0', yExpr: '0' },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a'], closed: false },
        { id: 'sa', kind: 'seamAllowance', defaultExpr: '10' },
      ],
      rules: [
        { id: 'r1', name: 'Plus allowance', dxExpr: 'step * 2', dyExpr: '0' },
      ],
      bindings: { sa: ['r1'] },
    })
    const sizeContext = { baseSize: 'M', sizes: ['S', 'M', 'L'] }
    const graded = resolvePieceGraph(g, 'L', sizeContext)
    expect(graded.seamAllowance?.defaultMm).toBe(12)
  })
})

describe('resolvePieceGraph — other feature nodes', () => {
  it('resolves curve handles, arc, notch, dart, internal path, and grainline', () => {
    const g = graph({
      nodes: [
        { id: 'a', kind: 'point', xExpr: '0', yExpr: '0' },
        { id: 'b', kind: 'point', xExpr: '50', yExpr: '0' },
        {
          id: 'ch',
          kind: 'curveHandles',
          pointId: 'a',
          inExpr: { x: '-5', y: '0' },
          outExpr: { x: '5', y: '0' },
        },
        { id: 'arc', kind: 'arc', pointId: 'b', radiusExpr: '25', sweep: 'cw' },
        { id: 'bnd', kind: 'segmentPath', pointIds: ['a', 'b'], closed: true },
        {
          id: 'n1',
          kind: 'notch',
          pointId: 'a',
          tExpr: '0.5',
          side: 'left',
          depthExpr: '3',
        },
        {
          id: 'd1',
          kind: 'dart',
          pointId: 'b',
          tExpr: '0.5',
          widthExpr: '20',
          lengthExpr: '80',
          side: 'right',
        },
        { id: 'ip1', kind: 'point', xExpr: '10', yExpr: '10' },
        { id: 'ip2', kind: 'point', xExpr: '20', yExpr: '10' },
        { id: 'internal', kind: 'internalPath', pointIds: ['ip1', 'ip2'] },
        {
          id: 'grain',
          kind: 'grainline',
          fromExpr: { x: '0', y: '0' },
          toExpr: { x: '0', y: '100' },
          locked: true,
        },
      ],
    })
    const piece = resolvePieceGraph(g, 'M')
    expect(piece.points[0].curve).toEqual({
      in: { x: -5, y: 0 },
      out: { x: 5, y: 0 },
    })
    expect(piece.points[1].arc).toEqual({ radius: 25, sweep: 'cw' })
    expect(piece.notches).toEqual([
      { id: 'n1', pointId: 'a', t: 0.5, side: 'left', depthMm: 3 },
    ])
    expect(piece.darts).toEqual([
      {
        id: 'd1',
        pointId: 'b',
        t: 0.5,
        widthMm: 20,
        lengthMm: 80,
        side: 'right',
      },
    ])
    expect(piece.internalPaths).toEqual([
      [
        { id: 'ip1', x: 10, y: 10 },
        { id: 'ip2', x: 20, y: 10 },
      ],
    ])
    expect(piece.grainLine).toEqual({
      from: { x: 0, y: 0 },
      to: { x: 0, y: 100 },
    })
    expect(piece.grainLineLocked).toBe(true)
  })

  it('throws when the graph has no segmentPath node', () => {
    const g = graph({
      nodes: [{ id: 'a', kind: 'point', xExpr: '0', yExpr: '0' }],
    })
    expect(() => resolvePieceGraph(g, 'M')).toThrow(ParametricResolutionError)
  })
})

describe('resolvePieceGraph — generator nodes', () => {
  const skirt = (params: Record<string, string>, extra: Partial<PieceGraph> = {}): PieceGraph =>
    graph({
      parameters: [{ id: 'w', name: 'waist', expr: '700' }],
      nodes: [
        {
          id: 'gen',
          kind: 'generator',
          generatorKind: 'circleSkirt',
          params,
          options: { fullness: 'half' },
          outputPointIds: [],
        },
      ],
      ...extra,
    })

  it('runs the shape with params worked out from the parameters', () => {
    const piece = resolvePieceGraph(skirt({ waist: 'waist', length: '500', seam: '15' }), 'M')
    const direct = SHAPES.find((s) => s.kind === 'circleSkirt')!.build({ waist: 700, length: 500, fullness: 'half', seam: 15 }, 'x')
    expect(piece.points.map((p) => [p.x, p.y])).toEqual(direct.points.map((p) => [p.x, p.y]))
    expect(piece.closed).toBe(direct.closed)
    expect(piece.seamAllowance?.defaultMm).toBe(15)
    expect(piece.grainLine).toBeTruthy()
    expect(piece.cutCount).toBeGreaterThan(0)
    expect(piece.points.every((p, i) => p.id === `gen-p${i}`)).toBe(true)
  })

  it('a bigger waist parameter makes a bigger waist opening', () => {
    const small = resolvePieceGraph(skirt({ waist: 'waist', length: '500' }), 'M')
    const big = resolvePieceGraph(
      { ...skirt({ waist: 'waist', length: '500' }), parameters: [{ id: 'w', name: 'waist', expr: '900' }] },
      'M'
    )
    const span = (p: typeof small) => Math.max(...p.points.map((q) => q.x)) - Math.min(...p.points.map((q) => q.x))
    expect(span(big)).toBeGreaterThan(span(small))
  })

  it('keeps stable point ids, so overrides and notches attach to generated points', () => {
    const base = resolvePieceGraph(skirt({ waist: 'waist', length: '500' }), 'M')
    const ids = base.points.map((_, i) => `pt${i}`)
    const g = skirt({ waist: 'waist', length: '500' })
    const gen = g.nodes[0] as Extract<PieceGraph['nodes'][number], { kind: 'generator' }>
    gen.outputPointIds = ids
    g.nodes.push(
      { id: 'o', kind: 'override', targetPointId: 'pt0', dxExpr: '10', dyExpr: '-5', enabled: true },
      { id: 'n', kind: 'notch', pointId: 'pt1', tExpr: '0.5', side: 'left' }
    )
    const piece = resolvePieceGraph(g, 'M')
    expect(piece.points[0]).toMatchObject({ id: 'pt0', x: base.points[0].x + 10, y: base.points[0].y - 5 })
    expect(piece.points[1].id).toBe('pt1')
    expect(piece.notches.some((n) => n.pointId === 'pt1' && n.t === 0.5)).toBe(true)
    // A curve handle on a moved point moves with it.
    const curved = base.points.findIndex((p, i) => i > 1 && p.curve)
    if (curved >= 0) {
      g.nodes.push({ id: 'o2', kind: 'override', targetPointId: `pt${curved}`, dxExpr: '7', dyExpr: '0', enabled: true })
      const moved = resolvePieceGraph(g, 'M').points[curved]
      expect(moved.curve!.out.x).toBeCloseTo(base.points[curved].curve!.out.x + 7)
    }
  })

  it('grades: a graded parameter regenerates the shape per size', () => {
    const g = skirt(
      { waist: 'waist', length: '500' },
      {
        parameters: [{ id: 'w', name: 'waist', expr: '700', gradeRuleId: 'r' }],
        rules: [{ id: 'r', name: 'waist', dxExpr: '40 * step', dyExpr: '0' }],
      }
    )
    const ctx = { baseSize: 'M', sizes: ['S', 'M', 'L'] }
    const m = resolvePieceGraph(g, 'M', ctx)
    const l = resolvePieceGraph(g, 'L', ctx)
    const direct = SHAPES.find((s) => s.kind === 'circleSkirt')!.build({ waist: 740, length: 500, fullness: 'half', seam: 15 }, 'x')
    expect(l.points.map((p) => [p.x, p.y])).toEqual(direct.points.map((p) => [p.x, p.y]))
    expect(l.points).not.toEqual(m.points)
  })

  it('the graph\'s own boundary and seam allowance win over the generated ones', () => {
    const g = skirt({ waist: 'waist', length: '500' })
    g.nodes.push(
      { id: 'a', kind: 'point', xExpr: '0', yExpr: '0' },
      { id: 'b', kind: 'point', xExpr: '100', yExpr: '0' },
      { id: 'c', kind: 'point', xExpr: '0', yExpr: '100' },
      { id: 'bnd', kind: 'segmentPath', pointIds: ['a', 'b', 'c'], closed: true },
      { id: 'sa', kind: 'seamAllowance', defaultExpr: '8' }
    )
    const piece = resolvePieceGraph(g, 'M')
    expect(piece.points.map((p) => p.id)).toEqual(['a', 'b', 'c'])
    expect(piece.seamAllowance?.defaultMm).toBe(8)
  })

  it('every shape in the catalog resolves with its defaults', () => {
    for (const spec of SHAPES) {
      const piece = resolvePieceGraph(
        graph({ nodes: [{ id: 'g', kind: 'generator', generatorKind: spec.kind, params: {}, outputPointIds: [] }] }),
        'M'
      )
      expect(piece.points.length, spec.kind).toBeGreaterThan(2)
    }
  })

  it('a bad param formula is a clear error', () => {
    expect(() => resolvePieceGraph(skirt({ waist: 'nope + 1' }), 'M')).toThrow(/Circle skirt.*waist/)
    expect(() =>
      resolvePieceGraph(graph({ nodes: [{ id: 'g', kind: 'generator', generatorKind: 'nope' as never, params: {}, outputPointIds: [] }] }), 'M')
    ).toThrow(ParametricResolutionError)
  })
})
