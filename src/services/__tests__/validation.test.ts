import { describe, it, expect } from 'vitest'
import type { GradingTable, PatternPiece } from '../../types/visual'
import { createPointId } from '../../types/visual'
import { validateForProduction } from '../validation'

function baseGrading(overrides: Partial<GradingTable> = {}): GradingTable {
  return { baseSize: 'M', sizes: ['M'], deltas: {}, ...overrides }
}

function cleanSquare(overrides: Partial<PatternPiece> = {}): PatternPiece {
  return {
    id: 'p1',
    name: 'Front',
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 100, y: 0 },
      { id: createPointId(), x: 100, y: 80 },
      { id: createPointId(), x: 0, y: 80 },
    ],
    closed: true,
    notches: [],
    grainLine: { from: { x: 50, y: 10 }, to: { x: 50, y: 70 } },
    ...overrides,
  }
}

function issueCodes(pieces: PatternPiece[], grading: GradingTable = baseGrading()): string[] {
  return validateForProduction(pieces, grading).issues.map((i) => i.code)
}

describe('validateForProduction', () => {
  it('reports no_pieces for an empty pattern', () => {
    const result = validateForProduction([], baseGrading())
    expect(result.valid).toBe(false)
    expect(result.issues.map((i) => i.code)).toContain('no_pieces')
  })

  it('is valid with no issues for a well-formed, closed, single piece with a grainline', () => {
    const result = validateForProduction([cleanSquare()], baseGrading())
    expect(result.valid).toBe(true)
    expect(result.issues).toEqual([])
  })

  it('flags an open boundary as an error', () => {
    const piece = cleanSquare({ closed: false })
    const codes = issueCodes([piece])
    expect(codes).toContain('open_boundary')
    expect(validateForProduction([piece], baseGrading()).valid).toBe(false)
  })

  it('flags duplicate piece names as a warning (does not fail validity by itself)', () => {
    const a = cleanSquare({ id: 'a', name: 'Front' })
    const b = cleanSquare({ id: 'b', name: 'Front' })
    const result = validateForProduction([a, b], baseGrading())
    expect(result.issues.map((i) => i.code)).toContain('duplicate_piece_names')
    const dup = result.issues.find((i) => i.code === 'duplicate_piece_names')!
    expect(dup.severity).toBe('warning')
  })

  it('flags a self-intersecting boundary as an error', () => {
    // Bowtie: edges cross in the middle.
    const bowtie = cleanSquare({
      points: [
        { id: 'p0', x: 0, y: 0 },
        { id: 'p1', x: 100, y: 100 },
        { id: 'p2', x: 100, y: 0 },
        { id: 'p3', x: 0, y: 100 },
      ],
    })
    const codes = issueCodes([bowtie])
    expect(codes).toContain('self_intersection')
  })

  it('flags a zero-length segment (duplicate consecutive points)', () => {
    const piece = cleanSquare({
      points: [
        { id: 'p0', x: 0, y: 0 },
        { id: 'p1', x: 0, y: 0 }, // duplicate of p0 -> zero-length segment 0
        { id: 'p2', x: 100, y: 0 },
        { id: 'p3', x: 100, y: 80 },
      ],
    })
    const codes = issueCodes([piece])
    expect(codes).toContain('zero_length_segment')
  })

  it('flags duplicate notches at the same position', () => {
    const piece = cleanSquare({
      notches: [
        { id: 'n1', pointId: 'p0', t: 0.5, side: 'left' },
        { id: 'n2', pointId: 'p0', t: 0.5, side: 'left' },
      ],
      points: [
        { id: 'p0', x: 0, y: 0 },
        { id: 'p1', x: 100, y: 0 },
        { id: 'p2', x: 100, y: 80 },
        { id: 'p3', x: 0, y: 80 },
      ],
    })
    const codes = issueCodes([piece])
    expect(codes).toContain('duplicate_notches')
  })

  it('flags a missing grainline as a warning', () => {
    const piece = cleanSquare({ grainLine: null })
    const result = validateForProduction([piece], baseGrading())
    expect(result.issues.map((i) => i.code)).toContain('missing_grainline')
    const issue = result.issues.find((i) => i.code === 'missing_grainline')!
    expect(issue.severity).toBe('warning')
  })

  it('flags a grade rule reference to a nonexistent rule as an error', () => {
    const piece = cleanSquare()
    const pointId = piece.points[0].id
    const grading = baseGrading({
      sizes: ['M', 'L'],
      rules: [],
      bindings: { [pointId]: ['does-not-exist'] },
    })
    const result = validateForProduction([piece], grading)
    expect(result.valid).toBe(false)
    const issue = result.issues.find((i) => i.code === 'invalid_grade_rule_ref')
    expect(issue).toBeDefined()
    expect(issue!.targetId).toBe(pointId)
  })

  it('flags a seam allowance that self-intersects at a narrow, deep notch', () => {
    // A narrow V-notch (10mm wide at the opening, 80mm deep) with a round-
    // cornered seam allowance offset: rounding the reflex corner at the
    // notch's tip makes the two offset walls of the notch cross each other
    // even at a modest seam allowance, which the miter join for this same
    // geometry does not (it extends the point instead of rounding it) — so
    // this specifically exercises the round-corner offset path.
    const notched = cleanSquare({
      points: [
        { id: createPointId(), x: 0, y: 0 },
        { id: createPointId(), x: 100, y: 0 },
        { id: createPointId(), x: 100, y: 100 },
        { id: createPointId(), x: 55, y: 100 },
        { id: createPointId(), x: 50, y: 20 },
        { id: createPointId(), x: 45, y: 100 },
        { id: createPointId(), x: 0, y: 100 },
      ],
      seamAllowance: { defaultMm: 5, cornerMode: 'round' },
    })
    const codes = issueCodes([notched])
    expect(codes).toContain('seam_allowance_collapse')
  })

  it('flags self-intersection introduced by grading at a non-base size', () => {
    const piece = cleanSquare({
      points: [
        { id: 'g0', x: 0, y: 0 },
        { id: 'g1', x: 100, y: 0 },
        { id: 'g2', x: 100, y: 80 },
        { id: 'g3', x: 0, y: 80 },
      ],
    })
    // At the base size this is a clean rectangle. At size L, g1 is dragged
    // past g0 to the opposite side (x: 100 -> -100), which crosses edge
    // g1-g2 over edge g3-g0 — a real, non-adjacent edge crossing (a bowtie),
    // not present at the base size.
    const grading = baseGrading({
      sizes: ['M', 'L'],
      deltas: { L: { g1: { dx: -200, dy: 0 } } },
    })
    const result = validateForProduction([piece], grading)
    expect(result.issues.map((i) => i.code)).toContain('self_intersection_after_grading')
  })
})
