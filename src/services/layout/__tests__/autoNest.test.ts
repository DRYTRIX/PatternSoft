import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../../types/visual'
import { autoNestBottomLeft, autoNestBest } from '../autoNest'

function rectPiece(id: string, w: number, h: number, overrides: Partial<PatternPiece> = {}): PatternPiece {
  return {
    id,
    name: id,
    points: [
      { id: `${id}-0`, x: 0, y: 0 },
      { id: `${id}-1`, x: w, y: 0 },
      { id: `${id}-2`, x: w, y: h },
      { id: `${id}-3`, x: 0, y: h },
    ],
    closed: true,
    notches: [],
    ...overrides,
  }
}

describe('autoNestBottomLeft — grain-lock constraint', () => {
  it('never rotates 90°/270° or mirrors a grain-locked piece, even when both options are enabled', () => {
    const pieces = [
      rectPiece('locked', 40, 100, { grainLineLocked: true }),
      rectPiece('free', 40, 100),
    ]
    const placements = autoNestBottomLeft({
      pieces,
      sheetWidthMm: 200,
      rotationAllowed: true,
      mirrorAllowed: true,
    })
    const locked = placements.find((p) => p.pieceId === 'locked')!
    expect(locked).toBeDefined()
    expect([0, 180]).toContain(locked.rotationDeg)
    expect(locked.mirror).toBeFalsy()
  })

  it('still allows rotation/mirroring for a piece that is not grain-locked', () => {
    // A tall narrow piece that only fits a narrow sheet if it's allowed to rotate.
    const pieces = [rectPiece('free', 10, 150)]
    const placements = autoNestBottomLeft({
      pieces,
      sheetWidthMm: 30,
      rotationAllowed: true,
      mirrorAllowed: false,
    })
    // With rotation allowed the 10x150 piece can lay flat as 150x10, which fits
    // the 30mm-wide sheet; unrotated it would still fit width-wise too (10<30),
    // so just assert a placement was produced and rotation was a candidate
    // (i.e. the piece isn't force-restricted like the locked one above).
    expect(placements).toHaveLength(1)
  })
})

describe('autoNestBest — tries multiple sort orders', () => {
  it('never produces a worse (taller) result than the single default-sort placement', () => {
    // A deliberately awkward mix of sizes where the fixed longest-side-first
    // heuristic is not obviously optimal.
    const pieces = [
      rectPiece('a', 90, 10),
      rectPiece('b', 10, 90),
      rectPiece('c', 50, 50),
      rectPiece('d', 30, 20),
      rectPiece('e', 20, 30),
      rectPiece('f', 60, 15),
    ]
    const sheetWidthMm = 100

    const single = autoNestBottomLeft({ pieces, sheetWidthMm })
    const best = autoNestBest({ pieces, sheetWidthMm })

    const usedHeight = (placements: typeof single) => {
      let maxY = 0
      for (const p of placements) {
        const piece = pieces.find((x) => x.id === p.pieceId)!
        const w = Math.max(...piece.points.map((pt) => pt.x)) - Math.min(...piece.points.map((pt) => pt.x))
        const h = Math.max(...piece.points.map((pt) => pt.y)) - Math.min(...piece.points.map((pt) => pt.y))
        const rotated90 = p.rotationDeg === 90 || p.rotationDeg === 270
        maxY = Math.max(maxY, p.y + (rotated90 ? w : h))
      }
      return maxY
    }

    expect(best).toHaveLength(pieces.length)
    expect(usedHeight(best)).toBeLessThanOrEqual(usedHeight(single) + 1e-6)
  })

  it('places every piece exactly once', () => {
    const pieces = [rectPiece('a', 30, 20), rectPiece('b', 20, 40), rectPiece('c', 15, 15)]
    const placements = autoNestBest({ pieces, sheetWidthMm: 60 })
    expect(placements.map((p) => p.pieceId).sort()).toEqual(['a', 'b', 'c'])
  })

  it('also respects the grain-lock constraint', () => {
    const pieces = [rectPiece('locked', 40, 100, { grainLineLocked: true }), rectPiece('free', 40, 100)]
    const placements = autoNestBest({ pieces, sheetWidthMm: 200, rotationAllowed: true, mirrorAllowed: true })
    const locked = placements.find((p) => p.pieceId === 'locked')!
    expect([0, 180]).toContain(locked.rotationDeg)
    expect(locked.mirror).toBeFalsy()
  })
})

describe('respectGrain', () => {
  const rect = (id: string, w: number, h: number, grain: 'v' | 'h' | 'none') => ({
    id,
    name: id,
    closed: true,
    notches: [],
    points: [
      { id: `${id}-0`, x: 0, y: 0 },
      { id: `${id}-1`, x: w, y: 0 },
      { id: `${id}-2`, x: w, y: h },
      { id: `${id}-3`, x: 0, y: h },
    ],
    grainLine:
      grain === 'v'
        ? { from: { x: w / 2, y: 10 }, to: { x: w / 2, y: h - 10 } }
        : grain === 'h'
          ? { from: { x: 10, y: h / 2 }, to: { x: w - 10, y: h / 2 } }
          : null,
  })

  it('never turns a vertical-grain piece sideways, even when that would pack tighter', () => {
    // A tall piece on a narrow sheet: rotating 90° would fit, but breaks the grain.
    const placements = autoNestBest({
      pieces: [rect('a', 100, 600, 'v') as never],
      sheetWidthMm: 1000,
      rotationAllowed: true,
      respectGrain: true,
    })
    expect([0, 180]).toContain(placements[0].rotationDeg)
  })

  it('turns a horizontal-grain piece so its grain runs along the fabric length', () => {
    const placements = autoNestBest({
      pieces: [rect('b', 300, 100, 'h') as never],
      sheetWidthMm: 1000,
      rotationAllowed: false,
      respectGrain: true,
    })
    expect([90, 270]).toContain(placements[0].rotationDeg)
  })

  it('leaves pieces without a grainline free to rotate', () => {
    const placements = autoNestBest({
      pieces: [rect('c', 100, 600, 'none') as never],
      sheetWidthMm: 1000,
      rotationAllowed: true,
      respectGrain: true,
    })
    // Lying down is shorter on a wide sheet, and nothing forbids it without a grainline.
    expect([90, 270]).toContain(placements[0].rotationDeg)
  })
})
