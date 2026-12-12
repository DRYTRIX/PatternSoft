/**
 * Fit adjustments a home sewist makes to a pattern, done the way they're done on paper.
 */
import type { PatternPiece, PathPoint } from '../types/visual'
import { getBounds } from './visualEngine'

export interface LengthenLine {
  /** Stable key for UI selects. */
  key: string
  /** What to call it ("Hip line", "Middle of the piece"). */
  label: string
  /** Horizontal line (mm, y down) where the pattern is cut and spread. */
  y: number
}

/**
 * Places a piece can be lengthened or shortened: its near-horizontal internal lines (named by
 * the annotation next to them, e.g. "Hip line"), then the middle of the piece.
 */
export function lengthenLines(piece: PatternPiece): LengthenLine[] {
  const out: LengthenLine[] = []
  const b = getBounds(piece)
  ;(piece.internalPaths ?? []).forEach((path, k) => {
    if (path.length < 2) return
    const a = path[0]
    const z = path[path.length - 1]
    const dx = Math.abs(z.x - a.x)
    const dy = Math.abs(z.y - a.y)
    if (dx < 1 || dy > dx * 0.1) return
    const y = (a.y + z.y) / 2
    if (y <= b.minY + 1 || y >= b.maxY - 1) return
    const left = a.x < z.x ? a : z
    // A line's name is the label written just above it, at its left end (as on paper patterns).
    const named = (piece.pieceAnnotations ?? []).find(
      (n) => n.y <= y && y - n.y < 20 && Math.abs(n.x - left.x) < 60 && n.text.trim()
    )
    out.push({ key: `line-${k}`, label: named?.text.trim() || `Line ${k + 1}`, y })
  })
  out.push({ key: 'middle', label: 'Middle of the piece', y: (b.minY + b.maxY) / 2 })
  return out
}

/**
 * Lengthens (positive) or shortens (negative) a piece by `amountMm` across the horizontal line
 * at `lineY`: everything below the line moves straight down, like cutting the paper pattern
 * and spreading it. Edges crossing the line get longer and stay straight (trued). Curve handles,
 * internal lines, notes and the grainline's lower end move with their part of the piece.
 */
export function lengthenPiece(piece: PatternPiece, lineY: number, amountMm: number): PatternPiece {
  if (!amountMm) return piece
  const below = (y: number) => y > lineY
  const shift = (p: { x: number; y: number }) => (below(p.y) ? { x: p.x, y: p.y + amountMm } : p)
  const movePoint = <T extends PathPoint>(pt: T): T => {
    if (!below(pt.y)) {
      // A point above the line keeps its handles, except a handle reaching below the line.
      if (!pt.curve) return pt
      return { ...pt, curve: { in: shift(pt.curve.in), out: shift(pt.curve.out) } }
    }
    const moved = { ...pt, y: pt.y + amountMm }
    if (pt.curve) {
      moved.curve = {
        in: { x: pt.curve.in.x, y: pt.curve.in.y + amountMm },
        out: { x: pt.curve.out.x, y: pt.curve.out.y + amountMm },
      }
    }
    return moved
  }
  const next: PatternPiece = { ...piece, points: piece.points.map(movePoint) }
  if (piece.internalPaths) next.internalPaths = piece.internalPaths.map((path) => path.map(movePoint))
  if (piece.pieceAnnotations) next.pieceAnnotations = piece.pieceAnnotations.map((a) => ({ ...a, ...shift(a) }))
  if (piece.grainLine) next.grainLine = { from: shift(piece.grainLine.from), to: shift(piece.grainLine.to) }
  return next
}
