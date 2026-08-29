import { describe, it, expect } from 'vitest'
import type { PathPoint } from '../../../types/visual'
import { createPointId } from '../../../types/visual'
import { arcCenter, arcPoints, cubicAt, flattenPoints, pointAtSegmentT } from '../flatten'

function pt(overrides: Partial<PathPoint> & { x: number; y: number }): PathPoint {
  return { id: createPointId(), ...overrides }
}

describe('cubicAt', () => {
  it('returns the start point at t=0 and end point at t=1', () => {
    const p0 = { x: 0, y: 0 }
    const p1 = { x: 10, y: 30 }
    const p2 = { x: 20, y: 30 }
    const p3 = { x: 30, y: 0 }
    expect(cubicAt(p0, p1, p2, p3, 0)).toEqual(p0)
    expect(cubicAt(p0, p1, p2, p3, 1)).toEqual(p3)
  })
})

describe('arcCenter / arcPoints', () => {
  it('finds a center equidistant (radius) from both chord endpoints', () => {
    const a = { x: 10, y: 0 }
    const b = { x: 0, y: 10 }
    const center = arcCenter(a, b, 10, 'cw')
    expect(center).not.toBeNull()
    expect(Math.hypot(a.x - center!.x, a.y - center!.y)).toBeCloseTo(10, 6)
    expect(Math.hypot(b.x - center!.x, b.y - center!.y)).toBeCloseTo(10, 6)
  })

  it('tessellates curveSegments points, all on the circle, ending exactly on b', () => {
    const a = { x: 10, y: 0 }
    const b = { x: 0, y: 10 }
    const center = arcCenter(a, b, 10, 'cw')!
    const pts = arcPoints(a, b, 10, 'cw', 8)
    expect(pts).toHaveLength(8)
    for (const p of pts) {
      expect(Math.hypot(p.x - center.x, p.y - center.y)).toBeCloseTo(10, 6)
    }
    expect(pts[pts.length - 1].x).toBeCloseTo(b.x, 6)
    expect(pts[pts.length - 1].y).toBeCloseTo(b.y, 6)
  })

  it('returns null when the chord is longer than the diameter', () => {
    const center = arcCenter({ x: 0, y: 0 }, { x: 100, y: 0 }, 1, 'cw')
    expect(center).toBeNull()
  })
})

describe('flattenPoints', () => {
  it('keeps straight-line closed pieces as their original vertices', () => {
    const points: PathPoint[] = [
      pt({ x: 0, y: 0 }),
      pt({ x: 100, y: 0 }),
      pt({ x: 100, y: 80 }),
      pt({ x: 0, y: 80 }),
    ]
    // Start vertex + one appended point per segment (4 segments in a closed
    // quad), the last of which wraps back onto the start vertex.
    const flat = flattenPoints(points, true, 12)
    expect(flat).toHaveLength(5)
    expect(flat[0]).toEqual({ x: 0, y: 0 })
    expect(flat[2]).toEqual({ x: 100, y: 80 })
    expect(flat[4]).toEqual(flat[0])
  })

  it('tessellates an arc segment into multiple points on the circle, not a single straight chord', () => {
    const a = pt({ x: 10, y: 0, arc: { radius: 10, sweep: 'cw' } })
    const b = pt({ x: 0, y: 10 })
    const center = arcCenter({ x: a.x, y: a.y }, { x: b.x, y: b.y }, 10, 'cw')!
    const flat = flattenPoints([a, b], false, 8)
    // Start point + 8 arc-tessellated points.
    expect(flat.length).toBeGreaterThan(2)
    // Every point (including interior ones) should sit on the radius-10 circle,
    // proving the segment was tessellated along the arc rather than the straight chord.
    for (const p of flat) {
      expect(Math.hypot(p.x - center.x, p.y - center.y)).toBeCloseTo(10, 6)
    }
  })

  it('tessellates a cubic bezier segment into multiple points', () => {
    const points: PathPoint[] = [
      pt({ x: 0, y: 0, curve: { in: { x: 0, y: 0 }, out: { x: 0, y: 30 } } }),
      pt({ x: 30, y: 30, curve: { in: { x: 30, y: 0 }, out: { x: 30, y: 30 } } }),
    ]
    const flat = flattenPoints(points, false, 10)
    expect(flat.length).toBeGreaterThan(2)
  })
})

describe('pointAtSegmentT', () => {
  it('matches flattenPoints for a straight line at t=0.5', () => {
    const a = pt({ x: 0, y: 0 })
    const b = pt({ x: 100, y: 0 })
    const mid = pointAtSegmentT(a, b, 0.5)
    expect(mid.x).toBeCloseTo(50, 6)
    expect(mid.y).toBeCloseTo(0, 6)
  })

  it('follows the arc, not the chord, for an arc segment', () => {
    const a = pt({ x: 10, y: 0, arc: { radius: 10, sweep: 'cw' } })
    const b = pt({ x: 0, y: 10 })
    const center = arcCenter({ x: a.x, y: a.y }, { x: b.x, y: b.y }, 10, 'cw')!
    const mid = pointAtSegmentT(a, b, 0.5)
    // On the straight chord the midpoint would be equidistant from a and b but
    // at radius ~7.07 from the arc's center; on the arc it must sit exactly on
    // the radius-10 circle around that center.
    expect(Math.hypot(mid.x - center.x, mid.y - center.y)).toBeCloseTo(10, 6)
  })
})
