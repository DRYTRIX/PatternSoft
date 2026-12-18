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
    for (const id of ['trousers', 'dress', 'shirt', 'hoodie', 'skirt-gathered', 'skirt-aline', 'shorts'] as const) {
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

  it('a shirt collar on a stand: the stand buttons at the front, the collar fits the top of the stand', () => {
    const shirt = getBlock('shirt').draft(m, { ...o, extras: { collarStand: true } })
    const stand = named(shirt, 'Collar stand')
    const collar = named(shirt, 'Collar')
    expect(stand.interfacingCount).toBe(1)
    const neckEdge = (p: PatternPiece, name: string) => p.points.reduce((s, _, i) => s + (p.edgeLabels?.[p.points[i].id] === name ? segmentLength(p.points, i) : 0), 0)
    const backNeck = segmentLength(named(shirt, 'Shirt back').points, edgeIndex(named(shirt, 'Shirt back'), 'Neckline'))
    const frontNeck = segmentLength(named(shirt, 'Shirt front').points, edgeIndex(named(shirt, 'Shirt front'), 'Neckline'))
    // The stand's neck edge is the whole neckline plus the button extension at each end.
    expect(neckEdge(stand, 'Neckline seam')).toBeGreaterThan((backNeck + frontNeck) * 2)
    expect(neckEdge(stand, 'Neckline seam')).toBeLessThan((backNeck + frontNeck) * 2 + 60)
    // The collar's neck edge sews to the stand's top edge, end to end within a centimetre or two.
    expect(Math.abs(neckEdge(collar, 'Stand seam') - neckEdge(stand, 'Collar seam'))).toBeLessThan(25)
    // Off (the default, so shirts saved before keep their pieces): the one-piece collar.
    const plain = getBlock('shirt').draft(m, o)
    expect(plain.some((p) => p.name === 'Collar stand')).toBe(false)
    expect(named(plain, 'Collar').points).toHaveLength(4)
  })

  it('sleeve plackets: a slit marked at the back of the sleeve hem, and a placket strip twice its length', () => {
    const shirt = getBlock('shirt').draft(m, { ...o, extras: { placket: true } })
    const sleeve = named(shirt, 'Sleeve')
    const slit = sleeve.internalPaths!.at(-1)!
    expect(Math.abs(slit[0].y - slit[1].y)).toBeCloseTo(80, 0)
    const hem = sleeve.points[edgeIndex(sleeve, 'Cuff seam')]
    const next = sleeve.points[(edgeIndex(sleeve, 'Cuff seam') + 1) % sleeve.points.length]
    // Toward the back end of the hem (the back of the sleeve is on the left).
    expect(slit[0].x).toBeLessThan((hem.x + next.x) / 2)
    const placket = named(shirt, 'Sleeve placket')
    expect(placket.cutCount).toBe(2)
    expect(segmentLength(placket.points, 0)).toBeGreaterThanOrEqual(160)
  })

  it('a lining: each body piece again, 2.5 cm shorter, in the Lining group, without seam pairs of its own', () => {
    const plain = getBlock('skirt-aline').draft(m, o)
    const lined = getBlock('skirt-aline').draft(m, { ...o, extras: { lining: true } })
    for (const name of ['Skirt front', 'Skirt back']) {
      const outer = named(plain, name)
      const lining = named(lined, `${name} lining`)
      expect(lining.group).toBe('Lining')
      expect(lining.points).toHaveLength(outer.points.length)
      expect(lining.namedEdges ?? []).toEqual([])
      const len = (p: PatternPiece) => Math.max(...p.points.map((q) => q.y)) - Math.min(...p.points.map((q) => q.y))
      expect(len(outer) - len(lining)).toBeCloseTo(25, 0)
      expect(new Set(lining.points.map((q) => q.id)).size).toBe(lining.points.length)
      expect(lining.points.some((q) => outer.points.some((r) => r.id === q.id))).toBe(false)
    }
    // A dress lines its bodice and skirt; the sleeve stays unlined.
    const dress = getBlock('dress').draft(m, { ...o, extras: { lining: true } })
    expect(dress.filter((p) => /lining$/.test(p.name)).map((p) => p.name)).toEqual(['Bodice back lining', 'Bodice front lining', 'Skirt front lining', 'Skirt back lining'])
    // And it grades and passes the pattern check, in every size.
    const graded = createStandardSizedPattern('skirt-aline', { ...o, extras: { lining: true } })
    expect(graded.pieces.filter((p) => /lining$/.test(p.name))).toHaveLength(2)
    expect(validateForProduction(graded.pieces, graded.grading).issues.filter((i) => i.severity === 'error')).toEqual([])
  })

  it('patch pockets on a skirt front, welt pockets on a trouser back, their places marked', () => {
    const skirt = getBlock('skirt-aline').draft(m, { ...o, extras: { patchPockets: true } })
    expect(named(skirt, 'Patch pocket').cutCount).toBe(2)
    expect(named(skirt, 'Skirt front').pieceAnnotations?.some((a) => a.text === 'Patch pocket')).toBe(true)
    const trousers = getBlock('trousers').draft(m, { ...o, extras: { weltPockets: true } })
    expect(named(trousers, 'Welt').cutCount).toBe(2)
    expect(named(trousers, 'Welt pocket bag').cutCount).toBe(2)
    const back = named(trousers, 'Trouser back')
    expect(back.pieceAnnotations?.some((a) => a.text === 'Welt pocket opening')).toBe(true)
    // The opening box sits inside the back piece.
    const box = back.internalPaths!.at(-1)!
    const xs = back.points.map((q) => q.x)
    for (const q of box) expect(q.x > Math.min(...xs) && q.x < Math.max(...xs)).toBe(true)
  })
})
