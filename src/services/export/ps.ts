import type { PatternPiece } from '../../types/visual'
import { getBoundsForPieces } from '../visualEngine'
import { flattenPoints as flattenPath } from '../geometry/flatten'

const MM_TO_PT = 72 / 25.4

function escPs(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function toPt(nMm: number): number {
  return nMm * MM_TO_PT
}

export function exportEpsFromPieces(opts: { title: string; pieces: PatternPiece[]; marginMm?: number }): string {
  const margin = opts.marginMm ?? 10
  const b = getBoundsForPieces(opts.pieces)
  const widthMm = Math.max(1, b.maxX - b.minX + margin * 2)
  const heightMm = Math.max(1, b.maxY - b.minY + margin * 2)
  const minX = b.minX - margin
  const minY = b.minY - margin
  const wPt = Math.ceil(toPt(widthMm))
  const hPt = Math.ceil(toPt(heightMm))

  const lines: string[] = []
  lines.push('%!PS-Adobe-3.0 EPSF-3.0')
  lines.push(`%%Title: ${escPs(opts.title || 'PatternSoft export')}`)
  lines.push('%%Creator: PatternSoft')
  lines.push(`%%BoundingBox: 0 0 ${wPt} ${hPt}`)
  lines.push('%%Pages: 1')
  lines.push('%%EndComments')
  lines.push('%%Page: 1 1')
  lines.push('1 setlinejoin')
  lines.push('1 setlinecap')
  lines.push('0 setgray')
  lines.push(`${(0.6 * MM_TO_PT).toFixed(3)} setlinewidth`)

  for (const piece of opts.pieces) {
    const pts = flattenPath(piece.points, piece.closed, 24)
    if (pts.length < 2) continue
    const p0 = pts[0]
    const x0 = toPt((p0.x - minX))
    const y0 = toPt(heightMm - (p0.y - minY))
    lines.push('newpath')
    lines.push(`${x0.toFixed(3)} ${y0.toFixed(3)} moveto`)
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i]
      const x = toPt((p.x - minX))
      const y = toPt(heightMm - (p.y - minY))
      lines.push(`${x.toFixed(3)} ${y.toFixed(3)} lineto`)
    }
    if (piece.closed) lines.push('closepath')
    lines.push('stroke')
  }

  lines.push('showpage')
  lines.push('%%EOF')
  return lines.join('\n')
}

