/**
 * Round-trip test: export pieces to SVG, re-import, and assert geometry matches within tolerance.
 */
import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { exportSvgFromPieces } from '../export/svg'
import { svgStringToPieces } from '../svgImport'
import { createPointId } from '../../types/visual'

const TOLERANCE_MM = 0.5

function pieceWithRectangle(): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Test',
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 100, y: 0 },
      { id: createPointId(), x: 100, y: 80 },
      { id: createPointId(), x: 0, y: 80 },
    ],
    closed: true,
    notches: [],
  }
}

function pointsMatch(a: { x: number; y: number }[], b: { x: number; y: number }[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i].x - b[i].x) > TOLERANCE_MM || Math.abs(a[i].y - b[i].y) > TOLERANCE_MM) {
      return false
    }
  }
  return true
}

describe('Export round-trip', () => {
  it('SVG export and re-import preserves boundary geometry within tolerance', () => {
    const original = pieceWithRectangle()
    const svg = exportSvgFromPieces({
      title: 'Round-trip test',
      pieces: [original],
      includeSeamAllowance: false,
      includeGrainlines: false,
      includeNotches: false,
    })
    const { pieces: reimported } = svgStringToPieces(svg)
    expect(reimported.length).toBeGreaterThanOrEqual(1)
    const first = reimported[0]
    expect(first.closed).toBe(original.closed)
    const origCoords = original.points.map((p) => ({ x: p.x, y: p.y }))
    const reimpCoords = first.points.map((p) => ({ x: p.x, y: p.y }))
    const n = Math.min(origCoords.length, reimpCoords.length)
    const origSlice = origCoords.slice(0, n)
    const reimpSlice = reimpCoords.slice(0, n)
    expect(pointsMatch(origSlice, reimpSlice)).toBe(true)
    expect(first.points.length).toBeGreaterThanOrEqual(4)
  })
})
