import { describe, it, expect } from 'vitest'
import { generateSleeveBlock } from '../sleeveBlock'
import type { MeasurementProfile } from '../../../types/measurementProfile'
import { DEFAULT_MEASUREMENT_PROFILE } from '../../../types/measurementProfile'
import { getBounds } from '../../visualEngine'

describe('generateSleeveBlock', () => {
  const profile: MeasurementProfile = { ...DEFAULT_MEASUREMENT_PROFILE }

  it('returns a single PatternPiece', () => {
    const piece = generateSleeveBlock(profile)
    expect(piece).toBeDefined()
    expect(piece.id).toBeDefined()
    expect(piece.name).toBe('Sleeve block')
    expect(Array.isArray(piece.points)).toBe(true)
  })

  it('returns a closed piece with 4 points (trapezoid)', () => {
    const piece = generateSleeveBlock(profile)
    expect(piece.closed).toBe(true)
    expect(piece.points).toHaveLength(4)
  })

  it('has notches array', () => {
    const piece = generateSleeveBlock(profile)
    expect(piece.notches).toEqual([])
  })

  it('length (y-extent) approximates arm length from profile', () => {
    const piece = generateSleeveBlock(profile)
    const b = getBounds(piece)
    const heightMm = b.maxY - b.minY
    expect(heightMm).toBeGreaterThanOrEqual(profile.armLengthMm - 1)
    expect(heightMm).toBeLessThanOrEqual(profile.armLengthMm + 1)
  })

  it('top width (x-extent) is derived from bust', () => {
    const piece = generateSleeveBlock(profile)
    const b = getBounds(piece)
    const widthMm = b.maxX - b.minX
    const expectedTop = profile.bustMm / 4 + 30
    expect(widthMm).toBeGreaterThanOrEqual(expectedTop - 2)
    expect(widthMm).toBeLessThanOrEqual(expectedTop + 2)
  })

  it('respects custom seam allowance and name', () => {
    const piece = generateSleeveBlock(profile, {
      seamAllowanceMm: 12,
      name: 'My Sleeve',
    })
    expect(piece.seamAllowanceMm).toBe(12)
    expect(piece.name).toBe('My Sleeve')
  })

  it('uses default seam allowance when not provided', () => {
    const piece = generateSleeveBlock(profile)
    expect(piece.seamAllowanceMm).toBe(10)
  })

  it('clamps minimum dimensions for edge-case profile', () => {
    const tiny: MeasurementProfile = {
      bustMm: 50,
      waistMm: 40,
      hipMm: 50,
      heightMm: 100,
      armLengthMm: 20,
    }
    const piece = generateSleeveBlock(tiny)
    const b = getBounds(piece)
    expect(b.maxY - b.minY).toBeGreaterThanOrEqual(20)
    expect(b.maxX - b.minX).toBeGreaterThan(0)
  })
})
