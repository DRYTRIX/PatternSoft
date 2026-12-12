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
