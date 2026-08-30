import type { GradingTable, PatternPiece } from '../types/visual'
import {
  applyGradingToPiece,
  getBoundsForPieces,
  pieceToPathD,
} from './visualEngine'

export function svgStringToDataUrl(svgString: string): string {
  // Use URL-encoded SVG for broad compatibility (avoids base64 unicode issues).
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`
}

export function visualThumbnailSvg(opts: {
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  marginMm?: number
}): string {
  const margin = opts.marginMm ?? 6
  const sizedPieces = opts.pieces.map((p) =>
    opts.sizeName === opts.grading.baseSize
      ? p
      : applyGradingToPiece(p, opts.grading, opts.sizeName)
  )
  const b = getBoundsForPieces(sizedPieces)
  const width = Math.max(1, b.maxX - b.minX + margin * 2)
  const height = Math.max(1, b.maxY - b.minY + margin * 2)
  const minX = b.minX - margin
  const minY = b.minY - margin

  const paths = sizedPieces
    .filter((p) => p.points.length > 0)
    .map(
      (p) =>
        `<path d="${pieceToPathD(p)}" fill="none" stroke="#14181B" stroke-width="1.2" />`
    )
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}">\n${paths}\n</svg>`
}

export function visualThumbnailDataUrl(opts: {
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
}): string {
  return svgStringToDataUrl(visualThumbnailSvg(opts))
}
