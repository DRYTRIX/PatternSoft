import { describe, expect, it } from 'vitest'
import { cushionBackHeightMm, generateCushionCover, generateToteBag } from '../homeSewing'
import { SHAPES, finish, num } from '../catalog'
import { checkBoundarySelfIntersection, getBounds, getSeamAllowanceOffsetPolyline } from '../../visualEngine'

const size = (p: ReturnType<typeof generateToteBag>) => {
  const b = getBounds(p)
  return { w: b.maxX - b.minX, h: b.maxY - b.minY }
}

describe('tote bag', () => {
  it('boxed bottom: wider and taller by the depth, with half-depth squares cut from both bottom corners', () => {
    const p = generateToteBag({ widthMm: 380, heightMm: 400, depthMm: 100, hemMm: 40 })
    expect(size(p)).toEqual({ w: 480, h: 450 })
    expect(p.points).toHaveLength(8)
    expect(p.cutCount).toBe(2)
    expect(checkBoundarySelfIntersection(p)).toBe(false)

    // Each cut-out corner is a 50 × 50 mm square at the bottom.
    const xy = p.points.map((q) => [q.x, q.y])
    expect(xy).toContainEqual([480, 400])
    expect(xy).toContainEqual([430, 400])
    expect(xy).toContainEqual([430, 450])
    expect(xy).toContainEqual([50, 450])
    expect(xy).toContainEqual([50, 400])
    expect(xy).toContainEqual([0, 400])
    expect(Object.values(p.edgeLabels ?? {}).filter((l) => l === 'Box corner')).toHaveLength(4)
  })

  it('flat bag with no depth is a plain rectangle of the finished size', () => {
    const p = generateToteBag({ widthMm: 380, heightMm: 400, depthMm: 0, hemMm: 40 })
    expect(p.points).toHaveLength(4)
    expect(size(p)).toEqual({ w: 380, h: 400 })
  })

  it('takes the deeper hem on the top edge only', () => {
    const p = generateToteBag({ widthMm: 380, heightMm: 400, depthMm: 100, hemMm: 40, seamAllowanceMm: 10 })
    expect(p.seamAllowance?.defaultMm).toBe(10)
    expect(p.seamAllowance?.perSegment).toEqual({ 0: 40 })
    expect(getSeamAllowanceOffsetPolyline(p)).not.toBeNull()
  })
})

describe('envelope cushion cover', () => {
  const opts = { widthMm: 450, heightMm: 450, overlapMm: 100, hemMm: 30 }

  it('front is the cushion size, cut 1', () => {
    const p = generateCushionCover({ ...opts, part: 'front' })
    expect(size(p)).toEqual({ w: 450, h: 450 })
    expect(p.cutCount).toBe(1)
  })

  it('the two back pieces overlap by the chosen amount, with a hem on the opening edge', () => {
    const p = generateCushionCover({ ...opts, part: 'back' })
    const { w, h } = size(p)
    expect(w).toBe(450)
    expect(p.cutCount).toBe(2)
    // One back piece from the top edge, one from the bottom: together they cover the height
    // plus the overlap.
    expect(2 * h - 450).toBeCloseTo(100, 6)
    expect(h).toBeCloseTo(cushionBackHeightMm(450, 100), 6)
    expect(p.seamAllowance?.perSegment).toEqual({ 0: 30 })
    expect(p.edgeLabels?.[p.points[0].id]).toBe('Opening')
  })

  it.each([0, 60, 150])('overlap of %d mm', (overlapMm) => {
    const h = size(generateCushionCover({ ...opts, overlapMm, part: 'back' })).h
    expect(2 * h - opts.heightMm).toBeCloseTo(overlapMm, 6)
  })

  it('the catalog takes the cut count from the piece chosen', () => {
    const spec = SHAPES.find((s) => s.kind === 'cushionCover')!
    expect(spec.cut).toBe(0)
    for (const [part, cut] of [['front', 1], ['back', 2]] as const) {
      const built = spec.build({ ...spec.defaults, part }, spec.label)
      expect(finish(built, built.cutCount ?? 1, num(spec.defaults, 'seam')).cutCount).toBe(cut)
    }
  })
})
