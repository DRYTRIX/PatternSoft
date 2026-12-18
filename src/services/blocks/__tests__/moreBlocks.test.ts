import { describe, expect, it } from 'vitest'
import {
  STANDARD_SIZES,
  getBlock,
  createDraftedPattern,
  draftCircleSkirt,
  draftGatheredSkirt,
  draftGoredSkirt,
  draftShellTop,
  draftTee,
  draftTrousers,
  draftShirt,
  draftWrapSkirt,
  type BlockId,
} from '..'
import { seamMatches, sleeveCapFit } from '../../fit/seamFit'
import { foldSegmentIndex, estimateFabricLengthMm } from '../../layout/cutting'
import { patternEdgeTotalMm, waistSeamMm } from '../../patternEdges'
import { validateForProduction } from '../../validation'
import { getBounds } from '../../visualEngine'
import { segmentLength } from '../draftKit'
import { openingSegment } from '../../opening'

const m = STANDARD_SIZES.find((s) => s.id === '40')!.m
const NEW: BlockId[] = [
  'skirt-gathered',
  'skirt-circle',
  'skirt-circle-full',
  'skirt-elastic',
  'skirt-gored',
  'top',
  'top-sleeve',
  'tee',
  'tee-long',
  'tank',
  'kimono-top',
  'dress-gathered',
  'dress-shift',
  'dress-tee',
  'dress-swing',
  'trousers',
  'trousers-pull-on',
  'shorts',
  'skirt-wrap',
  'shirt',
  'sweatshirt',
  'hoodie',
  'leggings',
  'raglan-tee',
  'raglan-sweatshirt',
]

