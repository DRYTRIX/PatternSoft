import type { PatternPiece } from '../../types/visual'
import { getBounds, getSeamAllowanceOffsetPolyline } from '../visualEngine'
import type { Placement } from './autoNest'

type XY = { x: number; y: number }

function rotatePt(p: XY, c: XY, angleDeg: number): XY {
  const a = (angleDeg * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos }
}

/**
 * The piece as it is cut from fabric or paper: the seam-allowance outline (or the outline itself
 * when it has no allowance), as a straight-segment polygon. Nesting uses this — nesting the
 * stitching line would let neighbouring seam allowances overlap.
 */
export function cutOutline(piece: PatternPiece): PatternPiece {
  const off = piece.closed ? getSeamAllowanceOffsetPolyline(piece) : null
  if (!off || off.pts.length < 3) return piece
  return {
    ...piece,
    points: off.pts.map((pt, i) => ({ id: `${piece.id}-cut-${i}`, x: pt.x, y: pt.y })),
    seamAllowance: undefined,
    seamAllowanceMm: 0,
    notches: [],
    darts: [],
  }
}

export function centerOf(piece: PatternPiece): XY {
  const b = getBounds(piece)
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
}

/**
 * Places a piece: mirror and rotate about `center` (default: its own bbox centre), then
 * translate. Pass the cut outline's centre when the placement was computed on the cut outline
 * (as autoNest does), so the real piece lands exactly where its outline was nested.
 */
export function applyPlacement(piece: PatternPiece, placement: Placement, center?: XY): PatternPiece {
  const c = center ?? centerOf(piece)
  const mirror = (pt: XY) => (placement.mirror ? { x: 2 * c.x - pt.x, y: pt.y } : pt)
  const transform = (pt: XY) => {
    const r = rotatePt(mirror(pt), c, placement.rotationDeg)
    return { x: r.x + placement.x, y: r.y + placement.y }
  }
  return {
    ...piece,
    points: piece.points.map((pt) => {
      const t = transform({ x: pt.x, y: pt.y })
      const curve = pt.curve ? { in: transform(pt.curve.in), out: transform(pt.curve.out) } : undefined
      return { ...pt, x: t.x, y: t.y, curve }
    }),
    grainLine: piece.grainLine
      ? { from: transform(piece.grainLine.from), to: transform(piece.grainLine.to) }
      : piece.grainLine,
    internalPaths: piece.internalPaths?.map((path) =>
      path.map((pt) => {
        const t = transform({ x: pt.x, y: pt.y })
        const curve = pt.curve ? { in: transform(pt.curve.in), out: transform(pt.curve.out) } : undefined
        return { ...pt, x: t.x, y: t.y, curve }
      })
    ),
    pieceAnnotations: piece.pieceAnnotations?.map((a) => ({ ...a, ...transform({ x: a.x, y: a.y }) })),
  }
}
