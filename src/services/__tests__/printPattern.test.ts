import { describe, expect, it } from 'vitest'
import { buildTiledPrintSvgsFromPieces } from '../printPattern'
import { getBlock, DEFAULT_BODY_MEASUREMENTS } from '../blocks'
import { createEmptyGrading } from '../visualDefaults'
import { createStandardSizedPattern } from '../blocks/sizes'

const grading = createEmptyGrading(['40'], '40')
const skirt = getBlock('skirt-aline').draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 25 })

describe('buildTiledPrintSvgsFromPieces', () => {
  it('packing never needs more pages than printing the canvas arrangement as-is', () => {
    const base = { pieces: skirt, grading, sizeName: '40', paperSize: 'Letter' as const, scalePercent: 100 }
    const asDrawn = buildTiledPrintSvgsFromPieces({ ...base, packPieces: false })
    const packed = buildTiledPrintSvgsFromPieces({ ...base, packPieces: true })
    expect(packed.svgs.length).toBeLessThanOrEqual(asDrawn.svgs.length)
  })

  it('always places the test square when packing, and names its page', () => {
    const res = buildTiledPrintSvgsFromPieces({
      pieces: skirt,
      grading,
      sizeName: '40',
      paperSize: 'A4',
      scalePercent: 100,
      includeTestSquare: true,
      units: 'cm',
    })
    expect(res.testSquarePage).toMatch(/^[A-Z]+\d+$/)
    expect(res.svgs.join('')).toContain('5 cm × 5 cm')
  })

  it('names every page and prints the pattern title on it', () => {
    const res = buildTiledPrintSvgsFromPieces({
      pieces: skirt,
      grading,
      sizeName: '40',
      paperSize: 'A4',
      scalePercent: 100,
      title: 'My skirt',
    })
    // Blank pages are left out, so there can be fewer pages than grid cells — never more.
    expect(res.pageNames.length).toBe(res.svgs.length)
    expect(res.pageNames.length).toBeLessThanOrEqual(res.rows * res.cols)
    expect(res.pageNames[0]).toBe('A1')
    expect(res.svgs[0]).toContain('My skirt')
    expect(res.svgs[0]).toContain('Page A1')
  })
})

describe('cover page', () => {
  const base = { pieces: skirt, grading, sizeName: '40', paperSize: 'A4' as const, scalePercent: 100, title: 'Skirt & co' }

  it('lists every piece with how to cut it, and the fabric needed', () => {
    const r = buildTiledPrintSvgsFromPieces(base)
    expect(r.cuttingList).toEqual([
      { name: 'Skirt front', cut: 'Cut 1 on the fold' },
      { name: 'Skirt back', cut: 'Cut 2 (a mirrored pair)' },
      { name: 'Waistband', cut: 'Cut 1 · interfacing: 1' },
    ])
    expect(r.fabric.every((f) => f.lengthMm != null && f.lengthMm > 600)).toBe(true)
    expect(r.coverSvg).toContain('Cutting list')
    expect(r.coverSvg).toContain('Skirt &amp; co')
    expect(r.coverSvg).toContain('1.5 cm')
  })

  it('says how much interfacing to buy when pieces are interfaced', () => {
    const none = skirt.map((p) => ({ ...p, interfacingCount: undefined }))
    expect(buildTiledPrintSvgsFromPieces({ ...base, pieces: none }).interfacingMm).toBeNull()
    // The drafted waistband is interfaced.
    const r = buildTiledPrintSvgsFromPieces(base)
    expect(r.interfacingMm).toBeGreaterThan(50)
    expect(r.coverSvg).toContain('Interfacing, 90 cm wide')
  })

  it('can be turned off and is not counted as a pattern page', () => {
    const withCover = buildTiledPrintSvgsFromPieces(base)
    const without = buildTiledPrintSvgsFromPieces({ ...base, includeCoverPage: false })
    expect(without.coverSvg).toBeNull()
    expect(without.svgs.length).toBe(withCover.svgs.length)
  })

  it('prints several sizes nested: one line style per size, a key on every page, fabric per size', () => {
    const { pieces, grading: g } = createStandardSizedPattern('skirt-aline')
    const base = { pieces, grading: g, sizeName: '40', paperSize: 'A4' as const, scalePercent: 100, units: 'cm' as const, title: 'Nested' }
    const one = buildTiledPrintSvgsFromPieces(base)
    const three = buildTiledPrintSvgsFromPieces({ ...base, sizeNames: ['44', '36', '40'] })
    expect(three.sizes).toEqual(['36', '40', '44'])
    expect(three.svgs.length).toBeGreaterThanOrEqual(one.svgs.length)
    // The second and third sizes' colours appear; every page carries the key and the size list.
    const all = three.svgs.join('')
    expect(all).toContain('#c0392b')
    expect(all).toContain('#1f5fbf')
    for (const svg of three.svgs) expect(svg).toContain('Sizes 36, 40, 44')
    expect(three.fabricBySize.map((f) => f.size)).toEqual(['36', '40', '44'])
    expect(three.coverSvg).toContain('Your size’s line')
    // The largest size needs at least as much fabric as the smallest.
    const len = (i: number) => three.fabricBySize[i].fabric[1].lengthMm ?? 0
    expect(len(2)).toBeGreaterThanOrEqual(len(0))
  })

  it('adds a page on taping the pages together, and one on laying out the fabric', () => {
    const res = buildTiledPrintSvgsFromPieces({ pieces: skirt, grading, sizeName: '40', paperSize: 'A4', scalePercent: 100, title: 'Taped' })
    expect(res.svgs.length).toBeGreaterThan(1)
    expect(res.assemblySvg).toContain('Putting the pages together')
    // Every piece is listed with the pages it is on.
    for (const p of skirt) expect(res.assemblySvg).toContain(p.name)
    expect(res.assemblySvg).toMatch(/A1/)
    expect(res.cuttingLayoutSvg).toContain('Laying out the fabric')
    expect(res.cuttingLayoutSvg).toContain('FOLD')
    // Turned off, or on copy-shop paper: no extra pages.
    const off = buildTiledPrintSvgsFromPieces({ pieces: skirt, grading, sizeName: '40', paperSize: 'A4', scalePercent: 100, includeAssemblyPage: false, includeCuttingLayoutPage: false })
    expect(off.assemblySvg).toBeNull()
    expect(off.cuttingLayoutSvg).toBeNull()
    const a0 = buildTiledPrintSvgsFromPieces({ pieces: skirt, grading, sizeName: '40', paperSize: 'A0', scalePercent: 100 })
    expect(a0.assemblySvg).toBeNull()
  })
})