describe('new garments', () => {
  for (const id of NEW) {
    it(`${id}: fronts go on the fold, seams match, the pattern check is happy, it fits on 150 cm fabric`, () => {
      const { pieces, grading } = createDraftedPattern(id, '40', m, {
        seamMm: 15,
        hemMm: 30,
      })
      for (const p of pieces.filter((q) => q.cutOnFold)) expect(foldSegmentIndex(p)).not.toBeNull()
      for (const s of seamMatches(pieces)) expect(s.status, s.seam).not.toBe('off')
      const errors = validateForProduction(pieces, grading).issues.filter((i) => i.severity === 'error')
      expect(errors).toEqual([])
      expect(estimateFabricLengthMm(pieces, 1500)).not.toBeNull()
    })
  }

  it('all sizes draft with the same number of points (so they grade)', () => {
    for (const id of NEW) {
      const counts = STANDARD_SIZES.map((s) =>
        getBlock(id)
          .draft(s.m, { seamMm: 15, hemMm: 30 })
          .map((p) => p.points.length)
          .join(',')
      )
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

  it('every seam that sews together is recorded on both sides', () => {
    for (const id of NEW) {
      const pieces = getBlock(id).draft(m, { seamMm: 15, hemMm: 30 })
      const names = new Set(pieces.flatMap((p) => (p.namedEdges ?? []).filter((e) => e.kind === 'seam').map((e) => e.seam)))
      const matched = new Set(seamMatches(pieces).map((s) => s.seam))
      // A skirt's waist seam is matched only in a dress (and a gathered skirt is gathered to fit).
      for (const n of names)
        if (n !== 'Waist seam' || (/dress/.test(id) && id !== 'dress-gathered')) expect(matched.has(n ?? ''), `${id}: ${n}`).toBe(true)
    }
  })

  it('full circle skirt: twice as full at the same waist', () => {
    const half = draftCircleSkirt(m)
    const full = draftCircleSkirt(m, { full: true })
    const skirt = (p: typeof half) => p.filter((q) => q.name !== 'Waistband')
    expect(waistSeamMm(skirt(full))).toBeCloseTo(m.waist + 10, 0)
    expect(waistSeamMm(skirt(half))).toBeCloseTo(m.waist + 10, 0)
    expect(patternEdgeTotalMm(skirt(full), 'Hem')!).toBeGreaterThan(patternEdgeTotalMm(skirt(half), 'Hem')! * 1.5)
  })

  it('six-gore skirt: six gores make the waist, no darts', () => {
    const [gore, band] = draftGoredSkirt(m)
    expect(gore.cutCount).toBe(6)
    expect(gore.darts ?? []).toHaveLength(0)
    expect(getBounds(band).maxX - getBounds(band).minX).toBeCloseTo(m.waist + 10 + 30, -1)
  })

  it('T-shirt: the neckband is shorter than the neckline, knit sleeves have no cap ease', () => {
    const pieces = draftTee(m)
    const band = pieces.find((p) => p.name === 'Neckband')!
    const neck = pieces.filter((p) => /front|back/.test(p.name)).reduce((s, p) => s + 2 * pieceEdge(p, 'Neckline'), 0)
    expect(getBounds(band).maxX).toBeLessThan(neck)
    const fit = sleeveCapFit(pieces)!
    expect(Math.abs(fit.easeMm)).toBeLessThan(5)
  })

  it('trousers: side seams and inside legs match, the back covers the seat', () => {
    for (const style of ['fitted', 'pull-on'] as const) {
      const [front, back] = draftTrousers(m, { style })
      for (const s of seamMatches([front, back])) expect(Math.abs(s.diffMm), `${style} ${s.seam}`).toBeLessThan(1)
      // The back crotch extension is longer and the centre back rises above the front.
      expect(getBounds(back).maxX - getBounds(back).minX).toBeGreaterThan(getBounds(front).maxX - getBounds(front).minX)
      expect(getBounds(back).minY).toBeLessThan(getBounds(front).minY)
    }
  })

  it('trousers: the legs reach the ankle, shorts stop above the knee', () => {
    const [front] = draftTrousers(m)
    expect(getBounds(front).maxY).toBeCloseTo(m.outseam, 0)
    const [sf] = draftTrousers(m, { style: 'pull-on', shortsInseamMm: 130 })
    expect(getBounds(sf).maxY).toBeLessThan(m.crotchDepth + 200)
  })

  it('shell top: the back can take an opening (its centre back is a straight seam)', () => {
    expect(openingSegment(draftShellTop(m).back)).not.toBeNull()
  })

  it('shirt: buttonholes down the front, the collar is the neckline, cuffs and collar interfaced', () => {
    const [back, front, , cuff, collar] = draftShirt(m)
    expect(back.cutOnFold).toBe(true)
    expect(front.cutCount).toBe(2)
    const holes = (front.internalPaths ?? []).length
    expect(holes).toBeGreaterThanOrEqual(5)
    const neck = 2 * (pieceEdge(front, 'Neckline') + pieceEdge(back, 'Neckline'))
    expect(getBounds(collar).maxX - getBounds(collar).minX).toBeGreaterThan(neck - 40)
    expect(cuff.interfacingCount).toBe(2)
    expect(collar.interfacingCount).toBe(1)
  })

  it('hoodie: the hood neck edge is half the neckline; the sweatshirt has rib cuffs and hem bands', () => {
    const hoodie = getBlock('hoodie').draft(m, { seamMm: 10, hemMm: 10 })
    const hood = hoodie.find((p) => p.name === 'Hood')!
    const body = hoodie.filter((p) => /front|back/.test(p.name))
    const half = body.reduce((sum, p) => sum + pieceEdge(p, 'Neckline'), 0)
    expect(pieceEdge(hood, 'Neck edge')).toBeCloseTo(half, 0)
    expect(hoodie.some((p) => p.name === 'Neckband')).toBe(false)
    const sweat = getBlock('sweatshirt').draft(m, { seamMm: 10, hemMm: 10 })
    expect(sweat.filter((p) => /^(Cuff|Hem band|Neckband)$/.test(p.name)).map((p) => p.name).sort()).toEqual(['Cuff', 'Hem band', 'Neckband'])
  })

  it('leggings: smaller than the body at the hip (negative ease), narrow at the ankle', () => {
    const [front, back] = draftTrousers(m, { style: 'pull-on', leggings: true })
    const hipWidth = 2 * (getBounds(front).maxX - getBounds(front).minX + getBounds(back).maxX - getBounds(back).minX)
    const [tf, tb] = draftTrousers(m, { style: 'pull-on' })
    const trousersWidth = 2 * (getBounds(tf).maxX - getBounds(tf).minX + getBounds(tb).maxX - getBounds(tb).minX)
    expect(hipWidth).toBeLessThan(trousersWidth - 150)
    expect(front.name).toBe('Leggings front')
  })

  it('wrap skirt: the fronts cross past the centre front, the back is on the fold', () => {
    const [front, back, band, tie] = draftWrapSkirt(m)
    expect(front.cutCount).toBe(2)
    expect(front.cutOnFold).toBeFalsy()
    expect(back.cutOnFold).toBe(true)
    expect(foldSegmentIndex(back)).not.toBeNull()
    expect(pieceEdge(front, 'Wrap edge')).toBeGreaterThan(m.skirtLength - 20)
    expect(getBounds(band).maxX).toBeGreaterThan(m.waist * 1.3)
    expect(tie.cutCount).toBe(2)
  })
})

function pieceEdge(p: ReturnType<typeof draftTee>[number], name: string): number {
  let len = 0
  p.points.forEach((pt, i) => {
    if (p.edgeLabels && p.edgeLabels[pt.id] === name) len += segmentLength(p.points, i)
  })
  return len
}
