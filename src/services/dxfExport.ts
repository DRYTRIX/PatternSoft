/**
 * DXF export — two layer schemes:
 *
 * - 'named' (default, unchanged from earlier versions — kept for anyone with an
 *   existing workflow keyed to these names, and for the "DXF (CLO3D)" export
 *   option which targets CLO3D's own layer expectations): PATTERN (piece
 *   boundary), SEAM_ALLOW (offset outline), GRAINLINE, NOTCH.
 *
 * - 'astm': the real ASTM D6673 / AAMA numbered-layer convention used by cut-room
 *   CAM and nesting software, researched against the actual standard rather than
 *   guessed. Layers are DXF layer *names* that are literally the numeral strings
 *   the spec assigns:
 *     "1"  BOUNDARY   — the piece's cut edge. This is the seam-allowance offset
 *                        when one exists; otherwise the piece's own boundary
 *                        (there's nothing else to cut on).
 *     "14" SEW_LINE    — the net/stitch boundary (piece.points as drawn). Only
 *                        emitted when it differs from layer "1", i.e. only when
 *                        a seam allowance exists — otherwise layer "1" already
 *                        is the net line and a duplicate would be redundant.
 *     "7"  GRAIN_LINE
 *     "4"  NOTCHES
 *     "8"  INTERNAL LINES — dart legs and inner lines (hip line…)
 *     "15" ANNOTATION TEXT — piece name, how many to cut, size, and the piece's notes
 *   Layers the spec also defines (turn/curve points, grade reference, mirror,
 *   stripe/plaid reference, internal cutouts, drill holes, specialized
 *   notch/quality-curve layers 80-87) aren't populated.
 *
 * Both schemes emit an `$INSUNITS` header (4 = millimeters) so a reader doesn't
 * have to guess the drawing's units — previously absent regardless of scheme.
 * Units: mm (DXF drawing units); variant R12 or R2000. DXF's y axis points up, the app's
 * down, so y is negated on the way out: pieces open the right way up, not mirrored.
 */
import type { PatternPiece, Notch } from '../types/visual'
import { flattenPoints as flattenPath, pointAtSegmentT } from './geometry/flatten'
import type { XY } from './geometry/flatten'
import { getSeamAllowanceOffsetPolyline, interiorLabelPoint } from './visualEngine'
import { cutText } from '../utils/pieceLabel'
import { dartWedge } from './pieceRendering'

export type DxfLayerScheme = 'named' | 'astm'

const ASTM_LAYERS = {
  boundary: '1',
  sewLine: '14',
  grainLine: '7',
  notch: '4',
  internal: '8',
  text: '15',
} as const

const NAMED_LAYERS = {
  boundary: 'PATTERN',
  sewLine: 'SEAM_ALLOW', // named scheme keeps its original meaning: this is the *offset* layer, not the sew line.
  grainLine: 'GRAINLINE',
  notch: 'NOTCH',
  internal: 'INTERNAL',
  text: 'TEXT',
} as const

function polylineEntity(layer: string, pts: XY[], closed: boolean): string {
  // DXF R12 POLYLINE/VERTEX/SEQEND.
  const parts: string[] = []
  parts.push('0', 'POLYLINE')
  parts.push('8', layer)
  parts.push('66', '1') // vertices follow
  parts.push('70', closed ? '1' : '0') // closed flag
  for (const p of pts) {
    parts.push('0', 'VERTEX')
    parts.push('8', layer)
    parts.push('10', `${round(p.x)}`)
    parts.push('20', `${round(-p.y)}`)
    parts.push('30', '0')
  }
  parts.push('0', 'SEQEND')
  parts.push('8', layer)
  return parts.join('\n') + '\n'
}

function lwPolylineEntity(layer: string, pts: XY[], closed: boolean): string {
  // DXF R2000+ LWPOLYLINE.
  const parts: string[] = []
  parts.push('0', 'LWPOLYLINE')
  parts.push('8', layer)
  parts.push('90', String(pts.length))
  parts.push('70', closed ? '1' : '0')
  for (const p of pts) {
    parts.push('10', `${round(p.x)}`)
    parts.push('20', `${round(-p.y)}`)
  }
  return parts.join('\n') + '\n'
}

function lineEntity(layer: string, a: XY, b: XY): string {
  const parts: string[] = []
  parts.push('0', 'LINE')
  parts.push('8', layer)
  parts.push('10', `${round(a.x)}`)
  parts.push('20', `${round(-a.y)}`)
  parts.push('30', '0')
  parts.push('11', `${round(b.x)}`)
  parts.push('21', `${round(-b.y)}`)
  parts.push('31', '0')
  return parts.join('\n') + '\n'
}

function textEntity(layer: string, at: XY, height: number, text: string): string {
  // Plain TEXT (R12-safe). DXF strings are single-line, with no control characters; labels stay
  // English (see `cutText`), since cutting-room software reads them in the file’s own code page.
  const clean = text.replace(/[\r\n\t]+/g, ' ').trim()
  if (!clean) return ''
  const parts: string[] = []
  parts.push('0', 'TEXT')
  parts.push('8', layer)
  parts.push('10', `${round(at.x)}`)
  parts.push('20', `${round(-at.y)}`)
  parts.push('30', '0')
  parts.push('40', `${height}`)
  parts.push('1', clean)
  return parts.join('\n') + '\n'
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}

