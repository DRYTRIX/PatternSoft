import { describe, expect, it } from 'vitest'
import { STANDARD_SIZES } from '../bodyMeasurements'

describe('standard sizes', () => {
  it('label every size in EU, UK and US (UK = EU − 28, US = UK − 4)', () => {
    expect(STANDARD_SIZES.map((s) => s.id)).toEqual(['34', '36', '38', '40', '42', '44', '46', '48', '50', '52', '54'])
    for (const s of STANDARD_SIZES) {
      const eu = Number(s.id)
      expect(s.label).toBe(`EU ${eu} · UK ${eu - 28} · US ${eu - 32}`)
    }
    expect(STANDARD_SIZES.find((s) => s.id === '36')!.label).toBe('EU 36 · UK 8 · US 4')
    expect(STANDARD_SIZES.at(-1)!.label).toBe('EU 54 · UK 26 · US 22')
  })
})
