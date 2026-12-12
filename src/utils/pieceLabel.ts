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
    parts.push(cutText(piece))
  }
  return parts.join(' · ')
}

/** How many to cut from interfacing (0 when none). */
export function interfacingCountOf(piece: PatternPiece): number {
  const n = Math.round(Number(piece.interfacingCount))
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** The cut instruction on a piece: "Cut 2", "Cut 1 on fold", "Cut 1 on fold + 1 interfacing". */
export function cutText(piece: PatternPiece): string {
  const n = typeof piece.cutCount === 'number' && Number.isFinite(piece.cutCount) && piece.cutCount > 0 ? piece.cutCount : 1
  const i = interfacingCountOf(piece)
  return `Cut ${n}${piece.cutOnFold ? ' on fold' : ''}${i ? ` + ${i} interfacing` : ''}`
}

/**
 * The size to print on a piece shown in `sizeName`: a piece labelled with the base size shows
 * the size it is being viewed/printed in; any other explicit label is kept.
 */
export function sizeLabelFor(piece: PatternPiece, baseSize: string, sizeName: string): string {
  const own = (piece.labelSize ?? '').trim()
  const label = !own || own === baseSize ? sizeName : own
  // Placeholder names of one-size patterns aren't worth printing on the piece.
  return /^(one|one size|default|base)$/i.test(label.trim()) ? '' : label
}

/** True for size names like "40", "EU 38", "UK 12", "M", "XL", "3XL" (not a person's name). */
export function isSizeLikeName(name: string): boolean {
  const s = name.trim()
  return /^((EU|UK|US|IT|FR|DE)\s*)?\d+(\/\d+)?[a-z]?$/i.test(s) || /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL)$/i.test(s)
}

/** "Size 40" for real sizes; "For Anna" when the pattern was drafted for a person. */
export function sizeText(name: string): string {
  const s = name.trim()
  return isSizeLikeName(s) ? `Size ${s}` : `For ${s}`
}
