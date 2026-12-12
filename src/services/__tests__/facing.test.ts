import { describe, expect, it } from 'vitest'
import { buildFacing, edgeRunFromSegments, facingEdgeLengthMm } from '../facing'
import { draftBodice, draftSkirt, STANDARD_SIZES } from '../blocks'
import { checkBoundarySelfIntersection, getSegmentLengthMm, getEffectiveSeamAllowance, pieceHitTest } from '../visualEngine'
import { foldEdgeOf } from '../layout/cutting'

const m = STANDARD_SIZES.find((s) => s.id === '40')!.m

describe('edgeRunFromSegments', () => {
  it('joins clicked edges into one run, also across the start of the outline', () => {
    expect(edgeRunFromSegments(6, [2])).toEqual({ start: 2, count: 1 })
    expect(edgeRunFromSegments(6, [3, 2])).toEqual({ start: 2, count: 2 })
    expect(edgeRunFromSegments(6, [5, 0])).toEqual({ start: 5, count: 2 })
    expect(edgeRunFromSegments(6, [1, 3])).toBeNull()
    expect(edgeRunFromSegments(6, [])).toBeNull()
    expect(edgeRunFromSegments(3, [0, 1, 2])).toBeNull()
  })
})

describe('buildFacing', () => {
  const { front, back } = draftBodice(m, { seamMm: 15 })

  it('front neck facing: exact neckline, ends on shoulder and fold, cut on the fold', () => {
    const { piece, warnings } = buildFacing(front, { start: 0, count: 1 }, 60)
    expect(warnings).toEqual([])
    // Outer edge is the neckline itself.
    expect(getSegmentLengthMm(piece, 0)).toBeCloseTo(getSegmentLengthMm(front, 0), 3)
    // Ends: 60 mm along the shoulder (seg 1) and up from CF neck along the fold (seg 5).
    expect(getSegmentLengthMm(piece, 1)).toBeCloseTo(60, 0)
    expect(getSegmentLengthMm(piece, 3)).toBeCloseTo(60, 0)
    expect(piece.points[3].x).toBeCloseTo(0, 3) // on the CF line
    expect(piece.cutOnFold).toBe(true)
    expect(foldEdgeOf(piece)).not.toBeNull()
    const sa = getEffectiveSeamAllowance(piece)
    expect(sa.perSegment[2]).toBe(0) // free inner edge
    expect(sa.perSegment[3]).toBe(0) // fold
    expect(checkBoundarySelfIntersection(piece)).toBe(false)
    // Every facing point lies on or inside the bodice.
    for (const p of piece.points) expect(pieceHitTest(front, p.x, p.y, 0.5)).toBe(true)
  })

  it('back neck + armhole as one facing (an all-in-one facing over the shoulder)', () => {
    const { piece } = buildFacing(back, { start: 0, count: 3 }, 50)
    expect(piece.points).toHaveLength(8)
    expect(facingEdgeLengthMm(back, { start: 0, count: 3 })).toBeGreaterThan(getSegmentLengthMm(back, 1))
    expect(piece.cutCount).toBe(2)
    expect(piece.cutOnFold).toBe(false)
    expect(checkBoundarySelfIntersection(piece)).toBe(false)
  })

  it('armhole facing keeps the armhole notches', () => {
    const { piece } = buildFacing(front, { start: 2, count: 1 }, 50)
    const armNotches = front.notches.filter((n) => n.pointId === front.points[2].id)
    expect(armNotches.length).toBeGreaterThan(0)
    expect(piece.notches).toHaveLength(armNotches.length)
    expect(piece.notches[0].pointId).toBe(piece.points[0].id)
    expect(piece.notches[0].t).toBe(armNotches[0].t)
  })

  it('hem facing: a band as wide as asked, and a hint about the hem allowance', () => {
    const skirt = draftSkirt(m, { seamMm: 15, hemMm: 40 })[0]
    const { piece, warnings } = buildFacing(skirt, { start: 3, count: 1 }, 50)
    expect(getSegmentLengthMm(piece, 0)).toBeCloseTo(getSegmentLengthMm(skirt, 3), 3)
    expect(getEffectiveSeamAllowance(piece).perSegment[0]).toBeUndefined() // normal seam allowance
    expect(warnings.join(' ')).toMatch(/hem allowance/)
    const ys = piece.points.map((p) => p.y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(45)
  })

  it('refuses nonsense', () => {
    expect(() => buildFacing(front, { start: 0, count: 6 }, 50)).toThrow()
    expect(() => buildFacing(front, { start: 0, count: 1 }, 0)).toThrow()
  })
})

describe('gradeFacing', () => {
  it('makes the facing follow every size', async () => {
    const { createStandardSizedPattern } = await import('../blocks')
    const { applyGradingToPiece } = await import('../visualEngine')
    const { gradeFacing } = await import('../facing')
    const { pieces, grading } = createStandardSizedPattern('bodice')
    const front = pieces.find((p) => p.name === 'Bodice front')!
    const edge = { start: 0, count: 1 }
    const { piece: facing } = buildFacing(front, edge, 60)
    const g = gradeFacing(front, edge, 60, facing, grading)
    const graded44 = applyGradingToPiece(facing, g, '44')
    const direct44 = buildFacing(applyGradingToPiece(front, grading, '44'), edge, 60).piece
    graded44.points.forEach((p, i) => {
      expect(p.x).toBeCloseTo(direct44.points[i].x, 6)
      expect(p.y).toBeCloseTo(direct44.points[i].y, 6)
    })
  })
})

describe('darts in facings', () => {
  it('closes a skirt waist dart: the waist edge loses the dart width and the shape stays clean', async () => {
    const { STANDARD_SIZES, createDraftedPattern } = await import('../blocks')
    const { checkBoundarySelfIntersection, getSegmentLengthMm } = await import('../visualEngine')
    const { pieceEdgeLengthMm } = await import('../patternEdges')
    const m = STANDARD_SIZES.find((s) => s.id === '40')!.m
    const { pieces } = createDraftedPattern('skirt-straight', '40', m, { seamMm: 15, hemMm: 30 })
    const front = pieces[0]
    expect(front.darts?.length).toBeGreaterThan(0)
    const { piece, notes, warnings } = buildFacing(front, { start: 0, count: 1 }, 50)
    expect(notes?.join(' ')).toMatch(/closed in the facing/)
    expect(warnings).toHaveLength(0)
    expect(piece.darts ?? []).toHaveLength(0)
    expect(checkBoundarySelfIntersection(piece)).toBe(false)
    // Outer waist = original waist edge minus the darts.
    const waist = pieceEdgeLengthMm(front, 'Waist')
    let facingWaist = 0
    piece.points.forEach((p, i) => {
      if (piece.edgeLabels?.[p.id] === 'Waist') facingWaist += getSegmentLengthMm(piece, i)
    })
    expect(facingWaist).toBeCloseTo(waist, -0.5)
  })
})

describe('grading a dart-closed facing', () => {
  it('every size gets deltas for every facing point', async () => {
    const { createDraftedPattern, addDraftedSizes } = await import('../blocks/sizes')
    const { gradeFacing } = await import('../facing')
    const { applyGradingToPiece } = await import('../visualEngine')
    const m40 = STANDARD_SIZES.find((s) => s.id === '40')!.m
    const m44 = STANDARD_SIZES.find((s) => s.id === '44')!.m
    const base = createDraftedPattern('skirt-straight', '40', m40, { seamMm: 15, hemMm: 30 })
    const pieces = base.pieces
    const { grading } = addDraftedSizes(pieces, base.grading, [{ name: '44', measurements: m44 }])
    const front = pieces[0]
    const { piece } = buildFacing(front, { start: 0, count: 1 }, 50)
    const g = gradeFacing(front, { start: 0, count: 1 }, 50, piece, grading)
    const big = applyGradingToPiece(piece, g, '44')
    const bigDirect = buildFacing(applyGradingToPiece(front, grading, '44'), { start: 0, count: 1 }, 50).piece
    expect(big.points).toHaveLength(bigDirect.points.length)
    big.points.forEach((p, i) => {
      expect(p.x).toBeCloseTo(bigDirect.points[i].x, 0)
      expect(p.y).toBeCloseTo(bigDirect.points[i].y, 0)
    })
  })
})

describe('facings follow new measurements', () => {
  it('a waist facing grows with the skirt and keeps where it sits on the sheet', async () => {
    const { createDraftedPattern, redraftBaseSize } = await import('../blocks/sizes')
    const { followFacings } = await import('../facing')
    const { translatePiece } = await import('../blocks/draftKit')
    const { getBounds } = await import('../visualEngine')
    const m = STANDARD_SIZES.find((s) => s.id === '40')!.m
    const { pieces, grading } = createDraftedPattern('skirt-straight', '40', m, { seamMm: 15, hemMm: 30 })
    const front = pieces[0]
    const built = buildFacing(front, { start: 0, count: 1 }, 50).piece
    const facing = {
      ...translatePiece(built, 500, 0),
      facingOf: { pieceId: front.id, startPointId: front.points[0].id, count: 1, widthMm: 50 },
    }
    const all = [...pieces, facing]
    const r = redraftBaseSize(all, grading, { ...m, waist: m.waist + 80, hip: m.hip + 80 })
    const f = followFacings(all, r.pieces, r.grading)
    expect(f.followed).toEqual([facing.name])
    const after = f.pieces.find((p) => p.id === facing.id)!
    const direct = buildFacing(r.pieces[0], { start: 0, count: 1 }, 50).piece
    const w = (p: typeof after) => getBounds(p).maxX - getBounds(p).minX
    expect(w(after)).toBeCloseTo(w(direct), 0)
    expect(w(after)).toBeGreaterThan(w(facing) + 10)
    // Still 500 mm to the right of where it would be drafted.
    expect(getBounds(after).minX - getBounds(direct).minX).toBeCloseTo(500, 0)
  })
})

describe('pattern check for facings', () => {
  it('warns when the faced edge was changed after the facing was made', async () => {
    const { validateForProduction } = await import('../validation')
    const { front } = draftBodice(STANDARD_SIZES[3].m, { seamMm: 15 })
    const facing = {
      ...buildFacing(front, { start: 0, count: 1 }, 50).piece,
      facingOf: { pieceId: front.id, startPointId: front.points[0].id, count: 1, widthMm: 50 },
    }
    const grading = { baseSize: 'M', sizes: ['M'], deltas: {} }
    const codes = (pcs: typeof front[]) => validateForProduction(pcs, grading).issues.map((i) => i.code)
    expect(codes([front, facing])).not.toContain('facing_mismatch')
    // Lower the neckline: move the CF neck point down 2 cm.
    const cfNeck = front.points[0]
    const lowered = { ...front, points: front.points.map((p) => (p.id === cfNeck.id ? { ...p, y: p.y + 20, curve: p.curve && { in: { ...p.curve.in, y: p.curve.in.y + 20 }, out: { ...p.curve.out, y: p.curve.out.y + 20 } } } : p)) }
    expect(codes([lowered, facing])).toContain('facing_mismatch')
    expect(codes([facing])).toContain('facing_source_gone')
  })
})
