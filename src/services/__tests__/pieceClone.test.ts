import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { createPointId } from '../../types/visual'
import { clonePieceWithNewIds } from '../pieceClone'

function pieceWithNotchAndDart(): PatternPiece {
  const p0 = { id: createPointId(), x: 0, y: 0 }
  const p1 = { id: createPointId(), x: 100, y: 0 }
  const p2 = { id: createPointId(), x: 100, y: 80 }
  const p3 = { id: createPointId(), x: 0, y: 80 }
  return {
    id: 'piece-1',
    name: 'Test',
    points: [p0, p1, p2, p3],
    closed: true,
    notches: [{ id: 'notch-1', pointId: p0.id, t: 0.5, side: 'left' }],
    darts: [{ id: 'dart-1', pointId: p1.id, t: 0.5, widthMm: 10, lengthMm: 30, side: 'right' }],
  }
}

describe('clonePieceWithNewIds', () => {
  it('gives the cloned piece and every point a new id', () => {
    const original = pieceWithNotchAndDart()
    const clone = clonePieceWithNewIds(original)
    expect(clone.id).not.toBe(original.id)
    for (let i = 0; i < original.points.length; i++) {
      expect(clone.points[i].id).not.toBe(original.points[i].id)
      expect(clone.points[i].x).toBe(original.points[i].x)
      expect(clone.points[i].y).toBe(original.points[i].y)
    }
  })

  it('remaps notch and dart pointId references to the new point ids, not the old ones', () => {
    const original = pieceWithNotchAndDart()
    const clone = clonePieceWithNewIds(original)
    expect(clone.notches[0].id).not.toBe(original.notches[0].id)
    expect(clone.notches[0].pointId).toBe(clone.points[0].id)
    expect(clone.notches[0].pointId).not.toBe(original.points[0].id)
    expect(clone.darts![0].pointId).toBe(clone.points[1].id)
  })

  it('does not mutate the original piece', () => {
    const original = pieceWithNotchAndDart()
    const originalPointId = original.points[0].id
    clonePieceWithNewIds(original)
    expect(original.points[0].id).toBe(originalPointId)
  })

  it('applies a name override when given', () => {
    const original = pieceWithNotchAndDart()
    const clone = clonePieceWithNewIds(original, { name: 'Renamed' })
    expect(clone.name).toBe('Renamed')
    expect(original.name).toBe('Test')
  })
})

describe('clonePieceWithNewIds: named edges', () => {
  it('remaps named edges to the new point ids', () => {
    const piece = {
      id: 'p',
      name: 'Sleeve',
      closed: true,
      notches: [],
      points: [
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: 10, y: 0 },
        { id: 'c', x: 10, y: 10 },
      ],
      namedEdges: [{ kind: 'sleeve-cap' as const, fromPointId: 'a', toPointId: 'c' }],
    }
    const clone = clonePieceWithNewIds(piece)
    expect(clone.namedEdges).toEqual([{ kind: 'sleeve-cap', fromPointId: clone.points[0].id, toPointId: clone.points[2].id }])
  })
})
