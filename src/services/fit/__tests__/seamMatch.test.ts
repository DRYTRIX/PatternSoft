import { describe, expect, it } from 'vitest'
import { STANDARD_SIZES, createDraftedPattern } from '../../blocks'
import { seamMatches } from '../seamFit'
import { validateForProduction } from '../../validation'

describe('seams that sew together', () => {
  it('drafted garments match on every seam, in every size', () => {
    for (const id of ['skirt-straight', 'skirt-aline', 'bodice', 'bodice-sleeve', 'dress'] as const) {
      for (const size of STANDARD_SIZES) {
        const { pieces } = createDraftedPattern(id, size.id, size.m, { seamMm: 15, hemMm: 25 })
        const m = seamMatches(pieces)
        expect(m.length).toBeGreaterThan(0)
        expect(m.filter((x) => x.status === 'off')).toEqual([])
      }
    }
  })

  it('the dress waist seam is checked and matches (darts closed)', () => {
    const { pieces } = createDraftedPattern('dress', '40', STANDARD_SIZES[2].m, { seamMm: 15, hemMm: 25 })
    const waist = seamMatches(pieces).find((m) => m.seam === 'Waist seam')!
    expect(waist.aPieces).toEqual(['Bodice back', 'Bodice front'])
    expect(Math.abs(waist.diffMm)).toBeLessThan(1)
  })

  it('flags a side seam lengthened on one piece only', () => {
    const { pieces, grading } = createDraftedPattern('skirt-aline', '40', STANDARD_SIZES[2].m, { seamMm: 15, hemMm: 25 })
    const front = pieces[0]
    const hemY = Math.max(...front.points.map((p) => p.y))
    const longer = { ...front, points: front.points.map((p) => (p.y > hemY - 30 ? { ...p, y: p.y + 20 } : p)) }
    const changed = [longer, ...pieces.slice(1)]
    expect(seamMatches(changed).find((m) => m.seam === 'Skirt side seam')?.status).toBe('off')
    const issue = validateForProduction(changed, grading).issues.find((i) => i.code === 'seam_length_mismatch')
    expect(issue?.message).toMatch(/Skirt side seam: Skirt front is \d+ mm longer than Skirt back/)
  })
})
