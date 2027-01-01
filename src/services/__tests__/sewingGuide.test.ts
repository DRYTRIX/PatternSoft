import { describe, expect, it } from 'vitest'
import { BLOCKS, DEFAULT_BODY_MEASUREMENTS, getBlock, type BlockId } from '../blocks'
import { hasSewingGuide, sewingGuide } from '../sewingGuide'
import type { DraftSource } from '../../types/visual'

function guideFor(blockId: BlockId, extras?: Record<string, boolean>, units: 'cm' | 'in' = 'cm') {
  const options = { seamMm: 15, hemMm: 30, extras }
  const pieces = getBlock(blockId).draft(DEFAULT_BODY_MEASUREMENTS, options)
  const source: DraftSource = { blockId, options, measurementsBySize: { '40': { ...DEFAULT_BODY_MEASUREMENTS } } }
  return sewingGuide(source, '40', pieces, units)!
}

const titles = (g: ReturnType<typeof guideFor>) => g.steps.map((s) => s.title)

describe('sewingGuide', () => {
  it.each(BLOCKS.map((b) => b.id))('gives %s a complete guide', (id) => {
    expect(hasSewingGuide(id)).toBe(true)
    const g = guideFor(id)
    expect(g.steps.length).toBeGreaterThanOrEqual(5)
    expect(g.steps[0].title).toBe('Prepare the fabric')
    expect(g.steps.at(-1)!.title).toBe('Press')
    expect(titles(g).some((t) => t === 'Hem' || t === 'Attach the hem band')).toBe(true)
    expect(new Set(titles(g).filter((t) => t !== 'Hem')).size).toBe(titles(g).filter((t) => t !== 'Hem').length)
    expect(g.suggestedFabrics).toBeTruthy()
    for (const l of g.fabrics[0].lengths.slice(1)) {
      expect(l.lengthMm).toBeGreaterThan(300)
      expect(l.lengthMm).toBeLessThan(5000)
    }
    expect(g.notions[0]).toMatch(/thread/)
  })

  it('is null for patterns that were not drafted', () => {
    expect(sewingGuide(undefined, '40', [], 'cm')).toBeNull()
    expect(hasSewingGuide('my-own')).toBe(false)
  })

  it('follows the details chosen', () => {
    const plain = guideFor('skirt-straight', { zip: true, pockets: false, lining: false })
    expect(titles(plain)).toContain('Sew the zip')
    expect(titles(plain)).not.toContain('Make the lining')
    expect(plain.notions).toContain('Invisible zip, 20 cm')
    expect(plain.interfacingMm).toBeGreaterThan(0)

    const lined = guideFor('skirt-straight', { zip: true, pockets: true, lining: true })
    expect(titles(lined)).toEqual(expect.arrayContaining(['Sew the in-seam pockets', 'Make the lining']))
    expect(titles(lined).indexOf('Sew the in-seam pockets')).toBeLessThan(titles(lined).indexOf('Sew the side seams'))
    expect(lined.fabrics.map((f) => f.label)).toEqual(['Main fabric', 'Lining'])
  })

  it('sews the fly and belt loops on trousers, and lists the trouser zip', () => {
    const g = guideFor('trousers')
    expect(titles(g)).toEqual(expect.arrayContaining(['Sew the crotch seam and the fly', 'Sew the belt loops', 'Attach the waistband']))
    expect(titles(g).indexOf('Sew the belt loops')).toBeLessThan(titles(g).indexOf('Attach the waistband'))
    expect(g.notions).toContain('Trouser zip for the fly, 18 cm')
    expect(guideFor('trousers', undefined, 'in').notions).toContain('Trouser zip for the fly, 7 in')
  })

  it('counts shirt buttons from the front length', () => {
    const g = guideFor('shirt')
    const line = g.notions.find((n) => n.includes('shirt buttons'))!
    const n = Number(line.split(' ')[0])
    expect(n).toBeGreaterThanOrEqual(6)
    expect(n).toBeLessThanOrEqual(10)
  })

  it('buys rib separately for sweatshirts, and elastic for pull-on garments', () => {
    const hoodie = guideFor('hoodie')
    expect(hoodie.fabrics.map((f) => f.label)).toEqual(['Main fabric', 'Rib knit'])
    expect(hoodie.fabrics[1].lengths[0].lengthMm).toBeGreaterThan(50)
    expect(hoodie.fabrics[1].lengths[0].lengthMm).toBeLessThan(600)
    expect(titles(guideFor('hoodie'))).toContain('Sew the hood')
    expect(titles(guideFor('sweatshirt'))).toContain('Attach the neckband')
    expect(guideFor('trousers-pull-on').notions.some((n) => n.startsWith('Elastic, 2.5 cm wide: 1.0 m'))).toBe(true)
  })

  it('binds the neckline of sleeveless tops and sets in sleeves on dresses', () => {
    expect(titles(guideFor('top'))).toContain('Finish the armholes')
    expect(titles(guideFor('dress'))).toEqual(expect.arrayContaining(['Join the bodice and skirt', 'Set in the sleeves']))
    expect(guideFor('tank').notions.some((n) => n.startsWith('Bias binding'))).toBe(true)
  })
})
