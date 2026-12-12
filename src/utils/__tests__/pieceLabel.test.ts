import { describe, expect, it } from 'vitest'

import { isSizeLikeName, sizeText } from '../pieceLabel'

describe('sizeText', () => {
  it('says "Size" for sizes and "For" for people', () => {
    for (const s of ['40', 'EU 38', 'UK 12', 'M', 'xl', '3XL', '10/12']) expect(isSizeLikeName(s)).toBe(true)
    for (const s of ['Me', 'Mum', 'Anna', 'Sam L']) expect(isSizeLikeName(s)).toBe(false)
    expect(sizeText('40')).toBe('Size 40')
    expect(sizeText('Me')).toBe('For Me')
  })
})

describe('cutText', () => {
  const base = { id: 'p', name: 'Facing', points: [], closed: true, notches: [] }
  it('says how to cut, interfacing included', async () => {
    const { cutText } = await import('../pieceLabel')
    const { cuttingListFor } = await import('../../services/printPattern')
    expect(cutText({ ...base, cutCount: 2 })).toBe('Cut 2')
    expect(cutText({ ...base, cutCount: 1, cutOnFold: true })).toBe('Cut 1 on fold')
    expect(cutText({ ...base, cutCount: 1, cutOnFold: true, interfacingCount: 1 })).toBe('Cut 1 on fold + 1 interfacing')
    const square = [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 10, y: 0 },
      { id: 'c', x: 10, y: 10 },
    ]
    expect(cuttingListFor([{ ...base, points: square, cutCount: 2, interfacingCount: 2 }])[0].cut).toBe('Cut 2 (a mirrored pair) · interfacing: 2')
  })
})
