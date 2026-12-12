import { describe, expect, it } from 'vitest'
import { DEFAULT_OPENING, applyOpening, openingSegment, planOpening } from '../opening'
import { STANDARD_SIZES, createDraftedPattern, createStandardSizedPattern } from '../blocks'
import { applyGradingToPiece, checkBoundarySelfIntersection, getEffectiveSeamAllowance, getBounds } from '../visualEngine'
import { foldEdgeOf, layoutCopiesOf } from '../layout/cutting'

const m = STANDARD_SIZES.find((s) => s.id === '40')!.m

function bodiceFront() {
  const { pieces, grading } = createDraftedPattern('bodice', '40', m, { seamMm: 15, hemMm: 30 })
  return { front: pieces.find((p) => p.name === 'Bodice front')!, back: pieces.find((p) => p.name === 'Bodice back')!, grading }
}

describe('openings', () => {
  it('opens at the fold, or at a centre back seam', () => {
    const { front, back } = bodiceFront()
    expect(openingSegment(front)).toBe(5)
    expect(openingSegment(back)).toBe(5) // its "Centre back" seam
    expect(openingSegment({ ...back, edgeLabels: {} })).toBeNull()
  })

  it('plans buttons evenly between the first and last position, top first', () => {
    const { front } = bodiceFront()
    const plan = planOpening(front, { ...DEFAULT_OPENING, count: 4, firstMm: 20, lastFromBottomMm: 50 })!
    expect(plan.buttons).toHaveLength(4)
    expect(plan.buttons[0].y).toBeCloseTo(plan.top.y + 20, 6)
    expect(plan.buttons[3].y).toBeCloseTo(plan.bottom.y - 50, 6)
    expect(plan.outward.x).toBeLessThan(0) // CF is on the left
  })

  it('buttons: adds the extension, marks CF and the buttonholes, cut 2 instead of on the fold', () => {
    const { front, grading } = bodiceFront()
    const { piece } = applyOpening(front, grading, { ...DEFAULT_OPENING, buttonMm: 18, count: 5 })
    expect(piece.points).toHaveLength(front.points.length + 2)
    expect(getBounds(piece).minX).toBeCloseTo(getBounds(front).minX - 18, 1)
    expect(piece.cutOnFold).toBeFalsy()
    expect(piece.cutCount).toBe(2)
    expect(foldEdgeOf(piece)).toBeNull()
    expect(layoutCopiesOf(piece, false)).toBe(2)
    // CF line + 5 buttonholes, each 21 mm long, starting 3 mm past CF.
    const holes = piece.internalPaths!.slice(-5)
    for (const h of holes) {
      expect(Math.hypot(h[1].x - h[0].x, h[1].y - h[0].y)).toBeCloseTo(21, 1)
      expect(h[0].x).toBeCloseTo(front.points[0].x - 3, 1)
    }
    // The new front edge has a seam allowance; the extension's ends continue waist and neckline.
    const sa = getEffectiveSeamAllowance(piece)
    expect(sa.perSegment[6]).toBeUndefined()
    expect(piece.edgeLabels![piece.points[6].id]).toBe('Front opening')
    expect(piece.edgeLabels![piece.points[5].id]).toBe('Waist')
    expect(piece.edgeLabels![piece.points[7].id]).toBe('Neckline')
    expect(checkBoundarySelfIntersection(piece)).toBe(false)
  })

  it('zip: the fold becomes a seam with a notch at the end of the zip', () => {
    const { front, grading } = bodiceFront()
    const { piece } = applyOpening(front, grading, { ...DEFAULT_OPENING, kind: 'zip', zipMm: 200 })
    expect(piece.points).toHaveLength(front.points.length)
    expect(getEffectiveSeamAllowance(piece).perSegment[5]).toBeUndefined()
    expect(piece.notches.length).toBe(front.notches.length + 1)
    const zip = piece.notches[piece.notches.length - 1]
    // CF neck is the top (point 0); the segment runs waist → neck, so 200 mm from the top is near t = 1.
    const L = Math.abs(front.points[0].y - front.points[5].y)
    expect(zip.t).toBeCloseTo(1 - 200 / L, 3)
  })

  it('grading: the extension and buttonholes follow every size', () => {
    const { pieces, grading } = createStandardSizedPattern('bodice')
    const front = pieces.find((p) => p.name === 'Bodice front')!
    const { piece, grading: g } = applyOpening(front, grading, DEFAULT_OPENING)
    for (const size of ['36', '46']) {
      const graded = applyGradingToPiece(piece, g, size)
      const gradedFront = applyGradingToPiece(front, grading, size)
      // The extension stays 15 mm wide in every size.
      expect(getBounds(graded).minX).toBeCloseTo(getBounds(gradedFront).minX - 15, 1)
      expect(checkBoundarySelfIntersection(graded)).toBe(false)
    }
  })
})

describe('opening at a centre seam', () => {
  it('a skirt back (cut 2, centre back seam) takes a zip notch and keeps its seam allowance', async () => {
    const { createDraftedPattern } = await import('../blocks/sizes')
    const { STANDARD_SIZES } = await import('../blocks')
    const { applyOpening, openingSegment, opensAtFold, DEFAULT_OPENING } = await import('../opening')
    const { pieces, grading } = createDraftedPattern('skirt-straight', '40', STANDARD_SIZES[3].m, { seamMm: 15, hemMm: 30 })
    const back = pieces.find((p) => /back/i.test(p.name))!
    const seg = openingSegment(back)
    expect(seg).not.toBeNull()
    expect(opensAtFold(back)).toBe(false)
    const before = back.notches.length
    const r = applyOpening(back, grading, { ...DEFAULT_OPENING, kind: 'zip', zipMm: 180 })
    expect(r.piece.notches).toHaveLength(before + 1)
    expect(r.piece.cutCount).toBe(2)
    expect(r.piece.edgeLabels?.[back.points[seg!].id]).toBe('Back opening')
    // No longer a "Centre back": it can't be opened twice.
    expect(openingSegment(r.piece)).toBeNull()
  })
})
