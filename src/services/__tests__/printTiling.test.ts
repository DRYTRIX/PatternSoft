import { describe, expect, it } from 'vitest'
import { computeTileGrid, correctedScalePercent, findFreeSpotOnFirstPage, pageName, tileOrigin } from '../printTiling'

const A4 = { w: 210, h: 297 }

describe('computeTileGrid', () => {
  it('fits small content on one page', () => {
    const g = computeTileGrid({ contentWmm: 150, contentHmm: 200, paper: A4, marginMm: 10, overlapMm: 0 })
    expect(g.rows).toBe(1)
    expect(g.cols).toBe(1)
  })

  it('covers every millimetre of content, with real overlap between neighbours', () => {
    const contentW = 700
    const contentH = 900
    const g = computeTileGrid({ contentWmm: contentW, contentHmm: contentH, paper: A4, marginMm: 10, overlapMm: 15 })
    // The last page's region must reach the content's far edge.
    const last = tileOrigin(g, g.rows - 1, g.cols - 1)
    expect(last.x + g.usableW).toBeGreaterThanOrEqual(contentW)
    expect(last.y + g.usableH).toBeGreaterThanOrEqual(contentH)
    // …and no page is wasted: the page before the last doesn't already reach it.
    expect(tileOrigin(g, 0, g.cols - 2).x + g.usableW).toBeLessThan(contentW)
    // Neighbouring pages share exactly the overlap.
    const a = tileOrigin(g, 0, 0)
    const b = tileOrigin(g, 0, 1)
    expect(a.x + g.usableW - b.x).toBeCloseTo(15)
  })

  it('keeps content out of the unprintable margin', () => {
    const g = computeTileGrid({ contentWmm: 400, contentHmm: 400, paper: A4, marginMm: 12, overlapMm: 0 })
    expect(g.usableW).toBe(210 - 24)
    expect(g.usableH).toBe(297 - 24)
  })
})

describe('pageName', () => {
  it('names pages like a spreadsheet', () => {
    expect(pageName(0, 0)).toBe('A1')
    expect(pageName(1, 2)).toBe('B3')
    expect(pageName(25, 0)).toBe('Z1')
    expect(pageName(26, 0)).toBe('AA1')
  })
})

describe('findFreeSpotOnFirstPage', () => {
  const g = computeTileGrid({ contentWmm: 600, contentHmm: 600, paper: A4, marginMm: 10, overlapMm: 0 })

  it('finds a spot that avoids the pattern pieces', () => {
    // A piece covering the left half of page A1.
    const piece = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 600 },
      { x: 0, y: 600 },
    ]
    const spot = findFreeSpotOnFirstPage({ grid: g, obstacles: [piece], boxW: 50, boxH: 60 })
    expect(spot).not.toBeNull()
    expect(spot!.x).toBeGreaterThanOrEqual(100)
    expect(spot!.x + 50).toBeLessThanOrEqual(g.usableW)
  })

  it('returns null when page A1 is completely covered', () => {
    const piece = [
      { x: -5, y: -5 },
      { x: 700, y: -5 },
      { x: 700, y: 700 },
      { x: -5, y: 700 },
    ]
    expect(findFreeSpotOnFirstPage({ grid: g, obstacles: [piece], boxW: 50, boxH: 60 })).toBeNull()
  })
})

describe('tilesWithContent', () => {
  it('leaves out pages nothing touches', async () => {
    const { tilesWithContent } = await import('../printTiling')
    const g = computeTileGrid({ contentWmm: 400, contentHmm: 400, paper: { w: 210, h: 297 }, marginMm: 10, overlapMm: 0 })
    // An L-shaped layout: a tall strip on the left and a wide strip along the top.
    const tall = [{ x: 5, y: 5 }, { x: 60, y: 5 }, { x: 60, y: 390 }, { x: 5, y: 390 }]
    const wide = [{ x: 5, y: 5 }, { x: 390, y: 5 }, { x: 390, y: 50 }, { x: 5, y: 50 }]
    const used = tilesWithContent(g, [tall, wide])
    expect(used.length).toBe(g.rows * g.cols)
    // Bottom-right page is empty.
    expect(used[used.length - 1]).toBe(false)
    expect(used[0]).toBe(true)
  })
})

describe('correctedScalePercent', () => {
  it('makes up for a printer that prints small or big', () => {
    // The 5 cm square came out 4.9 cm: print 2% bigger.
    expect(correctedScalePercent(100, 50, 49)).toBe(102)
    expect(correctedScalePercent(100, 50, 51)).toBe(98)
    // A correction already in place is corrected again, not replaced.
    expect(correctedScalePercent(102, 50, 50.5)).toBe(101)
  })

  it('refuses measurements that are not a printer error', () => {
    expect(correctedScalePercent(100, 50, 0)).toBeNull()
    expect(correctedScalePercent(100, 50, Number.NaN)).toBeNull()
    expect(correctedScalePercent(100, 50, 35)).toBeNull() // fit to page
    expect(correctedScalePercent(100, 50, 500)).toBeNull() // mm typed as cm
  })
})
