import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../../types/visual'
import { createPointId } from '../../../types/visual'
import { exportHpglFromPieces } from '../hpgl'

function squarePiece(overrides: Partial<PatternPiece> = {}): PatternPiece {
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
    ...overrides,
  }
}

describe('exportHpglFromPieces', () => {
  it('starts with IN and ends with pen-up/pen-select-0', () => {
    const hpgl = exportHpglFromPieces({ pieces: [squarePiece()] })
    expect(hpgl.startsWith('IN;')).toBe(true)
    expect(hpgl.trim().endsWith('SP0;')).toBe(true)
  })

  it('converts mm to plotter units at 40 units/mm and closes the polyline back to the start', () => {
    const hpgl = exportHpglFromPieces({ pieces: [squarePiece()], includeSeamAllowance: false })
    // 100mm -> 4000 units, 80mm -> 3200 units. y is flipped (plotter y points up) about the
    // drawing's bottom edge, so the app's top-left (0,0) plots at (0, 3200).
    expect(hpgl).toContain('PU0,3200;')
    expect(hpgl).toContain('PD4000,3200,4000,0,0,0,0,3200;')
  })

  it('uses a distinct pen per layer (pattern, seam allowance, grainline, notch)', () => {
    const piece = squarePiece({
      seamAllowance: { defaultMm: 10 },
      grainLine: { from: { x: 10, y: 10 }, to: { x: 10, y: 70 } },
      notches: [{ id: 'n1', pointId: undefined as unknown as string, t: 0.5, side: 'left' }],
    })
    // Point the notch at a real point id (first point) after construction.
    piece.notches = [{ id: 'n1', pointId: piece.points[0].id, t: 0.5, side: 'left' }]
    const hpgl = exportHpglFromPieces({ pieces: [piece] })
    expect(hpgl).toContain('SP1;') // pattern
    expect(hpgl).toContain('SP2;') // seam allowance
    expect(hpgl).toContain('SP3;') // grainline
    expect(hpgl).toContain('SP4;') // notch
  })

  it('closes the seam-allowance polyline back to its own start, without duplicating the pattern layer\'s closing point', () => {
    const piece = squarePiece({ seamAllowance: { defaultMm: 10 } })
    const hpgl = exportHpglFromPieces({ pieces: [piece], includeGrainlines: false, includeNotches: false })
    const sp2Index = hpgl.indexOf('SP2;')
    expect(sp2Index).toBeGreaterThan(-1)
    const seamSection = hpgl.slice(sp2Index)
    // The seam-allowance offset polyline (unlike flattenPoints) does not already
    // include a duplicate closing point — this section's PD command must still
    // end on the same coordinate its PU command started on.
    const puMatch = seamSection.match(/PU(-?\d+),(-?\d+);/)
    const pdMatch = seamSection.match(/PD([^;]+);/)
    expect(puMatch).not.toBeNull()
    expect(pdMatch).not.toBeNull()
    const pdCoords = pdMatch![1].split(',')
    const lastX = pdCoords[pdCoords.length - 2]
    const lastY = pdCoords[pdCoords.length - 1]
    expect([lastX, lastY]).toEqual([puMatch![1], puMatch![2]])
    // And it must not contain two consecutive identical coordinate pairs
    // (the double-close bug this test guards against).
    for (let i = 0; i + 3 < pdCoords.length; i += 2) {
      const same = pdCoords[i] === pdCoords[i + 2] && pdCoords[i + 1] === pdCoords[i + 3]
      expect(same).toBe(false)
    }
  })

  it('omits seam allowance, grainline, and notch commands when disabled', () => {
    const piece = squarePiece({
      seamAllowance: { defaultMm: 10 },
      grainLine: { from: { x: 10, y: 10 }, to: { x: 10, y: 70 } },
    })
    const hpgl = exportHpglFromPieces({
      pieces: [piece],
      includeSeamAllowance: false,
      includeGrainlines: false,
      includeNotches: false,
    })
    expect(hpgl).not.toContain('SP2;')
    expect(hpgl).not.toContain('SP3;')
    expect(hpgl).not.toContain('SP4;')
  })

  it('produces no polyline commands for a piece with fewer than 2 points', () => {
    const piece = squarePiece({ points: [{ id: createPointId(), x: 0, y: 0 }] })
    const hpgl = exportHpglFromPieces({ pieces: [piece] })
    expect(hpgl).not.toContain('SP1;')
  })
})
