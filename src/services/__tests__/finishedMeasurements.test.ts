import { describe, expect, it } from 'vitest'
import { BLOCKS, DEFAULT_BODY_MEASUREMENTS, getBlock, type BlockId } from '../blocks'
import { finishedMeasurements } from '../finishedMeasurements'

const m = DEFAULT_BODY_MEASUREMENTS as unknown as Record<string, number>
const measure = (id: BlockId, body = DEFAULT_BODY_MEASUREMENTS) =>
  Object.fromEntries(
    finishedMeasurements(id, body as unknown as Record<string, number>, getBlock(id).draft(body, { seamMm: 15, hemMm: 30 })).map((f) => [f.key, f])
  )

describe('finishedMeasurements', () => {
  it.each(BLOCKS.map((b) => b.id))('measures %s', (id) => {
    const f = measure(id)
    expect(Object.keys(f).length).toBeGreaterThan(0)
    expect(f.length?.finishedMm ?? f.outseam?.finishedMm).toBeGreaterThan(200)
    for (const x of Object.values(f)) expect(Number.isFinite(x.finishedMm)).toBe(true)
  })

  it('finds the ease the blocks are drafted with', () => {
    // The bodice block adds 6 cm at the bust, the straight skirt 4 cm at the hip.
    expect(measure('bodice').bust.finishedMm - m.bust).toBeGreaterThan(40)
    expect(measure('bodice').bust.finishedMm - m.bust).toBeLessThan(70)
    expect(measure('skirt-straight').hip.finishedMm - m.hip).toBeCloseTo(40, -1)
    // A roomy sweatshirt has far more ease than a T-shirt, and leggings have less than none.
    expect(measure('sweatshirt').bust.finishedMm).toBeGreaterThan(measure('tee').bust.finishedMm + 50)
    expect(measure('leggings').hip.finishedMm).toBeLessThan(m.hip)
  })

  it('measures lengths down the centre, and sleeves to the wrist', () => {
    expect(measure('bodice').length.finishedMm).toBeCloseTo(m.napeToWaist, -1)
    expect(measure('skirt-straight').length.finishedMm).toBeCloseTo(m.skirtLength, -1)
    expect(measure('tee-long').sleeve.finishedMm).toBeCloseTo(m.armLength, -1)
    expect(measure('trousers').outseam.finishedMm).toBeCloseTo(m.outseam, -1)
  })

  it('grows with the body', () => {
    const bigger = { ...DEFAULT_BODY_MEASUREMENTS, bust: DEFAULT_BODY_MEASUREMENTS.bust + 100, hip: DEFAULT_BODY_MEASUREMENTS.hip + 100 }
    expect(measure('tee', bigger).bust.finishedMm - measure('tee').bust.finishedMm).toBeCloseTo(100, -1)
    expect(measure('skirt-aline', bigger).hip.finishedMm - measure('skirt-aline').hip.finishedMm).toBeCloseTo(100, -1)
  })

  it('leaves out the hip of gathered, circle and wrap skirts', () => {
    for (const id of ['skirt-gathered', 'skirt-circle', 'skirt-wrap'] as BlockId[]) expect(measure(id).hip).toBeUndefined()
  })
})
