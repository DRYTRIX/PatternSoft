import { describe, it, expect } from 'vitest'
import { segmentSegmentIntersect } from '../visualEngine'

// Regression coverage for a real sign bug found while adding validation.ts
// tests: the `u` parameter's numerator used (a1-b1) instead of (b1-a1),
// inconsistent with `t`'s numerator — this silently made the function miss
// genuine crossings (verified independently against the standard 2D
// segment-intersection derivation, t=(q-p)×s/(r×s), u=(q-p)×r/(r×s)). The
// identical bug was independently duplicated in snapEngine.ts's
// lineLineIntersection and fixed there too.
describe('segmentSegmentIntersect', () => {
  it('detects a simple perpendicular crossing (horizontal x vertical)', () => {
    expect(segmentSegmentIntersect({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: -5 }, { x: 5, y: 5 })).toBe(true)
  })

  it('detects a diagonal crossing (bowtie diagonals)', () => {
    expect(segmentSegmentIntersect({ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 100, y: 0 }, { x: 0, y: 100 })).toBe(true)
  })

  it('is symmetric regardless of which segment is passed first', () => {
    const a1 = { x: 0, y: 0 }, a2 = { x: 10, y: 0 }, b1 = { x: 5, y: -5 }, b2 = { x: 5, y: 5 }
    expect(segmentSegmentIntersect(a1, a2, b1, b2)).toBe(segmentSegmentIntersect(b1, b2, a1, a2))
  })

  it('returns false for segments that do not cross', () => {
    expect(segmentSegmentIntersect({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: -5 }, { x: 20, y: 5 })).toBe(false)
  })

  it('returns false for parallel non-intersecting segments', () => {
    expect(segmentSegmentIntersect({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBe(false)
  })

  it('returns false for segments that only touch at an endpoint', () => {
    expect(segmentSegmentIntersect({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 })).toBe(false)
  })
})
