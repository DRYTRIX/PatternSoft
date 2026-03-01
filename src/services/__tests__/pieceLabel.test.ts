/**
 * Tests for piece label formatting and export.
 */
import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { formatPieceLabel } from '../../utils/pieceLabel'
import { exportSvgFromPieces } from '../export/svg'
import { createPointId } from '../../types/visual'

function minimalPiece(overrides: Partial<PatternPiece> = {}): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Front',
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 100, y: 0 },
      { id: createPointId(), x: 100, y: 80 },
      { id: createPointId(), x: 0, y: 80 },
    ],
    closed: true,
    notches: [],
    ...overrides,
  }
}

describe('formatPieceLabel', () => {
  it('returns name only when no labelSize or cutCount', () => {
    expect(formatPieceLabel(minimalPiece())).toBe('Front')
  })

  it('returns name and size when labelSize is set', () => {
    expect(formatPieceLabel(minimalPiece({ labelSize: 'M' }))).toBe('Front · M')
    expect(formatPieceLabel(minimalPiece({ name: 'Back', labelSize: '38' }))).toBe('Back · 38')
  })

  it('returns name and cut count when cutCount is set', () => {
    expect(formatPieceLabel(minimalPiece({ cutCount: 2 }))).toBe('Front · Cut 2')
    expect(formatPieceLabel(minimalPiece({ cutCount: 1 }))).toBe('Front · Cut 1')
  })

  it('returns name, size, and cut count when all set', () => {
    expect(formatPieceLabel(minimalPiece({ labelSize: 'M', cutCount: 2 }))).toBe('Front · M · Cut 2')
  })

  it('ignores cutCount when 0 or invalid', () => {
    expect(formatPieceLabel(minimalPiece({ cutCount: 0 }))).toBe('Front')
    expect(formatPieceLabel(minimalPiece({ labelSize: 'S', cutCount: 0 }))).toBe('Front · S')
  })

  it('uses "Piece" when name is empty', () => {
    expect(formatPieceLabel(minimalPiece({ name: '' }))).toBe('Piece')
    expect(formatPieceLabel(minimalPiece({ name: '   ', labelSize: 'M' }))).toBe('Piece · M')
  })

  it('trims labelSize', () => {
    expect(formatPieceLabel(minimalPiece({ labelSize: '  M  ' }))).toBe('Front · M')
  })
})

describe('Piece label export', () => {
  it('SVG export includes formatted piece label when includePieceLabels is true', () => {
    const piece = minimalPiece({ name: 'Sleeve', labelSize: 'L', cutCount: 2 })
    const svg = exportSvgFromPieces({
      title: 'Label test',
      pieces: [piece],
      includeSeamAllowance: false,
      includeGrainlines: false,
      includeNotches: false,
      includePieceLabels: true,
    })
    expect(svg).toContain('Sleeve · L · Cut 2')
  })

  it('SVG export uses name only when no size or cut count', () => {
    const piece = minimalPiece({ name: 'Front' })
    const svg = exportSvgFromPieces({
      title: 'Label test',
      pieces: [piece],
      includeSeamAllowance: false,
      includeGrainlines: false,
      includeNotches: false,
      includePieceLabels: true,
    })
    expect(svg).toContain('Front')
    expect(svg).not.toContain('Cut ')
  })

  it('SVG export omits piece label text when includePieceLabels is false', () => {
    const piece = minimalPiece({ name: 'Front', labelSize: 'M', cutCount: 2 })
    const svg = exportSvgFromPieces({
      title: 'Label test',
      pieces: [piece],
      includeSeamAllowance: false,
      includeGrainlines: false,
      includeNotches: false,
      includePieceLabels: false,
    })
    expect(svg).not.toContain('Front · M · Cut 2')
  })
})
