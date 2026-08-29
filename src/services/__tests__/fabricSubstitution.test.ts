import { describe, it, expect } from 'vitest'
import type { Fabric } from '../fabricLibrary'
import { suggestFabricSubstitutes } from '../fabricSubstitution'

const cottonPoplin: Fabric = { id: 'a', name: 'Cotton poplin', color: '#fff', weightGsm: 110, stretch: 0, fiberContent: '100% cotton', costPerMeter: 8 }
const cottonChambray: Fabric = { id: 'b', name: 'Cotton chambray', color: '#aaf', weightGsm: 120, stretch: 0, fiberContent: '100% cotton', costPerMeter: 9 }
const polyesterSatin: Fabric = { id: 'c', name: 'Polyester satin', color: '#00a', weightGsm: 120, stretch: 0.1, fiberContent: '100% polyester', costPerMeter: 7 }
const heavyDenim: Fabric = { id: 'd', name: 'Denim', color: '#248', weightGsm: 350, stretch: 0.05, fiberContent: '100% cotton', costPerMeter: 12 }
const leather: Fabric = { id: 'e', name: 'Leather', color: '#111', weightGsm: 600, stretch: 0.02, fiberContent: 'Genuine leather', costPerMeter: 45 }

const library = [cottonPoplin, cottonChambray, polyesterSatin, heavyDenim, leather]

describe('suggestFabricSubstitutes', () => {
  it('ranks a fabric with the same fiber, weight, and cost above unrelated ones', () => {
    const results = suggestFabricSubstitutes(cottonPoplin, library)
    expect(results[0].fabric.id).toBe('b') // cottonChambray: closest on every factor
    expect(results[0].score).toBeGreaterThan(results[results.length - 1].score)
  })

  it('never includes the target fabric itself in the results', () => {
    const results = suggestFabricSubstitutes(cottonPoplin, library)
    expect(results.some((r) => r.fabric.id === cottonPoplin.id)).toBe(false)
  })

  it('ranks fabrics of very different weight/fiber (leather) lowest for a lightweight cotton', () => {
    const results = suggestFabricSubstitutes(cottonPoplin, library)
    const leatherResult = results.find((r) => r.fabric.id === 'e')!
    const chambrayResult = results.find((r) => r.fabric.id === 'b')!
    expect(leatherResult.score).toBeLessThan(chambrayResult.score)
  })

  it('gives a real reason string when weight is close', () => {
    const results = suggestFabricSubstitutes(cottonPoplin, library)
    const chambrayResult = results.find((r) => r.fabric.id === 'b')!
    expect(chambrayResult.reasons.some((r) => r.includes('weight'))).toBe(true)
    expect(chambrayResult.reasons.some((r) => r.includes('same fiber content'))).toBe(true)
  })

  it('respects maxResults', () => {
    const results = suggestFabricSubstitutes(cottonPoplin, library, { maxResults: 2 })
    expect(results).toHaveLength(2)
  })

  it('does not crash and still ranks sensibly when fabrics are missing some fields', () => {
    const sparse: Fabric = { id: 'f', name: 'Mystery fabric', color: '#000' }
    const results = suggestFabricSubstitutes(sparse, library)
    expect(results).toHaveLength(library.length)
    for (const r of results) expect(Number.isFinite(r.score)).toBe(true)
  })

  it('treats a shared fiber word (e.g. cotton in a blend) as partial, not zero, similarity', () => {
    const blend: Fabric = { id: 'g', name: 'Cotton/poly blend', color: '#fff', fiberContent: '60% cotton / 40% polyester' }
    const results = suggestFabricSubstitutes(blend, [cottonPoplin, polyesterSatin])
    // Both share one fiber word with the blend; neither should score zero on fiber similarity.
    expect(results.every((r) => r.score > 0)).toBe(true)
  })
})
