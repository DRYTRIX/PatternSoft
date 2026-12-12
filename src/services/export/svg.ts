import type { PatternPiece } from '../../types/visual'
import { formatPieceLabel } from '../../utils/pieceLabel'
import {
  getBoundsForPieces,
  pieceToPathD,
  pieceToSeamAllowancePathD,
} from '../visualEngine'
import {
  expandBoundsForSeamAllowance,
  notchLine,
  notchPath,
  dartWedge,
  grainlinePathD,
  pieceLabelSpot,
  pieceMarkings,
} from '../pieceRendering'

export function exportSvgFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
  /** When set (e.g. from Layout view), for reference. */
  sheetWidthMm?: number
  gapMm?: number
}): string {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false

  const b = includeSeamAllowance
    ? expandBoundsForSeamAllowance(opts.pieces)
    : getBoundsForPieces(opts.pieces)
  const width = Math.max(1, b.maxX - b.minX + margin * 2)
  const height = Math.max(1, b.maxY - b.minY + margin * 2)
  const minX = b.minX - margin
  const minY = b.minY - margin

  const paths: string[] = []

  for (const piece of opts.pieces) {
    if (!piece.points?.length) continue
    // Cut on the bold solid line, sew on the thin dashed one (same as Print).
    const sa = includeSeamAllowance ? pieceToSeamAllowancePathD(piece) : ''
    if (sa) paths.push(`<path d="${sa}" fill="none" stroke="#000" stroke-width="0.6" stroke-linejoin="round" />`)
    paths.push(
      sa
        ? `<path d="${pieceToPathD(piece)}" fill="none" stroke="#000" stroke-width="0.3" stroke-dasharray="4 2" />`
        : `<path d="${pieceToPathD(piece)}" fill="none" stroke="#000" stroke-width="0.6" stroke-linejoin="round" />`
    )
    const marks = pieceMarkings(piece)
    for (const line of marks.lines) paths.push(`<path d="${line}" fill="none" stroke="#555" stroke-width="0.3" stroke-dasharray="1.5 1.5" />`)
    for (const n of marks.notes) {
      paths.push(`<text x="${n.x}" y="${n.y}" font-size="2.6" font-family="Helvetica, Arial, sans-serif" fill="#333">${escapeXml(n.text)}</text>`)
    }

    if (includeGrainlines && piece.grainLine) {
      const gd = grainlinePathD(piece.grainLine, 4)
      if (gd) paths.push(`<path d="${gd}" fill="none" stroke="#000" stroke-width="0.4" stroke-linecap="round" stroke-linejoin="round" />`)
    }

    if (includeNotches && (piece.notches?.length ?? 0) > 0) {
      for (const notch of piece.notches) {
        const d = notchPath(piece, notch)
        if (d) {
          paths.push(
            `<path d="${d}" fill="none" stroke="#000" stroke-width="0.5" />`
          )
        } else {
          const seg = notchLine(piece, notch)
          if (seg)
            paths.push(
              `<path d="M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}" fill="none" stroke="#000" stroke-width="0.5" />`
            )
        }
      }
    }

    if ((piece.darts?.length ?? 0) > 0 && piece.darts) {
      for (const dart of piece.darts) {
        const w = dartWedge(piece, dart)
        if (!w) continue
        const d = `M ${w.leg1.x} ${w.leg1.y} L ${w.dartPoint.x} ${w.dartPoint.y} L ${w.leg2.x} ${w.leg2.y}`
        paths.push(
          `<path d="${d}" fill="none" stroke="#000" stroke-width="0.5" />`
        )
      }
    }

    if (includePieceLabels) {
      const label = formatPieceLabel(piece)
      if (label) {
        const { x: cx, y: cy } = pieceLabelSpot(piece, label.length * 6 * 0.55 + 4, 9)
        const safe = escapeXml(label)
        paths.push(
          `<text x="${cx}" y="${cy}" font-size="6" font-family="ui-sans-serif, system-ui, sans-serif" text-anchor="middle" fill="#334155">${safe}</text>`
        )
      }
    }
  }

  const safeTitle = escapeXml(opts.title || 'PatternSoft export')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="${minX} ${minY} ${width} ${height}">\n<title>${safeTitle}</title>\n${paths.join('\n')}\n</svg>`
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}
