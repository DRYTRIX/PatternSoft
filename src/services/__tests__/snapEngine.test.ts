import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { getSnapTarget, applySnap } from '../snapEngine'

function square(id: string, x0: number, y0: number, size: number): PatternPiece {
  return {
    id,
    name: id,
    points: [
      { id: `${id}-0`, x: x0, y: y0 },
      { id: `${id}-1`, x: x0 + size, y: y0 },
      { id: `${id}-2`, x: x0 + size, y: y0 + size },
      { id: `${id}-3`, x: x0, y: y0 + size },
    ],
    closed: true,
    notches: [],
  }
}

describe('getSnapTarget — endpoint', () => {
  it('snaps to the nearest point when the cursor is close to it', () => {
    const target = getSnapTarget({ x: 1, y: 1 }, [square('a', 0, 0, 100)], { enabledKinds: new Set(['endpoint']) })
    expect(target?.kind).toBe('endpoint')
    expect(target?.point).toEqual({ x: 0, y: 0 })
  })

  it('excludes a point id from endpoint snapping (e.g. the point being dragged)', () => {
    const pieces = [square('a', 0, 0, 100)]
    const target = getSnapTarget({ x: 1, y: 1 }, pieces, { excludePointId: 'a-0', enabledKinds: new Set(['endpoint']) })
    // Nothing else is close enough within default maxDistanceMm (12mm).
    expect(target).toBeNull()
  })

  it('returns null when nothing is within maxDistanceMm', () => {
    const target = getSnapTarget({ x: 500, y: 500 }, [square('a', 0, 0, 100)])
    expect(target).toBeNull()
  })
})

describe('getSnapTarget — midpoint', () => {
  it('snaps to a segment midpoint', () => {
    const target = getSnapTarget({ x: 50, y: 1 }, [square('a', 0, 0, 100)], { enabledKinds: new Set(['midpoint']) })
    expect(target?.kind).toBe('midpoint')
    expect(target?.point).toEqual({ x: 50, y: 0 })
  })
})

describe('getSnapTarget — perpendicular', () => {
  it('snaps to the closest point on a segment, not just its endpoints/midpoint', () => {
    // Cursor at (30, 3) is nearest the foot (30, 0) on the bottom edge —
    // not an endpoint (0,0)/(100,0) and not the midpoint (50,0).
    const target = getSnapTarget({ x: 30, y: 3 }, [square('a', 0, 0, 100)], { enabledKinds: new Set(['perpendicular']) })
    expect(target?.kind).toBe('perpendicular')
    expect(target?.point).toEqual({ x: 30, y: 0 })
  })
})

describe('getSnapTarget — intersection', () => {
  it('snaps to where two pieces cross (regression: relies on the fixed segment-intersection sign bug)', () => {
    const a = square('a', 0, 0, 100) // bottom edge is the segment (0,0)-(100,0)
    const b: PatternPiece = {
      id: 'b',
      name: 'b',
      points: [
        { id: 'b-0', x: 50, y: -50 },
        { id: 'b-1', x: 50, y: 50 },
      ],
      closed: false,
      notches: [],
    }
    const target = getSnapTarget({ x: 51, y: 1 }, [a, b], { enabledKinds: new Set(['intersection']) })
    expect(target?.kind).toBe('intersection')
    expect(target?.point.x).toBeCloseTo(50, 6)
    expect(target?.point.y).toBeCloseTo(0, 6)
  })

  it('finds no intersection for segments that do not cross', () => {
    const a = square('a', 0, 0, 100)
    const b: PatternPiece = {
      id: 'b',
      name: 'b',
      points: [
        { id: 'b-0', x: 200, y: -50 },
        { id: 'b-1', x: 200, y: 50 },
      ],
      closed: false,
      notches: [],
    }
    const target = getSnapTarget({ x: 200, y: 0 }, [a, b], { enabledKinds: new Set(['intersection']) })
    expect(target).toBeNull()
  })
})

describe('getSnapTarget — priority', () => {
  it('picks whichever enabled candidate is closest to the cursor, not a fixed kind order', () => {
    const pieces = [square('a', 0, 0, 100)]
    // Cursor very close to the corner (0,0): endpoint should win over midpoint (50,0).
    const nearCorner = getSnapTarget({ x: 2, y: 2 }, pieces, { enabledKinds: new Set(['endpoint', 'midpoint']) })
    expect(nearCorner?.kind).toBe('endpoint')

    // Cursor near the midpoint (50,0), far from any corner: midpoint should win.
    const nearMid = getSnapTarget({ x: 50, y: 2 }, pieces, { enabledKinds: new Set(['endpoint', 'midpoint']) })
    expect(nearMid?.kind).toBe('midpoint')
  })
})

describe('getSnapTarget — grid fallback', () => {
  it('snaps to the grid when no other target is within range and gridMm is set', () => {
    const target = getSnapTarget({ x: 23, y: 41 }, [], { gridMm: 10 })
    expect(target).toEqual({ point: { x: 20, y: 40 }, kind: 'grid', label: 'Grid' })
  })

  it('does not grid-snap when the rounded point is still farther than maxDistanceMm', () => {
    const target = getSnapTarget({ x: 23, y: 41 }, [], { gridMm: 10, maxDistanceMm: 1 })
    expect(target).toBeNull()
  })
})

describe('applySnap', () => {
  it('returns the snapped point when a target is found', () => {
    const result = applySnap({ x: 1, y: 1 }, [square('a', 0, 0, 100)], { enabledKinds: new Set(['endpoint']) })
    expect(result).toEqual({ x: 0, y: 0, snap: { point: { x: 0, y: 0 }, kind: 'endpoint', label: 'Endpoint' } })
  })

  it('falls back to grid-rounding the raw cursor position when nothing snaps', () => {
    const result = applySnap({ x: 500, y: 500 }, [square('a', 0, 0, 100)], { gridMm: 10 })
    expect(result.x).toBe(500)
    expect(result.y).toBe(500)
    expect(result.snap?.kind).toBe('grid')
  })

  it('returns the raw cursor position with no snap when nothing matches and there is no grid', () => {
    const result = applySnap({ x: 500, y: 500 }, [square('a', 0, 0, 100)], {})
    expect(result).toEqual({ x: 500, y: 500, snap: null })
  })
})
