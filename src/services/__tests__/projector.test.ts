// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  calibratedPxPerMm,
  calibrationSquareMm,
  DEFAULT_PX_PER_MM,
  loadProjectorSettings,
  projectorFilter,
  saveProjectorSettings,
} from '../projector'

describe('projector calibration', () => {
  beforeEach(() => localStorage.clear())

  it('scales so the square measures what it should', () => {
    // Shown 100 mm, measured 125 mm on the table: everything is 25% too big.
    expect(calibratedPxPerMm(4, 100, 125)).toBeCloseTo(3.2)
    expect(calibratedPxPerMm(4, 100, 80)).toBeCloseTo(5)
  })

  it('ignores measurements that cannot be right', () => {
    expect(calibratedPxPerMm(4, 100, 0)).toBeNull()
    expect(calibratedPxPerMm(4, 100, Number.NaN)).toBeNull()
    expect(calibratedPxPerMm(4, 100, 1000)).toBeNull()
    expect(calibratedPxPerMm(4, 100, 10)).toBeNull()
  })

  it('uses a 4 inch square for inch users', () => {
    expect(calibrationSquareMm('in')).toBeCloseTo(101.6)
    expect(calibrationSquareMm('cm')).toBe(100)
  })

  it('remembers the calibration, and recovers from bad storage', () => {
    expect(loadProjectorSettings()).toMatchObject({ pxPerMm: DEFAULT_PX_PER_MM, calibrated: false })
    saveProjectorSettings({ ...loadProjectorSettings(), pxPerMm: 2.5, calibrated: true, color: 'yellow' })
    expect(loadProjectorSettings()).toMatchObject({ pxPerMm: 2.5, calibrated: true, color: 'yellow' })
    localStorage.setItem('patternsoft-projector:v1', '{"pxPerMm": -3}')
    expect(loadProjectorSettings().pxPerMm).toBe(DEFAULT_PX_PER_MM)
    localStorage.setItem('patternsoft-projector:v1', 'not json')
    expect(loadProjectorSettings().calibrated).toBe(false)
  })

  it('inverts the lines to light on black', () => {
    expect(projectorFilter('white')).toBe('invert(1)')
    expect(projectorFilter('yellow')).toContain('invert(1)')
  })
})
