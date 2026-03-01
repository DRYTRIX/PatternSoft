import type { PatternPiece } from '../types/visual'

/**
 * Formats the piece label for export (e.g. "Front · M · Cut 2").
 * Uses name, optional labelSize, and optional cutCount.
 */
export function formatPieceLabel(piece: PatternPiece): string {
  const name = (piece.name ?? '').trim() || 'Piece'
  const parts: string[] = [name]
  if ((piece.labelSize ?? '').trim()) {
    parts.push(piece.labelSize!.trim())
  }
  if (typeof piece.cutCount === 'number' && Number.isFinite(piece.cutCount) && piece.cutCount > 0) {
    parts.push(`Cut ${piece.cutCount}`)
  }
  return parts.join(' · ')
}
