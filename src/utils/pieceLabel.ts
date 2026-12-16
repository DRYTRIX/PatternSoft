import type { PatternPiece } from '../types/visual'
import { en, t, tName } from '../i18n'

/**
 * A piece's name as shown: the library's English names ("Front", "Waistband") in the chosen
 * language; names people typed themselves are kept as they are. Names stay English in the data,
 * where the drafting code recognises them.
 */
export function pieceDisplayName(name: string | undefined): string {
  const n = (name ?? '').trim()
  return n ? tName(n) : t('Piece')
}

/**
 * Formats the piece label for export (e.g. "Front · M · Cut 2").
 * Uses name, optional labelSize, and optional cutCount.
 */
export function formatPieceLabel(piece: PatternPiece): string {
  const parts: string[] = [pieceDisplayName(piece.name)]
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

/**
 * The cut instruction on a piece: "Cut 2", "Cut 1 on fold", "Cut 1 on fold + 1 interfacing".
 * `inEnglish` for files read by machines (DXF).
 */
export function cutText(piece: PatternPiece, inEnglish = false): string {
  const n = typeof piece.cutCount === 'number' && Number.isFinite(piece.cutCount) && piece.cutCount > 0 ? piece.cutCount : 1
  const i = interfacingCountOf(piece)
  if (inEnglish) {
    const base = piece.cutOnFold ? en('Cut {0} on fold', n) : en('Cut {0}', n)
    return i ? en('{0} + {1} interfacing', base, i) : base
  }
  const base = piece.cutOnFold ? t('Cut {0} on fold', n) : t('Cut {0}', n)
  return i ? t('{0} + {1} interfacing', base, i) : base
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
  return isSizeLikeName(s) ? t('Size {0}', s) : t('For {0}', s)
}
