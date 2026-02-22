import earcut from 'earcut'
import type { PatternPiece, PathPoint } from '../../types/visual'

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

function flattenPath(points: PathPoint[], closed: boolean, curveSegments = 24): XY[] {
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

function sanitizeName(name: string): string {
  return (name ?? '').trim().replace(/\s+/g, '_').replace(/[^\w.-]/g, '_') || 'piece'
}

export function exportObjFromPieces(opts: { title: string; pieces: PatternPiece[] }): string {
  const lines: string[] = []
  lines.push(`# ${opts.title || 'PatternSoft export'}`)
  lines.push('o patternsoft')

  let vOffset = 0
  for (const piece of opts.pieces) {
    if (!piece.closed) continue
    const poly = flattenPath(piece.points, true, 24)
    if (poly.length < 3) continue

    const coords: number[] = []
    for (const p of poly) {
      coords.push(p.x, -p.y)
    }
    const tris = earcut(coords)
    if (!tris || tris.length < 3) continue

    const gName = sanitizeName(piece.name || piece.id)
    lines.push(`g ${gName}`)

    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]
      lines.push(`v ${p.x.toFixed(3)} ${(-p.y).toFixed(3)} 0.000`)
    }

    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i] + 1 + vOffset
      const b = tris[i + 1] + 1 + vOffset
      const c = tris[i + 2] + 1 + vOffset
      lines.push(`f ${a} ${b} ${c}`)
    }

    vOffset += poly.length
  }

  return lines.join('\n') + '\n'
}

