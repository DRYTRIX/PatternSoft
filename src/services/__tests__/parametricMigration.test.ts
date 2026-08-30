/**
 * Golden-fixture correctness bar for the v1 -> parametric migration (see
 * `parametricMigration.ts`'s file header): resolving a migrated PieceGraph must deep-equal
 * today's live `applyGradingToPiece` resolution, for every size, for a representative set of
 * real-shape pieces (multi-segment boundary, darts, notches, internal paths, curve handles, an
 * arc segment, typed and legacy seam allowance, grade rules with manual overrides).
 */
import { describe, it, expect } from 'vitest'
import type { GradingTable, PatternPiece } from '../../types/visual'
import { createPointId } from '../../types/visual'
import { applyGradingToPiece, getEffectiveSeamAllowance } from '../visualEngine'
import { migratePieceToGraph } from '../parametricMigration'
import { resolvePieceGraph } from '../parametricEngine'

const SIZES = ['S', 'M', 'L', 'XL']

/**
 * Migration always normalizes seam allowance to the typed `seamAllowance` field, dropping the
 * deprecated `seamAllowanceMm`/`segmentSeamAllowances` encoding — a deliberate simplification, not
 * a fidelity loss: `getEffectiveSeamAllowance` (the one function every real consumer — rendering,
 * export, validation — goes through) already treats both encodings as equivalent. So the
 * correctness bar compares *effective* seam allowance rather than requiring byte-identical field
 * shape, and compares every other field exactly.
 */
function normalizeForComparison(piece: PatternPiece) {
  const rest: Partial<PatternPiece> = { ...piece }
  delete rest.seamAllowanceMm
  delete rest.segmentSeamAllowances
  delete rest.seamAllowance
  return { ...rest, effectiveSeamAllowance: getEffectiveSeamAllowance(piece) }
}

function checkRoundTrip(piece: PatternPiece, grading: GradingTable) {
  const graph = migratePieceToGraph(piece, grading)
  const sizeContext = { baseSize: grading.baseSize, sizes: grading.sizes }
  for (const size of grading.sizes) {
    const expected = applyGradingToPiece(piece, grading, size)
    const actual = resolvePieceGraph(graph, size, sizeContext)
    expect(normalizeForComparison(actual), `size ${size}`).toEqual(
      normalizeForComparison(expected)
    )
  }
}

describe('parametric migration golden fixtures', () => {
  it('round-trips a simple rectangle with no grading', () => {
    const [p1, p2, p3, p4] = [
      createPointId(),
      createPointId(),
      createPointId(),
      createPointId(),
    ]
    const piece: PatternPiece = {
      id: 'piece-rect',
      name: 'Rectangle',
      points: [
        { id: p1, x: 0, y: 0 },
        { id: p2, x: 100, y: 0 },
        { id: p3, x: 100, y: 80 },
        { id: p4, x: 0, y: 80 },
      ],
      closed: true,
      notches: [],
    }
    const grading: GradingTable = {
      baseSize: 'M',
      sizes: SIZES,
      deltas: {},
      rules: [],
    }
    checkRoundTrip(piece, grading)
  })

  it('round-trips curves, an arc segment, darts, notches, internal paths, and typed seam allowance', () => {
    const [p1, p2, p3, p4] = [
      createPointId(),
      createPointId(),
      createPointId(),
      createPointId(),
    ]
    const [ip1, ip2] = [createPointId(), createPointId()]
    const piece: PatternPiece = {
      id: 'piece-bodice',
      name: 'Bodice front',
      points: [
        {
          id: p1,
          x: 0,
          y: 0,
          curve: { in: { x: -2, y: -4 }, out: { x: 2, y: 4 } },
        },
        { id: p2, x: 120, y: 10 },
        { id: p3, x: 130, y: 200, arc: { radius: 40, sweep: 'ccw' } },
        { id: p4, x: 0, y: 190 },
      ],
      closed: true,
      notches: [
        { id: 'n1', pointId: p1, t: 0.5, side: 'left', type: 'v', depthMm: 4 },
        { id: 'n2', pointId: p3, t: 0.2, side: 'right' },
      ],
      darts: [
        {
          id: 'd1',
          pointId: p2,
          t: 0.5,
          widthMm: 25,
          lengthMm: 90,
          side: 'left',
        },
      ],
      internalPaths: [
        [
          { id: ip1, x: 20, y: 20 },
          {
            id: ip2,
            x: 60,
            y: 20,
            curve: { in: { x: 40, y: 15 }, out: { x: 80, y: 25 } },
          },
        ],
      ],
      seamAllowance: {
        defaultMm: 10,
        perSegment: { 0: 6 },
        cornerMode: 'round',
      },
      grainLine: { from: { x: 10, y: 10 }, to: { x: 10, y: 150 } },
      grainLineLocked: true,
      labelSize: 'M',
      cutCount: 2,
      group: 'bodice',
      appearance: { material: 'cotton', color: '#ffcc00', texture: 'diagonal' },
    }

    const grading: GradingTable = {
      baseSize: 'M',
      sizes: SIZES,
      deltas: {
        L: { [p2]: { dx: 3, dy: -1 } },
        XL: { [p2]: { dx: 6, dy: -2 } },
      },
      rules: [
        {
          id: 'r1',
          name: 'Bust grade',
          dxExpr: 'step * 10',
          dyExpr: 'step * 2',
        },
        { id: 'r2', name: 'Length grade', dxExpr: '0', dyExpr: 'step * 15' },
        { id: 'r3', name: 'Plus allowance', dxExpr: 'step * 1.5', dyExpr: '0' },
      ],
      bindings: { [p2]: ['r1'], [p3]: ['r1', 'r2'], [p4]: ['r2'] },
      seamAllowanceBindings: { 'piece-bodice': ['r3'] },
    }
    checkRoundTrip(piece, grading)
  })

  it('round-trips a piece using the deprecated seamAllowanceMm/segmentSeamAllowances fields', () => {
    const [p1, p2, p3] = [createPointId(), createPointId(), createPointId()]
    const piece: PatternPiece = {
      id: 'piece-legacy-sa',
      name: 'Legacy SA',
      points: [
        { id: p1, x: 0, y: 0 },
        { id: p2, x: 50, y: 0 },
        { id: p3, x: 25, y: 50 },
      ],
      closed: true,
      notches: [],
      seamAllowanceMm: 8,
      segmentSeamAllowances: { 0: 5, 1: 9 },
    }
    const grading: GradingTable = {
      baseSize: 'M',
      sizes: SIZES,
      deltas: {},
      rules: [
        { id: 'r1', name: 'Plus allowance', dxExpr: 'step * 2', dyExpr: '0' },
      ],
      seamAllowanceBindings: { 'piece-legacy-sa': ['r1'] },
    }
    checkRoundTrip(piece, grading)
  })

  it('round-trips a piece with a plus-size step threshold (dxExprAbove)', () => {
    const [p1] = [createPointId()]
    const piece: PatternPiece = {
      id: 'piece-threshold',
      name: 'Threshold test',
      points: [{ id: p1, x: 100, y: 0 }],
      closed: false,
      notches: [],
    }
    const grading: GradingTable = {
      baseSize: 'M',
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      deltas: {},
      rules: [
        {
          id: 'r1',
          name: 'Plus-size step',
          dxExpr: 'step * 10',
          dyExpr: '0',
          stepThreshold: 1,
          dxExprAbove: 'step * 20',
          dyExprAbove: '0',
        },
      ],
      bindings: { [p1]: ['r1'] },
    }
    checkRoundTrip(piece, grading)
  })
})
