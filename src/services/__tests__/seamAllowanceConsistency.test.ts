import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { getEffectiveSeamAllowance, pieceToSvgString } from '../visualEngine'

function square(overrides: Partial<PatternPiece> = {}): PatternPiece {
  return {
    id: 'p1',
    name: 'Square',
    closed: true,
    notches: [],
    points: [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 100, y: 0 },
      { id: 'c', x: 100, y: 100 },
      { id: 'd', x: 0, y: 100 },
    ],
    ...overrides,
  }
}

describe('getEffectiveSeamAllowance', () => {
  it('reads the typed seamAllowance field when set, ignoring the deprecated one', () => {
    const piece = square({ seamAllowanceMm: 5, seamAllowance: { defaultMm: 15, perSegment: { 2: 20 } } })
    const effective = getEffectiveSeamAllowance(piece)
    expect(effective.defaultMm).toBe(15)
    expect(effective.perSegment).toEqual({ 2: 20 })
  })

  it('falls back to the deprecated fields when no typed seamAllowance is set', () => {
    const piece = square({ seamAllowanceMm: 8, segmentSeamAllowances: { 1: 12 } })
    const effective = getEffectiveSeamAllowance(piece)
    expect(effective.defaultMm).toBe(8)
    expect(effective.perSegment).toEqual({ 1: 12 })
  })
})

describe('pieceToSvgString', () => {
  // Regression test: this used to read piece.seamAllowanceMm directly, so a piece edited
  // only through the typed seamAllowance field (e.g. via PropertiesPanelContent's controls)
  // would silently render with no seam-allowance outline in its thumbnail.
  it('renders the seam allowance outline from the typed field alone', () => {
    const piece = square({ seamAllowance: { defaultMm: 10 } })
    const svg = pieceToSvgString(piece)
    expect(svg).toContain('#DC2626')
  })

  it('renders no seam allowance outline when neither field is set', () => {
    const piece = square()
    const svg = pieceToSvgString(piece)
    expect(svg).not.toContain('#DC2626')
  })
})
