import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../../types/visual'
import { polygonsOverlap, findOverlappingPieces } from '../collision'

function square(x0: number, y0: number, size: number) {
  return [
    { x: x0, y: y0 },
    { x: x0 + size, y: y0 },
    { x: x0 + size, y: y0 + size },
    { x: x0, y: y0 + size },
  ]
}

describe('polygonsOverlap', () => {
  it('returns true for two overlapping squares', () => {
    const a = square(0, 0, 10)
    const b = square(5, 5, 10)
    expect(polygonsOverlap(a, b)).toBe(true)
  })

  it('returns false for two disjoint squares', () => {
    const a = square(0, 0, 10)
    const b = square(20, 20, 10)
    expect(polygonsOverlap(a, b)).toBe(false)
  })

  it('returns false for two squares that only touch along a shared edge', () => {
    const a = square(0, 0, 10)
    const b = square(10, 0, 10)
    expect(polygonsOverlap(a, b)).toBe(false)
  })

  it('returns false for two squares that only touch at a shared corner', () => {
    const a = square(0, 0, 10)
    const b = square(10, 10, 10)
    expect(polygonsOverlap(a, b)).toBe(false)
  })

  it('returns true when one polygon is entirely inside another (no edge crossings)', () => {
    const outer = square(0, 0, 20)
    const inner = square(5, 5, 5)
    expect(polygonsOverlap(outer, inner)).toBe(true)
    expect(polygonsOverlap(inner, outer)).toBe(true)
  })
})

function squarePiece(id: string, x0: number, y0: number, size: number): PatternPiece {
  return {
    id,
    name: id,
    points: square(x0, y0, size).map((p, i) => ({ id: `${id}-p${i}`, x: p.x, y: p.y })),
    closed: true,
    notches: [],
  }
}

describe('findOverlappingPieces', () => {
  it('returns an empty set when nothing overlaps', () => {
    const pieces = [squarePiece('a', 0, 0, 10), squarePiece('b', 20, 0, 10)]
    expect(findOverlappingPieces(pieces).size).toBe(0)
  })

  it('flags exactly the overlapping pair, leaving a disjoint third piece out', () => {
    const pieces = [squarePiece('a', 0, 0, 10), squarePiece('b', 5, 5, 10), squarePiece('c', 100, 100, 10)]
    const overlapping = findOverlappingPieces(pieces)
    expect(overlapping).toEqual(new Set(['a', 'b']))
  })

  it('ignores open (unclosed) pieces', () => {
    const open: PatternPiece = { id: 'open', name: 'open', points: square(0, 0, 10).map((p, i) => ({ id: `o${i}`, x: p.x, y: p.y })), closed: false, notches: [] }
    const closed = squarePiece('closed', 5, 5, 10)
    expect(findOverlappingPieces([open, closed]).size).toBe(0)
  })
})