function notchPosition(piece: PatternPiece, notch: Notch): { p: XY; tangent: XY } | null {
  const pts = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === notch.pointId)
  if (i < 0 || i >= segCount) return null
  const a = pts[i]
  const b = pts[(i + 1) % n]
  const t = Math.max(0, Math.min(1, notch.t))
  const p = pointAtSegmentT(a, b, t)
  const p2 = pointAtSegmentT(a, b, Math.min(1, t + 0.02))
  const tangent = { x: p2.x - p.x, y: p2.y - p.y }
  return { p, tangent }
}

export function piecesToDxf(
  pieces: PatternPiece[],
  opts?: {
    includeGrainlines?: boolean
    includeNotches?: boolean
    curveSegments?: number
    includeSeamAllowance?: boolean
    variant?: 'R12' | 'R2000'
    layerScheme?: DxfLayerScheme
    /** Piece name, cutting instructions, size and notes as text. Default true. */
    includeLabels?: boolean
  }
): string {
  const includeGrainlines = opts?.includeGrainlines ?? true
  const includeNotches = opts?.includeNotches ?? true
  const curveSegments = Math.max(6, Math.min(80, opts?.curveSegments ?? 18))
  const includeSeamAllowance = opts?.includeSeamAllowance ?? true
  const includeLabels = opts?.includeLabels ?? true
  const variant = opts?.variant ?? 'R12'
  const scheme = opts?.layerScheme ?? 'named'
  const layers = scheme === 'astm' ? ASTM_LAYERS : NAMED_LAYERS
  const polyline = (layer: string, pts: XY[], closed: boolean) =>
    variant === 'R2000' ? lwPolylineEntity(layer, pts, closed) : polylineEntity(layer, pts, closed)

  const header = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER',
    '1', variant === 'R2000' ? 'AC1015' : 'AC1009',
    '9', '$INSUNITS',
    '70', '4', // 4 = millimeters
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ].join('\n') + '\n'

  const entities: string[] = []
  for (const piece of pieces) {
    const basePts = flattenPath(piece.points, piece.closed, curveSegments)
    const offsetResult =
      includeSeamAllowance && piece.closed && piece.points.length >= 2 ? getSeamAllowanceOffsetPolyline(piece) : null
    const hasOffset = !!offsetResult && offsetResult.pts.length >= 2

    if (scheme === 'astm') {
      // Layer "1" is the required cut boundary: the offset when one exists, else the piece itself.
      if (hasOffset) {
        entities.push(polyline(layers.boundary, offsetResult!.pts, true))
        entities.push(polyline(layers.sewLine, basePts, piece.closed))
      } else if (basePts.length >= 2) {
        entities.push(polyline(layers.boundary, basePts, piece.closed))
      }
    } else {
      if (basePts.length >= 2) {
        entities.push(polyline(layers.boundary, basePts, piece.closed))
      }
      if (hasOffset) {
        entities.push(polyline(layers.sewLine, offsetResult!.pts, true))
      }
    }

    if (includeGrainlines && piece.grainLine) {
      entities.push(lineEntity(layers.grainLine, piece.grainLine.from, piece.grainLine.to))
    }
    // Darts (the V of the two legs) and inner lines such as the hip line.
    for (const dart of piece.darts ?? []) {
      const w = dartWedge(piece, dart)
      if (w) entities.push(polyline(layers.internal, [w.leg1, w.dartPoint, w.leg2], false))
    }
    for (const path of piece.internalPaths ?? []) {
      if (path.length >= 2) entities.push(polyline(layers.internal, flattenPath(path, false, curveSegments), false))
    }
    if (includeNotches && (piece.notches?.length ?? 0) > 0) {
      for (const notch of piece.notches) {
        const np = notchPosition(piece, notch)
        if (!np) continue
        const tx = np.tangent.x
        const ty = np.tangent.y
        const tl = Math.hypot(tx, ty) || 1
        const ux = tx / tl
        const uy = ty / tl
        const nLeft = { x: -uy, y: ux }
        const nRight = { x: uy, y: -ux }
        const nn = notch.side === 'left' ? nLeft : nRight
        const a = { x: np.p.x + nn.x * 2, y: np.p.y + nn.y * 2 }
        const b = { x: np.p.x + nn.x * 10, y: np.p.y + nn.y * 10 }
        entities.push(lineEntity(layers.notch, a, b))
      }
    }
  }

  if (includeLabels) {
    for (const piece of pieces) {
      if (!piece.closed || piece.points.length < 3) continue
      const at = interiorLabelPoint(piece)
      const lines = [piece.name || 'Piece', cutText(piece, true), piece.labelSize ? `Size ${piece.labelSize}` : '']
      lines.forEach((line, i) => {
        entities.push(textEntity(layers.text, { x: at.x, y: at.y + i * 8 }, i === 0 ? 6 : 4, line))
      })
      for (const a of piece.pieceAnnotations ?? []) entities.push(textEntity(layers.text, a, 3, a.text))
    }
  }

  const footer = ['0', 'ENDSEC', '0', 'EOF'].join('\n') + '\n'
  return header + entities.join('') + footer
}
