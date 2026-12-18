import { describe, expect, it } from 'vitest'
import { sizeLineStyle } from '../sizeLineStyle'

describe('sizeLineStyle', () => {
  it('gives the ten graded sizes of an EU 34–54 pattern ten different looks', () => {
    const looks = Array.from({ length: 10 }, (_, i) => JSON.stringify(sizeLineStyle(i)))
    expect(new Set(looks).size).toBe(10)
  })

  it('starts solid and keeps up to 15 sizes apart', () => {
    expect(sizeLineStyle(0)).toEqual({ color: 'var(--chart-1)', dash: '' })
    expect(sizeLineStyle(5).dash).not.toBe('')
    expect(new Set(Array.from({ length: 15 }, (_, i) => JSON.stringify(sizeLineStyle(i)))).size).toBe(15)
  })
})
