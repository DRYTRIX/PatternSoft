/**
 * HP-GL (plotter) export. Pen assignment mirrors `dxfExport.ts`'s layer split so
 * the two formats stay conceptually consistent: SP1 = PATTERN, SP2 = SEAM_ALLOW,
 * SP3 = GRAINLINE, SP4 = NOTCH. Coordinates are plotter units (40 units/mm, i.e.
 * 1016 units/inch — the standard HP-GL scale), rounded to whole units since HP-GL
 * coordinates are integers.
 */
import type { PatternPiece } from '../../types/visual'
import { flattenPoints } from '../geometry/flatten'
import { getSeamAllowanceOffsetPolyline } from '../visualEngine'
import { notchLine } from '../pieceRendering'

type XY = { x: number; y: number }

const UNITS_PER_MM = 40

function u(mm: number): number {
  return Math.round(mm * UNITS_PER_MM)
}

/**
 * `flattenPoints` already appends a duplicate closing point for closed pieces;
 * the seam-allowance offset polyline does not (one point per vertex, relying on
 * the caller to close it). Dedup rather than assume either shape, so this never
 * double-closes regardless of which source the caller passes in.
 */
function polylineCommands(pts: XY[], closed: boolean): string {
  if (pts.length < 2) return ''
  const alreadyClosed =
    closed && Math.abs(pts[0].x - pts[pts.length - 1].x) < 1e-6 && Math.abs(pts[0].y - pts[pts.length - 1].y) < 1e-6
  const seq = closed && !alreadyClosed ? [...pts, pts[0]] : pts
  const first = seq[0]
  const rest = seq.slice(1)
  let out = `PU${u(first.x)},${u(first.y)};\n`
  if (rest.length > 0) {
    out += `PD${rest.map((p) => `${u(p.x)},${u(p.y)}`).join(',')};\n`
  }
  return out
}

function segmentCommand(a: XY, b: XY): string {
  return `PU${u(a.x)},${u(a.y)};\nPD${u(b.x)},${u(b.y)};\n`
}

export function exportHpglFromPieces(opts: {
  pieces: PatternPiece[]
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  curveSegments?: number
}): string {
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const curveSegments = Math.max(6, Math.min(80, opts.curveSegments ?? 18))

  const lines: string[] = ['IN;']

  for (const piece of opts.pieces) {
    if (piece.points.length >= 2) {
      lines.push('SP1;')
      const basePts = flattenPoints(piece.points, piece.closed, curveSegments)
      lines.push(polylineCommands(basePts, piece.closed))
    }

    if (includeSeamAllowance && piece.closed && piece.points.length >= 2) {
      const offsetResult = getSeamAllowanceOffsetPolyline(piece)
      if (offsetResult && offsetResult.pts.length >= 2) {
        lines.push('SP2;')
        lines.push(polylineCommands(offsetResult.pts, true))
      }
    }

    if (includeGrainlines && piece.grainLine) {
      lines.push('SP3;')
      lines.push(segmentCommand(piece.grainLine.from, piece.grainLine.to))
    }

    if (includeNotches && (piece.notches?.length ?? 0) > 0) {
      lines.push('SP4;')
      for (const notch of piece.notches) {
        const seg = notchLine(piece, notch)
        if (!seg) continue
        lines.push(segmentCommand(seg.a, seg.b))
      }
    }
  }

  lines.push('PU;', 'SP0;')
  return lines.join('')
}
