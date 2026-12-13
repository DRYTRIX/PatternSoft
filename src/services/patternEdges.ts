/**
 * Lengths of named edges across a whole pattern, as sewn: "how long is the waist seam", "how
 * much binding does the neckline take". Every cut copy counts (a back cut twice has two
 * waist edges; a front cut on the fold is a half, so it counts double), and darts on an edge
 * are taken out, since they are sewn closed.
 */
import type { GradingTable, PatternPiece } from '../types/visual'
import { applyGradingToPiece, getBounds, getSegmentLengthMm } from './visualEngine'

/** How many times an edge of this piece appears in the finished garment. */
export function edgeCopies(piece: PatternPiece): number {
  const n = typeof piece.cutCount === 'number' && piece.cutCount > 0 ? piece.cutCount : 1
  return n * (piece.cutOnFold ? 2 : 1)
}

/** Sewn length of the edges named `label` on one piece (one copy), darts closed. */
export function pieceEdgeLengthMm(piece: PatternPiece, label: string): number {
  const n = piece.points.length
  if (!piece.edgeLabels || n < 2) return 0
  let total = 0
  const segs = piece.closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const p = piece.points[i]
    if (piece.edgeLabels[p.id] !== label) continue
    const darts = (piece.darts ?? []).filter((d) => d.pointId === p.id).reduce((s, d) => s + d.widthMm, 0)
    total += Math.max(0, getSegmentLengthMm(piece, i) - darts)
  }
  return total
}

/** Total sewn length of edges named `label` over the pattern (null when none are named). */
export function patternEdgeTotalMm(pieces: PatternPiece[], label: string, only?: (p: PatternPiece) => boolean): number | null {
  let total = 0
  let found = false
  for (const p of pieces) {
    if (only && !only(p)) continue
    const len = pieceEdgeLengthMm(p, label)
    if (len > 0) {
      found = true
      total += len * edgeCopies(p)
    }
  }
  return found ? total : null
}

/** The waist seam a waistband goes on: the skirt's waist if there is a skirt, else any waist. */
export function waistSeamMm(pieces: PatternPiece[]): number | null {
  const skirt = patternEdgeTotalMm(pieces, 'Waist', (p) => /skirt|trouser|pant|short/i.test(p.name))
  return skirt ?? patternEdgeTotalMm(pieces, 'Waist')
}

export function necklineMm(pieces: PatternPiece[]): number | null {
  return patternEdgeTotalMm(pieces, 'Neckline')
}

export type EdgeMeasure = 'waist' | 'neckline'

export function measureEdge(pieces: PatternPiece[], what: EdgeMeasure): number | null {
  return what === 'waist' ? waistSeamMm(pieces) : necklineMm(pieces)
}

/**
 * Grades a straight band (waistband, binding) whose length runs along x and was sized to the
 * pattern's waist or neckline: in every other size its far end moves by how much that edge
 * grows or shrinks, so the band always fits its size.
 */
export function gradeBandToEdge(band: PatternPiece, pieces: PatternPiece[], grading: GradingTable, what: EdgeMeasure): GradingTable {
  const baseLen = measureEdge(pieces, what)
  if (baseLen == null || grading.sizes.length < 2) return grading
  const ids = farEndIds(band)
  if (!ids.length) return grading
  const deltas = { ...grading.deltas }
  for (const size of grading.sizes) {
    if (size === grading.baseSize) continue
    const len = measureEdge(
      pieces.map((p) => applyGradingToPiece(p, grading, size)),
      what,
    )
    if (len == null) continue
    const dx = len - baseLen
    if (Math.abs(dx) < 0.01) continue
    const d = { ...(deltas[size] ?? {}) }
    for (const id of ids) d[id] = { dx, dy: 0 }
    deltas[size] = d
  }
  return { ...grading, deltas }
}

/** Points (outline and internal lines) at the far, right-hand end of a band. */
function farEndIds(band: PatternPiece): string[] {
  const b = getBounds(band)
  const farEnd = (x: number) => x > b.maxX - 0.5
  return [
    ...band.points.filter((p) => farEnd(p.x)).map((p) => p.id),
    ...(band.internalPaths ?? []).flatMap((path) => path.filter((p) => farEnd(p.x)).map((p) => p.id)),
  ]
}

/**
 * After new measurements, bands sized to the waist or neckline (`sizedTo`) lengthen or shorten
 * by as much as that edge changed, and are graded again.
 */
export function followBands(
  before: PatternPiece[],
  after: PatternPiece[],
  grading: GradingTable,
): { pieces: PatternPiece[]; grading: GradingTable; followed: string[] } {
  const followed: string[] = []
  let g = grading
  const others = (list: PatternPiece[]) => list.filter((p) => !p.sizedTo)
  const pieces = after.map((band) => {
    if (!band.sizedTo) return band
    const was = measureEdge(others(before), band.sizedTo)
    const now = measureEdge(others(after), band.sizedTo)
    if (was == null || now == null) return band
    const dx = now - was
    if (Math.abs(dx) < 0.05) return band
    const ids = new Set(farEndIds(band))
    const move = <T extends { id: string; x: number; y: number; curve?: { in: { x: number; y: number }; out: { x: number; y: number } } }>(p: T): T =>
      ids.has(p.id)
        ? {
            ...p,
            x: Math.round((p.x + dx) * 100) / 100,
            curve: p.curve ? { in: { x: p.curve.in.x + dx, y: p.curve.in.y }, out: { x: p.curve.out.x + dx, y: p.curve.out.y } } : p.curve,
          }
        : p
    const next: PatternPiece = {
      ...band,
      points: band.points.map(move),
      internalPaths: band.internalPaths?.map((path) => path.map(move)),
    }
    if (g.sizes.length > 1) g = gradeBandToEdge(next, others(after), g, band.sizedTo)
    followed.push(band.name || 'Band')
    return next
  })
  return { pieces, grading: g, followed }
}
