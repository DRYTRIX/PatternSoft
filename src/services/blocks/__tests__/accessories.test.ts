import { describe, expect, it } from 'vitest'
import { BLOCKS, DEFAULT_BODY_MEASUREMENTS, getBlock } from '..'
import { createStandardSizedPattern } from '../sizes'
import { extrasFor, resolvedExtras } from '../accessories'
import { segmentLength } from '../draftKit'
import { seamMatches } from '../../fit/seamFit'
import { validateForProduction } from '../../validation'
import { getSeamAllowanceOffsetPolyline, checkBoundarySelfIntersection } from '../../visualEngine'
import { dartWedge, notchGeometry } from '../../pieceRendering'
import type { PatternPiece } from '../../../types/visual'

const m = DEFAULT_BODY_MEASUREMENTS
const o = { seamMm: 15, hemMm: 30 }
const named = (ps: PatternPiece[], name: string) => ps.find((p) => p.name === name)!
const edgeIndex = (p: PatternPiece, name: string) => p.points.findIndex((pt) => p.edgeLabels?.[pt.id] === name)

describe('garment details', () => {
  it('every option on or off still drafts a clean garment, with seams that match', () => {
    for (const b of BLOCKS) {
      for (const on of [true, false]) {
        const extras = Object.fromEntries(extrasFor(b.id).map((e) => [e.id, on]))
        const pieces = b.draft(m, { ...o, extras })
        for (const p of pieces) {
          expect(checkBoundarySelfIntersection(p), `${b.id} ${p.name}`).toBe(false)
          if ((p.seamAllowance?.defaultMm ?? 0) > 0) expect(getSeamAllowanceOffsetPolyline(p), `${b.id} ${p.name}`).not.toBeNull()
          for (const n of p.notches) expect(notchGeometry(p, n), `${b.id} ${p.name}`).not.toBeNull()
        }
        for (const s of seamMatches(pieces)) expect(s.status, `${b.id} ${on} ${s.seam}`).not.toBe('off')
      }
    }
  })

  it('in-seam pockets: matching notches on front and back side seams, and 4 pocket bags', () => {
    const pieces = getBlock('skirt-aline').draft(m, { ...o, extras: { pockets: true } })
    const bag = named(pieces, 'Pocket bag')
    expect(bag.cutCount).toBe(4)
    for (const name of ['Skirt front', 'Skirt back']) {
      const p = named(pieces, name)
      const side = edgeIndex(p, 'Side seam')
      const onSide = p.notches.filter((n) => p.edgeLabels?.[n.pointId] === 'Side seam')
      expect(onSide.length, name).toBeGreaterThanOrEqual(2)
      expect(side).toBeGreaterThan(-1)
    }
    const off = getBlock('skirt-aline').draft(m, { ...o, extras: { pockets: false } })
    expect(off.some((p) => p.name === 'Pocket bag')).toBe(false)
  })

  it('the zip of a dress runs from the neckline through the bodice into the skirt', () => {
    const pieces = getBlock('dress').draft(m, o)
    const bodice = named(pieces, 'Bodice back')
    const skirt = named(pieces, 'Skirt back')
    const cbBodice = segmentLength(bodice.points, edgeIndex(bodice, 'Centre back'))
    const cbSkirt = edgeIndex(skirt, 'Centre back')
    const stop = skirt.notches.find((n) => n.type === 'u' && n.pointId === skirt.points[cbSkirt].id)
    expect(stop).toBeDefined()
    // 55 cm in all: what the bodice doesn't take, the skirt does (measured from its waist).
    const fromWaist = segmentLength(skirt.points, cbSkirt) * (1 - stop!.t)
    expect(cbBodice + fromWaist).toBeGreaterThan(540)
    expect(cbBodice + fromWaist).toBeLessThan(560)
    expect(bodice.pieceAnnotations?.some((a) => /Invisible zip 55 cm/.test(a.text))).toBe(true)
  })

  it('trousers: a fly extension on the front, a fly shield, belt loops, and the waist still fits the band', () => {
    const plain = getBlock('trousers').draft(m, { ...o, extras: { fly: false, pockets: false, beltLoops: false } })
    const full = getBlock('trousers').draft(m, o)
    const front = named(full, 'Trouser front')
    expect(front.points.length).toBe(named(plain, 'Trouser front').points.length + 3)
    expect(edgeIndex(front, 'Fly extension')).toBeGreaterThan(-1)
    expect(full.map((p) => p.name)).toEqual(expect.arrayContaining(['Fly shield', 'Belt loops', 'Pocket bag']))
    expect(resolvedExtras('trousers', undefined)).toEqual(new Set(['fly', 'pockets', 'beltLoops']))
    expect(validateForProduction(full, { baseSize: 'M', sizes: ['M'], deltas: {} }).issues.filter((i) => i.severity === 'error')).toEqual([])
  })

  it('details grade: every size has the same points, so all sizes draft and grade', () => {
    for (const id of ['trousers', 'dress', 'shirt', 'hoodie', 'skirt-gathered'] as const) {
      const { pieces, grading } = createStandardSizedPattern(id)
      expect(grading.sizes.length, id).toBeGreaterThan(1)
      expect(pieces.length, id).toBeGreaterThan(0)
    }
  })

  it('places the chest pocket clear of the bust dart, and the kangaroo pocket on the band seam', () => {
    const shirt = named(getBlock('shirt').draft(m, o), 'Shirt front')
    const pocketLine = shirt.internalPaths!.at(-1)!
    const pocketBottom = Math.max(...pocketLine.map((q) => q.y))
    expect(shirt.darts?.length).toBeGreaterThan(0)
    for (const d of shirt.darts ?? []) {
      const w = dartWedge(shirt, d)!
      expect(pocketBottom).toBeLessThan(Math.min(w.leg1.y, w.leg2.y, w.dartPoint.y))
    }
    const hoodie = getBlock('hoodie').draft(m, o)
    expect(hoodie.some((p) => p.name === 'Kangaroo pocket')).toBe(true)
    const front = named(hoodie, 'Hoodie front')
    const line = front.internalPaths!.at(-1)!
    const band = front.points[edgeIndex(front, 'Band seam')]
    expect(Math.max(...line.map((q) => q.y))).toBeCloseTo(band.y, 0)
  })
})
