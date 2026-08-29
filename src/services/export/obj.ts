import earcut from 'earcut'
import type { PatternPiece } from '../../types/visual'
import { flattenPoints as flattenPath } from '../geometry/flatten'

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

