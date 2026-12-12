import { describe, expect, it } from 'vitest'
import { formatLengthForInput, parseLengthToMm } from '../lengthInput'

describe('parseLengthToMm', () => {
  it('parses plain numbers in the current unit', () => {
    expect(parseLengthToMm('72', 'cm')).toBe(720)
    expect(parseLengthToMm('72,5', 'cm')).toBe(725)
    expect(parseLengthToMm('15', 'mm')).toBe(15)
  })
  it('parses sewing fractions in inches', () => {
    expect(parseLengthToMm('5/8', 'in')).toBeCloseTo(15.875)
    expect(parseLengthToMm('28 1/2', 'in')).toBeCloseTo(723.9)
    expect(parseLengthToMm('1-1/4', 'in')).toBeCloseTo(31.75)
  })
  it('honours a unit suffix over the default unit', () => {
    expect(parseLengthToMm('28"', 'cm')).toBeCloseTo(711.2)
    expect(parseLengthToMm('72cm', 'in')).toBe(720)
    expect(parseLengthToMm('720 mm', 'in')).toBe(720)
  })
  it('rejects junk', () => {
    expect(parseLengthToMm('', 'cm')).toBeNull()
    expect(parseLengthToMm('abc', 'cm')).toBeNull()
    expect(parseLengthToMm('1/0', 'in')).toBeNull()
  })
})

describe('formatLengthForInput', () => {
  it('formats inches with eighths like a tape measure', () => {
    expect(formatLengthForInput(15.875, 'in')).toBe('5/8')
    expect(formatLengthForInput(723.9, 'in')).toBe('28 1/2')
    expect(formatLengthForInput(254, 'in')).toBe('10')
  })
  it('formats cm to one decimal', () => {
    expect(formatLengthForInput(725, 'cm')).toBe('72.5')
  })
})
