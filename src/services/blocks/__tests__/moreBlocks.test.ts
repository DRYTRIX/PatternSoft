import { describe, expect, it } from 'vitest'
import { STANDARD_SIZES, getBlock, createDraftedPattern, draftCircleSkirt, draftGatheredSkirt, draftShellTop, type BlockId } from '..'
import { seamMatches, sleeveCapFit } from '../../fit/seamFit'
import { foldSegmentIndex, estimateFabricLengthMm } from '../../layout/cutting'
import { waistSeamMm } from '../../patternEdges'
import { validateForProduction } from '../../validation'
import { getBounds } from '../../visualEngine'

const m = STANDARD_SIZES.find((s) => s.id === '40')!.m
const NEW: BlockId[] = ['skirt-gathered', 'skirt-circle', 'top', 'top-sleeve', 'dress-gathered']

describe('new garments', () => {
  for (const id of NEW) {
    it(`${id}: fronts go on the fold, seams match, the pattern check is happy, it fits on 150 cm fabric`, () => {
      const { pieces, grading } = createDraftedPattern(id, '40', m, { seamMm: 15, hemMm: 30 })
      for (const p of pieces.filter((q) => q.cutOnFold)) expect(foldSegmentIndex(p)).not.toBeNull()
      for (const s of seamMatches(pieces)) expect(s.status, s.seam).not.toBe('off')
      const errors = validateForProduction(pieces, grading).issues.filter((i) => i.severity === 'error')
      expect(errors).toEqual([])
      expect(estimateFabricLengthMm(pieces, 1500)).not.toBeNull()
    })
  }

  it('all sizes draft with the same number of points (so they grade)', () => {
    for (const id of NEW) {
      const counts = STANDARD_SIZES.map((s) => getBlock(id).draft(s.m, { seamMm: 15, hemMm: 30 }).map((p) => p.points.length).join(','))
      expect(new Set(counts).size, id).toBe(1)
    }
  })

  it('gathered skirt: twice the waist, but always past the hips; the band fits the waist', () => {
    const [front, back, band] = draftGatheredSkirt(m)
    const w = (p: typeof front) => getBounds(p).maxX - getBounds(p).minX
    expect(w(front) * 2 + w(back) * 2).toBeCloseTo(Math.max(m.waist * 2, m.hip + 200), 0)
    expect(w(band)).toBeCloseTo(m.waist + 10 + 30, 0)
    const narrow = draftGatheredSkirt({ ...m, waist: 600, hip: 1400 })
    expect(w(narrow[0]) * 4).toBeGreaterThanOrEqual(1400 + 200 - 1)
  })

  it('half-circle skirt: the waist seam is the waist (+1 cm ease), the hem is narrow', () => {
    const pieces = draftCircleSkirt(m, { hemMm: 40 })
    expect(waistSeamMm(pieces.slice(0, 2))).toBeCloseTo(m.waist + 10, 0)
    expect(pieces[0].seamAllowance?.perSegment?.[2] ?? 99).toBeLessThanOrEqual(15)
  })

  it('shell top: no waist darts, the bust dart stays, the hem clears the hip', () => {
    const t = draftShellTop(m)
    expect(t.front.darts).toHaveLength(1)
    expect(t.back.darts ?? []).toHaveLength(0)
    const halfHem = (getBounds(t.front).maxX - getBounds(t.front).minX) * 2 + (getBounds(t.back).maxX - getBounds(t.back).minX) * 2
    expect(halfHem).toBeGreaterThan(m.hip + 60)
  })

  it('top with sleeves: the sleeve cap fits the top’s armhole', () => {
    const pieces = getBlock('top-sleeve').draft(m, { seamMm: 15, hemMm: 30 })
    const fit = sleeveCapFit(pieces)!
    expect(['good', 'tight', 'full']).toContain(fit.status)
  })
})
