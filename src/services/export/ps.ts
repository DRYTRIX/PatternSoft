import type { PatternPiece, PathPoint } from '../../types/visual'
import { getBoundsForPieces } from '../visualEngine'

type XY = { x: number; y: number }
const MM_TO_PT = 72 / 25.4

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t))
}

function cubicAt(p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY {
  const u = 1 - t
  const tt = t * t
  const uu = u * u
  const uuu = uu * u
  const ttt = tt * t
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  }
}

function flattenPath(points: PathPoint[], closed: boolean, curveSegments = 18): XY[] {
  if (points.length === 0) return []
  const out: XY[] = []
  const n = points.length
  const segCount = closed ? n : n - 1
  for (let i = 0; i < segCount; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    if (i === 0) out.push({ x: a.x, y: a.y })
    const useCurve = !!a.curve?.out && !!b.curve?.in
    if (useCurve && a.curve && b.curve) {
      const p0 = { x: a.x, y: a.y }
      const p1 = { x: a.curve.out.x, y: a.curve.out.y }
      const p2 = { x: b.curve.in.x, y: b.curve.in.y }
      const p3 = { x: b.x, y: b.y }
      for (let s = 1; s <= curveSegments; s++) {
        const t = clamp01(s / curveSegments)
        out.push(cubicAt(p0, p1, p2, p3, t))
      }
    } else {
      out.push({ x: b.x, y: b.y })
    }
  }
  return out
}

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

export function exportPsFromPieces(opts: { title: string; pieces: PatternPiece[]; marginMm?: number }): string {
  // For now, PS is identical to EPS output.
  return exportEpsFromPieces(opts).replace('%!PS-Adobe-3.0 EPSF-3.0', '%!PS-Adobe-3.0')
}

