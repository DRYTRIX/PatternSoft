import { describe, expect, it } from 'vitest'
import { STANDARD_SIZES, addDraftedSizes, createDraftedPattern, redraftBaseSize, type BodyMeasurements } from '..'
import { applyGradingToPiece } from '../../visualEngine'
import type { GradingTable, PatternPiece } from '../../../types/visual'

const size = (id: string) => STANDARD_SIZES.find((s) => s.id === id)!
const opts = { seamMm: 15, hemMm: 25 }

function expectSameOutline(a: PatternPiece, b: PatternPiece, dx = 0, dy = 0) {
  expect(a.points.length).toBe(b.points.length)
  a.points.forEach((p, i) => {
    expect(p.x).toBeCloseTo(b.points[i].x + dx, 6)
    expect(p.y).toBeCloseTo(b.points[i].y + dy, 6)
    if (b.points[i].curve) {
      expect(p.curve!.in.x).toBeCloseTo(b.points[i].curve!.in.x + dx, 6)
      expect(p.curve!.out.y).toBeCloseTo(b.points[i].curve!.out.y + dy, 6)
    }
  })
}

describe('redraftBaseSize', () => {
  for (const blockId of ['skirt-straight', 'skirt-aline', 'bodice', 'bodice-sleeve', 'dress'] as const) {
    it(`${blockId}: an untouched pattern becomes exactly a fresh draft with the new numbers`, () => {
      const base = createDraftedPattern(blockId, 'Me', size('38').m, opts)
      const newM: BodyMeasurements = { ...size('38').m, waist: size('38').m.waist + 40, hip: size('38').m.hip + 30 }
      const r = redraftBaseSize(base.pieces, base.grading, newM)
      expect(r.skippedPieces).toEqual([])
      const fresh = createDraftedPattern(blockId, 'Me', newM, opts)
      r.pieces.forEach((p, i) => {
        expectSameOutline(p, fresh.pieces[i])
        expect(p.id).toBe(base.pieces[i].id) // same pieces: selection, seams and notches stay attached
        if (fresh.pieces[i].grainLine) expect(p.grainLine!.to.y).toBeCloseTo(fresh.pieces[i].grainLine!.to.y, 6)
        p.darts?.forEach((d, k) => expect(d.widthMm).toBeCloseTo(fresh.pieces[i].darts![k].widthMm, 6))
      })
      expect(r.grading.draftSource!.measurementsBySize.Me.waist).toBe(newM.waist)
    })
  }

  it('keeps hand changes: a lengthened hem and a piece moved on the sheet', () => {
    const base = createDraftedPattern('skirt-aline', 'Me', size('40').m, opts)
    const front = base.pieces[0]
    const hemY = Math.max(...front.points.map((p) => p.y))
    const edited: PatternPiece = {
      ...front,
      points: front.points.map((p) => ({ ...p, x: p.x + 100, y: (Math.abs(p.y - hemY) < 1 ? p.y + 50 : p.y) + 20 })),
    }
    const newM = { ...size('40').m, waist: size('40').m.waist + 60 }
    const r = redraftBaseSize([edited, ...base.pieces.slice(1)], base.grading, newM)
    const fresh = createDraftedPattern('skirt-aline', 'Me', newM, opts).pieces[0]
    const freshHem = Math.max(...fresh.points.map((p) => p.y))
    r.pieces[0].points.forEach((p, i) => expect(p.x).toBeCloseTo(fresh.points[i].x + 100, 6))
    expect(Math.max(...r.pieces[0].points.map((p) => p.y))).toBeCloseTo(freshHem + 50 + 20, 6)
  })

  it('leaves a piece with added points alone and names it', () => {
    const base = createDraftedPattern('skirt-aline', 'Me', size('40').m, opts)
    const edited = { ...base.pieces[1], points: [...base.pieces[1].points, { id: 'x', x: 1, y: 1 }] }
    const r = redraftBaseSize([base.pieces[0], edited, base.pieces[2]], base.grading, { ...size('40').m, waist: 800 })
    expect(r.skippedPieces).toEqual([edited.name])
    expect(r.pieces[1]).toBe(edited)
  })

  it('re-grades the other drafted sizes from the new base', () => {
    const base = createDraftedPattern('skirt-straight', '40', size('40').m, opts)
    const graded = addDraftedSizes(base.pieces, base.grading, [{ name: '44', measurements: size('44').m }])
    const newBase = { ...size('40').m, hip: size('40').m.hip + 40 }
    const r = redraftBaseSize(base.pieces, graded.grading, newBase)
    const grading: GradingTable = r.grading
    expect(grading.sizes).toEqual(['40', '44'])
    // Size 44 is still a size-44 draft in shape (its own measurements didn't change).
    const fresh44 = createDraftedPattern('skirt-straight', '44', size('44').m, opts).pieces[0]
    const g = applyGradingToPiece(r.pieces[0], grading, '44')
    const w = (pp: PatternPiece) => Math.max(...pp.points.map((p) => p.x)) - Math.min(...pp.points.map((p) => p.x))
    expect(w(g)).toBeCloseTo(w(fresh44), 6)
  })

  it('refuses a pattern that was not drafted from measurements', () => {
    const base = createDraftedPattern('skirt-aline', 'Me', size('40').m, opts)
    expect(() => redraftBaseSize(base.pieces, { ...base.grading, draftSource: undefined }, size('40').m)).toThrow()
  })
})
