import { describe, expect, it } from 'vitest'
import {
  BLOCKS,
  DEFAULT_BODY_MEASUREMENTS,
  STANDARD_SIZES,
  checkBodyMeasurements,
  draftBodice,
  draftSkirt,
  draftSleeve,
} from '..'
import { segmentLength } from '../draftKit'
import { checkBoundarySelfIntersection, checkPolylineSelfIntersection, getSeamAllowanceOffsetPolyline } from '../../visualEngine'
import { dartWedge, notchGeometry } from '../../pieceRendering'

const m = DEFAULT_BODY_MEASUREMENTS

describe('skirt block', () => {
  it('drafts front, back and waistband with markings', () => {
    const pieces = draftSkirt(m)
    expect(pieces.map((p) => p.name)).toEqual(['Skirt front', 'Skirt back', 'Waistband'])
    const [front, back] = pieces
    expect(front.cutCount).toBe(1)
    expect(back.cutCount).toBe(2)
    expect(front.seamAllowance?.perSegment?.[4]).toBe(0) // fold has no allowance
    expect(front.grainLine).toBeTruthy()
    expect(front.darts?.length).toBe(1)
  })

  it('fits the waist: waist seam (without darts) ≈ waist + ease', () => {
    const [front, back, band] = draftSkirt(m)
    const half = (p: typeof front) => segmentLength(p.points, 0) - (p.darts?.[0]?.widthMm ?? 0)
    const total = half(front) * 2 + half(back) * 2
    expect(total).toBeGreaterThan(m.waist)
    expect(total).toBeLessThan(m.waist + 40)
    // Waistband = waist seam + overlap
    expect(segmentLength(band.points, 0)).toBeCloseTo(total + 30, 0)
  })

  it('hip width includes ease', () => {
    const [front, back] = draftSkirt(m)
    const hipX = (p: typeof front) => Math.max(...p.points.map((q) => q.x)) - Math.min(...p.points.map((q) => q.x))
    const total = (hipX(front) + hipX(back)) * 2
    expect(total).toBeGreaterThanOrEqual(m.hip + 35)
    expect(total).toBeLessThanOrEqual(m.hip + 60)
  })

  it('A-line flare widens the hem', () => {
    const straight = draftSkirt(m)[0]
    const flared = draftSkirt(m, { flareMm: 80 })[0]
    expect(segmentLength(flared.points, 3)).toBeGreaterThan(segmentLength(straight.points, 3) + 60)
  })
})

describe('bodice block', () => {
  it('front and back side seams match once the bust dart is closed', () => {
    const b = draftBodice(m)
    const backSide = segmentLength(b.back.points, 3)
    const frontSide = segmentLength(b.front.points, 3)
    const sideDart = b.front.darts?.find((d) => d.pointId === b.front.points[3].id)
    expect(sideDart).toBeTruthy()
    expect(Math.abs(frontSide - sideDart!.widthMm - backSide)).toBeLessThan(12)
  })

  it('shoulder seams are close (back eased by ~8 mm)', () => {
    const b = draftBodice(m)
    const diff = segmentLength(b.back.points, 1) - segmentLength(b.front.points, 1)
    expect(diff).toBeGreaterThan(4)
    expect(diff).toBeLessThan(12)
  })

  it('armhole is a plausible length', () => {
    const b = draftBodice(m)
    const total = b.frontArmholeMm + b.backArmholeMm
    expect(total).toBeGreaterThan(380)
    expect(total).toBeLessThan(520)
  })
})

describe('sleeve block', () => {
  it('cap is solved to the armhole plus ease', () => {
    const b = draftBodice(m)
    const armhole = b.frontArmholeMm + b.backArmholeMm
    const s = draftSleeve(m, armhole, { capEaseMm: 25 })
    expect(s.capEaseMm).toBeGreaterThan(22)
    expect(s.capEaseMm).toBeLessThan(28)
  })
})

describe('every block, every standard size', () => {
  for (const size of STANDARD_SIZES) {
    for (const block of BLOCKS) {
      it(`${block.name} @ ${size.id} is clean`, () => {
        const pieces = block.draft(size.m, { seamMm: 15, hemMm: 40 })
        expect(pieces.length).toBeGreaterThan(0)
        for (const p of pieces) {
          expect(checkBoundarySelfIntersection(p)).toBe(false)
          const sa = getSeamAllowanceOffsetPolyline(p)
          // Strips cut exactly to size (belt loops) have no allowance and no separate cutting line.
          if ((p.seamAllowance?.defaultMm ?? 0) > 0) {
            expect(sa).not.toBeNull()
            // The cutting line must not cross itself (the pattern check would flag it).
            expect(checkPolylineSelfIntersection(sa!.pts, sa!.closed)).toBe(false)
          }
          for (const n of p.notches) expect(notchGeometry(p, n)).not.toBeNull()
          for (const d of p.darts ?? []) {
            const w = dartWedge(p, d)
            expect(w).not.toBeNull()
          }
          for (const pt of p.points) {
            expect(Number.isFinite(pt.x) && Number.isFinite(pt.y)).toBe(true)
          }
        }
      })
    }
  }
})

describe('measurement checks', () => {
  it('flags values that look like the wrong unit', () => {
    const w = checkBodyMeasurements({ ...m, waist: 74 })
    expect(w.some((x) => x.key === 'waist')).toBe(true)
    expect(checkBodyMeasurements(m)).toEqual([])
  })
  it('finds nothing odd in any standard size, EU 34 to 54, each bigger than the last', () => {
    expect(STANDARD_SIZES.map((s) => s.id)).toEqual(['34', '36', '38', '40', '42', '44', '46', '48', '50', '52', '54'])
    for (const [i, s] of STANDARD_SIZES.entries()) {
      expect(checkBodyMeasurements(s.m), s.id).toEqual([])
      if (i === 0) continue
      const prev = STANDARD_SIZES[i - 1].m
      for (const k of ['bust', 'highBust', 'waist', 'hip', 'neck', 'upperArm', 'wrist'] as const) {
        expect(s.m[k], `${s.id} ${k}`).toBeGreaterThan(prev[k])
      }
    }
  })
})
