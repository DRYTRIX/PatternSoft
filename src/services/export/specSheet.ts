/**
 * Spec sheet export: piece names, area, and key measurements as CSV/text.
 */
import type { PatternPiece } from '../../types/visual'
import { getPieceAreaMm, getSegmentLengthMm } from '../visualEngine'

export function exportSpecSheetCsv(pieces: PatternPiece[]): string {
  const headers = ['Piece', 'Area (mm²)', 'Perimeter (mm)', 'Segments']
  const rows: string[][] = [headers]
  for (const piece of pieces) {
    if (!piece.closed || piece.points.length < 2) continue
    const area = getPieceAreaMm(piece)
    let perimeter = 0
    const n = piece.points.length
    for (let i = 0; i < n; i++) {
      perimeter += getSegmentLengthMm(piece, i)
    }
    rows.push([
      (piece.name ?? 'Unnamed').replace(/"/g, '""'),
      area.toFixed(2),
      perimeter.toFixed(2),
      String(n),
    ])
  }
  return rows.map((r) => r.map((c) => (c.includes(',') || c.includes('"') ? `"${c}"` : c)).join(',')).join('\n')
}
