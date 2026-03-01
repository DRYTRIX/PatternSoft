/**
 * Tests for notch types (V, U, diamond) and notchPath.
 */
import { describe, it, expect } from 'vitest'
import type { Notch, PatternPiece } from '../../types/visual'
import { notchPath, notchGeometry } from '../pieceRendering'
import { exportSvgFromPieces } from '../export/svg'
import { createPointId } from '../../types/visual'

function minimalPiece(notches: Notch[] = []): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Test',
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 100, y: 0 },
      { id: createPointId(), x: 100, y: 80 },
      { id: createPointId(), x: 0, y: 80 },
    ],
    closed: true,
    notches,
  }
}

function notch(piece: PatternPiece, overrides: Partial<Notch> = {}): Notch {
  return {
    id: 'notch-1',
    pointId: piece.points[0].id,
    t: 0.5,
    side: 'left',
    ...overrides,
  }
}

describe('notchGeometry', () => {
  it('returns position and normal for notch on segment', () => {
    const piece = minimalPiece()
    const n = notch(piece, { t: 0.5 })
    const geom = notchGeometry(piece, n)
    expect(geom).not.toBeNull()
    expect(geom!.p).toEqual({ x: 50, y: 0 })
    expect(geom!.tangent.x).toBeCloseTo(1)
    expect(geom!.tangent.y).toBeCloseTo(0)
    expect(geom!.normal.x).toBeCloseTo(0)
    expect(geom!.normal.y).toBeCloseTo(1)
  })

  it('returns null when pointId not found', () => {
    const piece = minimalPiece()
    const n = notch(piece, { pointId: 'invalid-id' })
    expect(notchGeometry(piece, n)).toBeNull()
  })
})

describe('notchPath', () => {
  it('returns path for type v (default)', () => {
    const piece = minimalPiece()
    const n = notch(piece, { type: 'v', depthMm: 5 })
    const d = notchPath(piece, n)
    expect(d).not.toBeNull()
    expect(d).toMatch(/^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+ M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/)
  })

  it('returns path for type u', () => {
    const piece = minimalPiece()
    const n = notch(piece, { type: 'u', depthMm: 5 })
    const d = notchPath(piece, n)
    expect(d).not.toBeNull()
    expect(d).toMatch(/^M .+ L .+ L .+ L .+$/)
  })

  it('returns path for type diamond', () => {
    const piece = minimalPiece()
    const n = notch(piece, { type: 'diamond', depthMm: 5 })
    const d = notchPath(piece, n)
    expect(d).not.toBeNull()
    expect(d).toContain(' Z')
  })

  it('uses default depth when depthMm not set', () => {
    const piece = minimalPiece()
    const n = notch(piece, { type: 'v' })
    const d = notchPath(piece, n)
    expect(d).not.toBeNull()
  })

  it('treats missing type as v', () => {
    const piece = minimalPiece()
    const n = notch(piece)
    const d = notchPath(piece, n)
    expect(d).not.toBeNull()
    expect(d).toMatch(/^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+ M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/)
  })

  it('returns null when notch geometry invalid', () => {
    const piece = minimalPiece()
    const n = notch(piece, { pointId: 'invalid' })
    expect(notchPath(piece, n)).toBeNull()
  })
})

describe('Notch types export', () => {
  it('SVG export includes notch paths for v, u, diamond', () => {
    const piece = minimalPiece()
    const pts = piece.points
    const pieceWithNotches: PatternPiece = {
      ...piece,
      notches: [
        notch(piece, { id: 'n1', pointId: pts[0].id, type: 'v', depthMm: 5 }),
        notch(piece, { id: 'n2', pointId: pts[1].id, type: 'u', depthMm: 6 }),
        notch(piece, { id: 'n3', pointId: pts[2].id, type: 'diamond', depthMm: 4 }),
      ],
    }
    const svg = exportSvgFromPieces({
      title: 'Notch test',
      pieces: [pieceWithNotches],
      includeSeamAllowance: false,
      includeGrainlines: false,
      includeNotches: true,
      includePieceLabels: false,
    })
    expect(svg).toContain('<path d="')
    const paths = (svg.match(/<path d="[^"]+"/g) ?? []).length
    expect(paths).toBeGreaterThanOrEqual(4)
  })

  it('SVG export omits notches when includeNotches is false', () => {
    const piece = minimalPiece()
    piece.notches = [notch(piece, { type: 'v' })]
    const svg = exportSvgFromPieces({
      title: 'No notches',
      pieces: [piece],
      includeSeamAllowance: false,
      includeGrainlines: false,
      includeNotches: false,
    })
    const pathCount = (svg.match(/<path d="/g) ?? []).length
    expect(pathCount).toBe(1)
  })
})
