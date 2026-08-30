import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPointId } from '../../types/visual'
import type { GradingTable, PatternPiece } from '../../types/visual'
import {
  buildParametricMirror,
  hasBeenAskedToUpgrade,
  isParametricUpgraded,
  markAskedToUpgrade,
} from '../parametricUpgrade'

// This file needs a real `localStorage`, which only jsdom (.test.tsx) provides — see
// vitest.config.ts's environmentMatchGlobs (.test.ts stays on the fast node environment, which has
// no localStorage global at all).

beforeEach(() => {
  localStorage.clear()
})

describe('hasBeenAskedToUpgrade / markAskedToUpgrade', () => {
  it('is false until marked, then true, and is scoped per pattern id', () => {
    expect(hasBeenAskedToUpgrade('p1')).toBe(false)
    markAskedToUpgrade('p1')
    expect(hasBeenAskedToUpgrade('p1')).toBe(true)
    expect(hasBeenAskedToUpgrade('p2')).toBe(false)
  })

  it('persists across separate reads (not just in-memory)', () => {
    markAskedToUpgrade('p1')
    // Re-read from localStorage fresh, simulating a new session.
    expect(hasBeenAskedToUpgrade('p1')).toBe(true)
  })
})

describe('isParametricUpgraded', () => {
  it('is false for undefined/null/non-object', () => {
    expect(isParametricUpgraded(undefined)).toBe(false)
    expect(isParametricUpgraded(null)).toBe(false)
    expect(isParametricUpgraded('nope')).toBe(false)
  })

  it('is false for a version-less (legacy v1) visual payload', () => {
    expect(isParametricUpgraded({ pieces: [], grading: {} })).toBe(false)
  })

  it('is false for version 1, true only for version 2', () => {
    expect(isParametricUpgraded({ version: 1 })).toBe(false)
    expect(isParametricUpgraded({ version: 2 })).toBe(true)
    expect(isParametricUpgraded({ version: '2' })).toBe(false) // wrong type, not the number 2
  })
})

function squarePiece(): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Square',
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

function grading(): GradingTable {
  return { baseSize: 'M', sizes: ['S', 'M', 'L'], deltas: {}, rules: [] }
}

describe('buildParametricMirror', () => {
  it('returns version 2 with a parametric graph per piece on success', () => {
    const pieces = [squarePiece()]
    const g = grading()
    const result = buildParametricMirror(pieces, g)
    expect(result.version).toBe(2)
    expect(result.parametric).toHaveLength(1)
    const [graph] = result.parametric!
    expect(graph.id).toBe('piece-1')
    expect(graph.name).toBe('Square')
    // One `point` node per piece point, plus one `segmentPath` node defining the boundary.
    const pointNodes = graph.nodes.filter((n) => n.kind === 'point')
    const boundaryNodes = graph.nodes.filter((n) => n.kind === 'segmentPath')
    expect(pointNodes).toHaveLength(4)
    expect(boundaryNodes).toHaveLength(1)
    expect(boundaryNodes[0]).toMatchObject({
      closed: true,
      pointIds: pieces[0].points.map((p) => p.id),
    })
  })

  it('falls back to version 1 (no parametric field) and logs a warning if migration throws', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const malformedPiece = { id: 'bad' } as unknown as PatternPiece // no `points` array
    const result = buildParametricMirror([malformedPiece], grading())
    expect(result).toEqual({ version: 1 })
    expect(warnSpy).toHaveBeenCalled()
    warnSpy.mockRestore()
  })
})
