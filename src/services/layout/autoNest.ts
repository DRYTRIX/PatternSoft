import type { PatternPiece } from '../../types/visual'
import { getBoundsForPieces } from '../visualEngine'

export interface Placement {
  pieceId: string
  x: number
  y: number
  /** Rotation in degrees (0–360). Auto-nest uses 0; manual rotate can use 1° steps. */
  rotationDeg: number
}

export function autoNestBottomLeft(opts: {
  pieces: PatternPiece[]
  sheetWidthMm: number
  gapMm?: number
}): Placement[] {
  const gap = opts.gapMm ?? 10
  const sheetW = Math.max(50, opts.sheetWidthMm)

  const piecesWithBounds = opts.pieces.map((p) => {
    const b = getBoundsForPieces([p])
    const w = Math.max(1, b.maxX - b.minX)
    const h = Math.max(1, b.maxY - b.minY)
    return { p, b, w, h }
  })

  // Simple heuristic: largest-first by max dimension.
  piecesWithBounds.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h))

  let cursorX = gap
  let cursorY = gap
  let rowH = 0

  const placements: Placement[] = []
  for (const it of piecesWithBounds) {
    const w = it.w
    const h = it.h
    if (cursorX + w + gap > sheetW) {
      cursorX = gap
      cursorY += rowH + gap
      rowH = 0
    }
    placements.push({
      pieceId: it.p.id,
      x: cursorX - it.b.minX,
      y: cursorY - it.b.minY,
      rotationDeg: 0 as number,
    })
    cursorX += w + gap
    rowH = Math.max(rowH, h)
  }
  return placements
}

