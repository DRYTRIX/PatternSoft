import { describe, expect, it } from 'vitest'
import { STANDARD_SIZES, createDraftedPattern } from '../blocks'
import { necklineMm, waistSeamMm } from '../patternEdges'

const m = STANDARD_SIZES.find((s) => s.id === '40')!.m

describe('pattern edge totals', () => {
  it('a skirt waist seam comes out at the waist measurement plus the block ease', () => {
    const { pieces } = createDraftedPattern('skirt-straight', '40', m, { seamMm: 15, hemMm: 30 })
    const waist = waistSeamMm(pieces)!
    // Darts closed, all four quarters counted: close to the body waist (blocks add a little ease).
    expect(waist).toBeGreaterThan(m.waist - 5)
    expect(waist).toBeLessThan(m.waist + 40)
  })

  it('the neckline of a bodice counts front (on fold) and both backs', () => {
    const { pieces } = createDraftedPattern('bodice', '40', m, { seamMm: 15, hemMm: 30 })
    const neck = necklineMm(pieces)!
    expect(neck).toBeGreaterThan(m.neck * 0.9)
    expect(neck).toBeLessThan(m.neck * 1.4)
  })

  it('is null when the pattern has no named edges', () => {
    expect(waistSeamMm([])).toBeNull()
  })
})

describe('grading a band to the waist', () => {
  it('the waistband grows with the waist in a bigger size', async () => {
    const { addDraftedSizes } = await import('../blocks/sizes')
    const { gradeBandToEdge } = await import('../patternEdges')
    const { generateWaistband } = await import('../generators/waistband')
    const { applyGradingToPiece, getBounds } = await import('../visualEngine')
    const m44 = STANDARD_SIZES.find((s) => s.id === '44')!.m
    const base = createDraftedPattern('skirt-straight', '40', m, { seamMm: 15, hemMm: 30 })
    const { grading } = addDraftedSizes(base.pieces, base.grading, [{ name: '44', measurements: m44 }])
    // (The drafted waistband's edges are named "Waist edge", so only the skirt counts.)
    const w40 = waistSeamMm(base.pieces)!
    const w44 = waistSeamMm(base.pieces.map((p) => applyGradingToPiece(p, grading, '44')))!
    expect(w44).toBeGreaterThan(w40 + 20)
    const band = generateWaistband({ lengthMm: w40 + 30, widthMm: 80 })
    const g = gradeBandToEdge(band, base.pieces, grading, 'waist')
    const big = applyGradingToPiece(band, g, '44')
    const len = (p: typeof band) => getBounds(p).maxX - getBounds(p).minX
    expect(len(big)).toBeCloseTo(w44 + 30, 0)
    // The fold line follows.
    expect(big.internalPaths![0][1].x).toBeCloseTo(w44 + 30, 0)
  })
})

describe('bands follow new measurements', () => {
  it('a waistband sized to the waist lengthens with it', async () => {
    const { redraftBaseSize } = await import('../blocks/sizes')
    const { followBands } = await import('../patternEdges')
    const { generateWaistband } = await import('../generators/waistband')
    const { getBounds } = await import('../visualEngine')
    const { pieces, grading } = createDraftedPattern('skirt-straight', '40', m, { seamMm: 15, hemMm: 30 })
    const w0 = waistSeamMm(pieces)!
    const band = { ...generateWaistband({ lengthMm: w0 + 30, widthMm: 80 }), sizedTo: 'waist' as const }
    const all = [...pieces, band]
    const r = redraftBaseSize(all, grading, { ...m, waist: m.waist + 60 })
    const w1 = waistSeamMm(r.pieces.filter((p) => p !== band))!
    const f = followBands(all, r.pieces, r.grading)
    const after = f.pieces.find((p) => p.id === band.id)!
    expect(f.followed).toHaveLength(1)
    expect(getBounds(after).maxX - getBounds(after).minX).toBeCloseTo(w1 + 30, 0)
  })
})
