import type { Notch, PathPoint, PatternPiece } from '../../types/visual'
import { getBoundsForPieces, pieceToPathD, pieceToSeamAllowancePathD } from '../visualEngine'

type XY = { x: number; y: number }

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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpPt(a: XY, b: XY, t: number): XY {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
}

function notchLine(piece: PatternPiece, notch: Notch): { a: XY; b: XY } | null {
  const pts: PathPoint[] = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === notch.pointId)
  if (i < 0 || i >= segCount) return null
  const a0 = pts[i]
  const b0 = pts[(i + 1) % n]
  const t = clamp01(notch.t)
  const useCurve = !!a0.curve?.out && !!b0.curve?.in
  const at = (() => {
    if (useCurve && a0.curve && b0.curve) {
      const ac = a0.curve
      const bc = b0.curve
      return (tt: number) => cubicAt(
        { x: a0.x, y: a0.y },
        { x: ac.out.x, y: ac.out.y },
        { x: bc.in.x, y: bc.in.y },
        { x: b0.x, y: b0.y },
        clamp01(tt)
      )
    }
    return (tt: number) => lerpPt({ x: a0.x, y: a0.y }, { x: b0.x, y: b0.y }, clamp01(tt))
  })()
  const p = at(t)
  const p2 = at(Math.min(1, t + 0.02))
  const tx = p2.x - p.x
  const ty = p2.y - p.y
  const tl = Math.hypot(tx, ty) || 1
  const ux = tx / tl
  const uy = ty / tl
  const nLeft = { x: -uy, y: ux }
  const nRight = { x: uy, y: -ux }
  const nn = notch.side === 'left' ? nLeft : nRight
  const a = { x: p.x + nn.x * 2, y: p.y + nn.y * 2 }
  const b = { x: p.x + nn.x * 10, y: p.y + nn.y * 10 }
  return { a, b }
}

function expandBoundsForSeamAllowance(pieces: PatternPiece[]) {
  const b = getBoundsForPieces(pieces)
  let maxSa = 0
  for (const p of pieces) maxSa = Math.max(maxSa, Number(p.seamAllowanceMm ?? 0) || 0)
  if (maxSa <= 0) return b
  return {
    minX: b.minX - maxSa,
    minY: b.minY - maxSa,
    maxX: b.maxX + maxSa,
    maxY: b.maxY + maxSa,
  }
}

export function exportSvgFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
}): string {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false

  const b = includeSeamAllowance ? expandBoundsForSeamAllowance(opts.pieces) : getBoundsForPieces(opts.pieces)
  const width = Math.max(1, b.maxX - b.minX + margin * 2)
  const height = Math.max(1, b.maxY - b.minY + margin * 2)
  const minX = b.minX - margin
  const minY = b.minY - margin

  const paths: string[] = []

  for (const piece of opts.pieces) {
    if (!piece.points?.length) continue
    const base = `<path d="${pieceToPathD(piece)}" fill="none" stroke="#000" stroke-width="0.6" />`
    paths.push(base)

    if (includeSeamAllowance) {
      const sa = pieceToSeamAllowancePathD(piece)
      if (sa) paths.push(`<path d="${sa}" fill="none" stroke="#DC2626" stroke-width="0.4" stroke-dasharray="6 4" />`)
    }

    if (includeGrainlines && piece.grainLine) {
      const gl = piece.grainLine
      paths.push(`<path d="M ${gl.from.x} ${gl.from.y} L ${gl.to.x} ${gl.to.y}" fill="none" stroke="#0EA5A4" stroke-width="0.5" stroke-dasharray="4 3" />`)
    }

    if (includeNotches && (piece.notches?.length ?? 0) > 0) {
      for (const notch of piece.notches) {
        const seg = notchLine(piece, notch)
        if (!seg) continue
        paths.push(`<path d="M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}" fill="none" stroke="#000" stroke-width="0.5" />`)
      }
    }

    if (includePieceLabels && (piece.name ?? '').trim()) {
      const pb = getBoundsForPieces([piece])
      const cx = (pb.minX + pb.maxX) / 2
      const cy = (pb.minY + pb.maxY) / 2
      const safe = escapeXml(piece.name)
      paths.push(`<text x="${cx}" y="${cy}" font-size="6" font-family="ui-sans-serif, system-ui, sans-serif" text-anchor="middle" fill="#334155">${safe}</text>`)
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

