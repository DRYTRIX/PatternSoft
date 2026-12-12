// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { DEFAULT_BODY_MEASUREMENTS, cupFromMeasurements, draftBodice, loadBodyProfiles, withMeasurement } from '..'
import { bodiceGeometry, DEFAULT_BODICE_OPTIONS } from '../bodiceBlock'
import { boundsOf } from '../draftKit'
import { checkBoundarySelfIntersection } from '../../visualEngine'

const m = DEFAULT_BODY_MEASUREMENTS // EU 40, B cup
const dCup = { ...m, bust: m.highBust + 4 * 25.4 } // same frame, fuller bust

describe('full bust adjustment', () => {
  it('standard sizes are B cups, so the draft is unchanged', () => {
    expect(cupFromMeasurements(m).cup).toBe('B')
    const g = bodiceGeometry(m, DEFAULT_BODICE_OPTIONS)
    expect(g.cupExtra).toBe(0)
    expect(g.frontQ - g.backQ).toBeCloseTo(20, 5)
  })

  it('a D cup keeps the back and gets a wider, longer front with deeper darts', () => {
    expect(cupFromMeasurements(dCup).cup).toBe('D')
    const b = draftBodice(m)
    const d = draftBodice(dCup)
    // Back is drafted from the frame: identical.
    expect(boundsOf(d.back).maxX).toBeCloseTo(boundsOf(b.back).maxX, 3)
    expect(d.backArmholeMm).toBeCloseTo(b.backArmholeMm, 3)
    // Front gains half the extra bust in width, and length for the cup.
    const extra = dCup.bust - m.bust
    expect(boundsOf(d.front).maxX - boundsOf(b.front).maxX).toBeCloseTo(extra / 2, 0)
    expect(boundsOf(d.front).maxY).toBeGreaterThan(boundsOf(b.front).maxY + extra / 4)
    // Deeper side bust dart.
    const sideDart = (p: typeof b.front) => Math.max(...(p.darts ?? []).map((x) => x.widthMm))
    expect(sideDart(d.front)).toBeGreaterThan(sideDart(b.front))
    expect(checkBoundarySelfIntersection(d.front)).toBe(false)
  })

  it('a bigger bust alone moves high bust along until high bust is measured', () => {
    const bigger = withMeasurement(m, 'bust', 1000)
    expect(bigger.highBust).toBe(950)
    const measured = withMeasurement({ ...m, highBust: 880 }, 'bust', 1000)
    expect(measured.highBust).toBe(880)
  })

  it('profiles saved before high bust existed get the standard difference', () => {
    localStorage.setItem('patternsoft-body-profiles:v1', JSON.stringify([{ id: 'x', name: 'Old', updatedAt: '', measurements: { ...m, bust: 1000, highBust: undefined } }]))
    expect(loadBodyProfiles()[0].measurements.highBust).toBe(950)
    localStorage.removeItem('patternsoft-body-profiles:v1')
  })
})
