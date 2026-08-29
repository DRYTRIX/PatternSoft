import { describe, it, expect } from 'vitest'
import { evaluateMeasurementTable, getDependencies } from '../measurementTable'

describe('evaluateMeasurementTable', () => {
  it('resolves a derived measurement from named ones', () => {
    const result = evaluateMeasurementTable({
      named: { bust: 920, ease: 40 },
      derived: { bustEase: 'bust + ease' },
    })
    expect(result.bustEase).toBe(960)
  })

  it('resolves derived measurements that depend on other derived measurements', () => {
    const result = evaluateMeasurementTable({
      named: { bust: 920 },
      derived: {
        bustEase: 'bust + 40',
        armholeDepth: 'bustEase / 4',
      },
    })
    expect(result.bustEase).toBe(960)
    expect(result.armholeDepth).toBe(240)
  })

  it('leaves a formula unresolved rather than throwing when it references an unknown name', () => {
    const result = evaluateMeasurementTable({
      named: { bust: 920 },
      derived: { bogus: 'notAMeasurement * 2' },
    })
    expect(result.bogus).toBeUndefined()
    expect(result.bust).toBe(920)
  })

  it('does not use eval/new Function — a formula cannot escape the expression grammar', () => {
    const result = evaluateMeasurementTable({
      named: {},
      derived: { x: 'process' },
    })
    // "process" parses as a bare identifier, not a global lookup — unresolved, not a runtime object.
    expect(result.x).toBeUndefined()
  })
})

describe('getDependencies', () => {
  it('extracts identifier names referenced by a formula', () => {
    expect(getDependencies('bust + ease / 2')).toEqual(['bust', 'ease'])
  })

  it('deduplicates repeated names', () => {
    expect(getDependencies('bust + bust')).toEqual(['bust'])
  })
})
