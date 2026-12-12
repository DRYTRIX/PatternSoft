import type { PathPoint, PatternPiece } from '../types/visual'
import { createPieceId, createPointId } from '../types/visual'
import { getBounds } from './visualEngine'

/**
 * Parse SVG path `d` into points (supports M/L/H/V/C/S/Q/T/Z and relative commands).
 *
 * Note: This is intentionally "good enough" for pattern-template SVGs and simple exported
 * paths, not a full SVG spec implementation.
 * We approximate arc commands (A/a) by converting them to cubic Beziers.
 */
function tokenizePathData(d: string): Array<{ t: 'cmd'; v: string } | { t: 'num'; v: number }> {
  const out: Array<{ t: 'cmd'; v: string } | { t: 'num'; v: number }> = []
  const re = /([a-zA-Z])|([-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?)/g
  const cleaned = d.replace(/,/g, ' ')
  let m: RegExpExecArray | null
  while ((m = re.exec(cleaned)) != null) {
    if (m[1]) out.push({ t: 'cmd', v: m[1] })
    else if (m[2]) out.push({ t: 'num', v: Number(m[2]) })
  }
  return out
}

function ensureCurve(pt: PathPoint): NonNullable<PathPoint['curve']> {
  if (pt.curve) return pt.curve
  pt.curve = { in: { x: pt.x, y: pt.y }, out: { x: pt.x, y: pt.y } }
  return pt.curve
}

type CubicSeg = { x1: number; y1: number; x2: number; y2: number; x: number; y: number }

function clamp01(v: number): 0 | 1 {
  return v ? 1 : 0
}

function arcToCubicSegments(
  x0: number,
  y0: number,
  rx0: number,
  ry0: number,
  xAxisRotationDeg: number,
  largeArcFlagNum: number,
  sweepFlagNum: number,
  x: number,
  y: number
): CubicSeg[] {
  // Based on the SVG arc implementation notes:
  // https://www.w3.org/TR/SVG/implnote.html#ArcImplementationNotes
  const segs: CubicSeg[] = []
  if (x0 === x && y0 === y) return segs

  let rx = Math.abs(rx0)
  let ry = Math.abs(ry0)
  if (!rx || !ry) {
    // Degenerate radii -> treat as a straight line (no cubic segments here).
    return segs
  }

  const largeArcFlag = clamp01(largeArcFlagNum)
  const sweepFlag = clamp01(sweepFlagNum)
  const phi = (xAxisRotationDeg * Math.PI) / 180
  const cosPhi = Math.cos(phi)
  const sinPhi = Math.sin(phi)

  // Step 1: Compute (x1', y1')
  const dx2 = (x0 - x) / 2
  const dy2 = (y0 - y) / 2
  const x1p = cosPhi * dx2 + sinPhi * dy2
  const y1p = -sinPhi * dx2 + cosPhi * dy2

  // Step 2: Ensure radii are large enough
  const rx2 = rx * rx
  const ry2 = ry * ry
  const x1p2 = x1p * x1p
  const y1p2 = y1p * y1p
  const lambda = x1p2 / rx2 + y1p2 / ry2
  if (lambda > 1) {
    const s = Math.sqrt(lambda)
    rx *= s
    ry *= s
  }

  // Step 3: Compute (cx', cy')
  const rx2b = rx * rx
  const ry2b = ry * ry
  const num = rx2b * ry2b - rx2b * y1p2 - ry2b * x1p2
  const den = rx2b * y1p2 + ry2b * x1p2
  const coefBase = den === 0 ? 0 : Math.sqrt(Math.max(0, num / den))
  const sign = largeArcFlag === sweepFlag ? -1 : 1
  const coef = sign * coefBase
  const cxp = coef * ((rx * y1p) / ry)
  const cyp = coef * (-(ry * x1p) / rx)

  // Step 4: Compute (cx, cy)
  const cx = cosPhi * cxp - sinPhi * cyp + (x0 + x) / 2
  const cy = sinPhi * cxp + cosPhi * cyp + (y0 + y) / 2

  // Step 5: Compute start angle and sweep (delta)
  const ux = (x1p - cxp) / rx
  const uy = (y1p - cyp) / ry
  const vx = (-x1p - cxp) / rx
  const vy = (-y1p - cyp) / ry

  const theta1 = Math.atan2(uy, ux)
  let delta = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  if (!sweepFlag && delta > 0) delta -= 2 * Math.PI
  if (sweepFlag && delta < 0) delta += 2 * Math.PI

  // Split into segments of <= 90 degrees
  const segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)))
  const step = delta / segments

  const pointAt = (t: number) => ({
    x: cx + rx * cosPhi * Math.cos(t) - ry * sinPhi * Math.sin(t),
    y: cy + rx * sinPhi * Math.cos(t) + ry * cosPhi * Math.sin(t),
  })
  const derivAt = (t: number) => ({
    x: -rx * cosPhi * Math.sin(t) - ry * sinPhi * Math.cos(t),
    y: -rx * sinPhi * Math.sin(t) + ry * cosPhi * Math.cos(t),
  })

  for (let i = 0; i < segments; i++) {
    const t1 = theta1 + i * step
    const t2 = t1 + step
    const p1 = pointAt(t1)
    const p2 = pointAt(t2)
    const d1 = derivAt(t1)
    const d2 = derivAt(t2)
    const k = (4 / 3) * Math.tan((t2 - t1) / 4)
    const c1 = { x: p1.x + k * d1.x, y: p1.y + k * d1.y }
    const c2 = { x: p2.x - k * d2.x, y: p2.y - k * d2.y }
    segs.push({ x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y, x: p2.x, y: p2.y })
  }

  return segs
}

function parseSvgPathToPiece(d: string): { points: PathPoint[]; closed: boolean; hadUnsupportedCommands: boolean } {
  const tokens = tokenizePathData(d.trim())
  const points: PathPoint[] = []
  let closed = false
  let hadUnsupportedCommands = false

  let i = 0
  let cmd = 'M'

  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0

  let lastCubicCtrl2: { x: number; y: number } | null = null
  let lastQuadCtrl: { x: number; y: number } | null = null
  let lastCmdWasCubic = false
  let lastCmdWasQuad = false

  const takeNumber = (): number | null => {
    const t = tokens[i]
    if (!t || t.t !== 'num') return null
    i++
    return t.v
  }

  const addPoint = (x: number, y: number): PathPoint => {
    cx = x
    cy = y
    const pt: PathPoint = { id: createPointId(), x, y }
    points.push(pt)
    return pt
  }

  const currentPoint = (): PathPoint | null => points.length ? points[points.length - 1] : null

  while (i < tokens.length) {
    const t = tokens[i]
    if (t?.t === 'cmd') {
      cmd = t.v
      i++
      if (cmd.toUpperCase() === 'Z') {
        closed = true
        cx = sx
        cy = sy
        lastCubicCtrl2 = null
        lastQuadCtrl = null
        lastCmdWasCubic = false
        lastCmdWasQuad = false
      }
      continue
    }
    const upper = cmd.toUpperCase()
    const rel = cmd !== upper

    const moveTo = (x: number, y: number) => {
      addPoint(x, y)
      sx = x
      sy = y
    }

    const lineTo = (x: number, y: number) => {
      addPoint(x, y)
    }

    const cubicTo = (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => {
      const prev = currentPoint()
      if (!prev) {
        moveTo(x, y)
        lastCubicCtrl2 = { x: x2, y: y2 }
        lastCmdWasCubic = true
        lastCmdWasQuad = false
        return
      }
      const prevCurve = ensureCurve(prev)
      prevCurve.out = { x: x1, y: y1 }

      const curr = addPoint(x, y)
      const currCurve = ensureCurve(curr)
      currCurve.in = { x: x2, y: y2 }

      lastCubicCtrl2 = { x: x2, y: y2 }
      lastCmdWasCubic = true
      lastCmdWasQuad = false
    }

    const quadTo = (qx: number, qy: number, x: number, y: number) => {
      // Convert quadratic Bezier into cubic
      const p0 = { x: cx, y: cy }
      const p1 = { x: qx, y: qy }
      const p2 = { x, y }
      const c1 = { x: p0.x + (2 / 3) * (p1.x - p0.x), y: p0.y + (2 / 3) * (p1.y - p0.y) }
      const c2 = { x: p2.x + (2 / 3) * (p1.x - p2.x), y: p2.y + (2 / 3) * (p1.y - p2.y) }
      cubicTo(c1.x, c1.y, c2.x, c2.y, p2.x, p2.y)
      lastQuadCtrl = p1
      lastCmdWasQuad = true
      lastCmdWasCubic = false
    }

    if (upper === 'M') {
      const x0 = takeNumber()
      const y0 = takeNumber()
      if (x0 == null || y0 == null) break
      const x = rel ? cx + x0 : x0
      const y = rel ? cy + y0 : y0
      moveTo(x, y)
      lastCubicCtrl2 = null
      lastQuadCtrl = null
      lastCmdWasCubic = false
      lastCmdWasQuad = false

      // Subsequent coordinate pairs are treated as implicit L commands
      cmd = rel ? 'l' : 'L'
      continue
    }

    if (upper === 'L') {
      const x0 = takeNumber()
      const y0 = takeNumber()
      if (x0 == null || y0 == null) break
      const x = rel ? cx + x0 : x0
      const y = rel ? cy + y0 : y0
      lineTo(x, y)
      lastCubicCtrl2 = null
      lastQuadCtrl = null
      lastCmdWasCubic = false
      lastCmdWasQuad = false
      continue
    }

    if (upper === 'H') {
      const x0 = takeNumber()
      if (x0 == null) break
      const x = rel ? cx + x0 : x0
      lineTo(x, cy)
      lastCubicCtrl2 = null
      lastQuadCtrl = null
      lastCmdWasCubic = false
      lastCmdWasQuad = false
      continue
    }

    if (upper === 'V') {
      const y0 = takeNumber()
      if (y0 == null) break
      const y = rel ? cy + y0 : y0
      lineTo(cx, y)
      lastCubicCtrl2 = null
      lastQuadCtrl = null
      lastCmdWasCubic = false
      lastCmdWasQuad = false
      continue
    }

    if (upper === 'C') {
      const x1 = takeNumber()
      const y1 = takeNumber()
      const x2 = takeNumber()
      const y2 = takeNumber()
      const x3 = takeNumber()
      const y3 = takeNumber()
      if (x1 == null || y1 == null || x2 == null || y2 == null || x3 == null || y3 == null) break
      const ax1 = rel ? cx + x1 : x1
      const ay1 = rel ? cy + y1 : y1
      const ax2 = rel ? cx + x2 : x2
      const ay2 = rel ? cy + y2 : y2
      const ax = rel ? cx + x3 : x3
      const ay = rel ? cy + y3 : y3
      cubicTo(ax1, ay1, ax2, ay2, ax, ay)
      continue
    }

    if (upper === 'S') {
      const x2 = takeNumber()
      const y2 = takeNumber()
      const x3 = takeNumber()
      const y3 = takeNumber()
      if (x2 == null || y2 == null || x3 == null || y3 == null) break
      const prevCtrl2 = lastCmdWasCubic && lastCubicCtrl2 ? lastCubicCtrl2 : { x: cx, y: cy }
      const x1 = 2 * cx - prevCtrl2.x
      const y1 = 2 * cy - prevCtrl2.y
      const ax2 = rel ? cx + x2 : x2
      const ay2 = rel ? cy + y2 : y2
      const ax = rel ? cx + x3 : x3
      const ay = rel ? cy + y3 : y3
      cubicTo(x1, y1, ax2, ay2, ax, ay)
      continue
    }

    if (upper === 'Q') {
      const qx0 = takeNumber()
      const qy0 = takeNumber()
      const x0 = takeNumber()
      const y0 = takeNumber()
      if (qx0 == null || qy0 == null || x0 == null || y0 == null) break
      const qx = rel ? cx + qx0 : qx0
      const qy = rel ? cy + qy0 : qy0
      const x = rel ? cx + x0 : x0
      const y = rel ? cy + y0 : y0
      quadTo(qx, qy, x, y)
      continue
    }

    if (upper === 'T') {
      const x0 = takeNumber()
      const y0 = takeNumber()
      if (x0 == null || y0 == null) break
      const x = rel ? cx + x0 : x0
      const y = rel ? cy + y0 : y0
      const prevQ = lastCmdWasQuad && lastQuadCtrl ? lastQuadCtrl : { x: cx, y: cy }
      const qx = 2 * cx - prevQ.x
      const qy = 2 * cy - prevQ.y
      quadTo(qx, qy, x, y)
      continue
    }

    if (upper === 'A') {
      const rx0 = takeNumber()
      const ry0 = takeNumber()
      const rot = takeNumber()
      const laf = takeNumber()
      const sf = takeNumber()
      const x0 = takeNumber()
      const y0 = takeNumber()
      if (rx0 == null || ry0 == null || rot == null || laf == null || sf == null || x0 == null || y0 == null) break
      const ax = rel ? cx + x0 : x0
      const ay = rel ? cy + y0 : y0
      if (!rx0 || !ry0) {
        lineTo(ax, ay)
        lastCubicCtrl2 = null
        lastQuadCtrl = null
        lastCmdWasCubic = false
        lastCmdWasQuad = false
        continue
      }
      const segs = arcToCubicSegments(cx, cy, rx0, ry0, rot, laf, sf, ax, ay)
      if (segs.length === 0) {
        // Fallback: if conversion yields nothing, treat as line.
        lineTo(ax, ay)
      } else {
        for (const s of segs) cubicTo(s.x1, s.y1, s.x2, s.y2, s.x, s.y)
      }
      continue
    }

    // Unsupported command — skip one token to avoid infinite loop.
    hadUnsupportedCommands = true
    i++
    lastCubicCtrl2 = null
    lastQuadCtrl = null
    lastCmdWasCubic = false
    lastCmdWasQuad = false
  }

  // If original `d` explicitly closes, treat as closed.
  if (/[zZ]\s*$/.test(d.trim())) closed = true

  return { points, closed, hadUnsupportedCommands }
}

export function parseSvgPathToPoints(d: string): PathPoint[] {
  return parseSvgPathToPiece(d).points
}

/**
 * Extract first path d from an SVG string.
 */
export function extractFirstPathD(svgString: string): string | null {
  const match = svgString.match(/<path[^>]*\sd="([^"]+)"/i)
  return match ? match[1] : null
}

/**
 * Extract all path `d` and optional `id` from an SVG string (an exported piece SVG typically
 * uses the path `id` for its part name).
 */
export function extractAllPathDs(svgString: string): string[]
export function extractAllPathDs(
  svgString: string,
  withIds: true
): Array<{ d: string; id?: string }>
export function extractAllPathDs(
  svgString: string,
  withIds?: boolean
): string[] | Array<{ d: string; id?: string }> {
  const result: Array<{ d: string; id?: string }> = []
  const tagRe = /<path\b([^>]*)>/gi
  let m: RegExpExecArray | null
  while ((m = tagRe.exec(svgString)) != null) {
    const attrs = m[1]
    const dMatch = attrs.match(/\bd=(["'])(.*?)\1/s)
    const idMatch = attrs.match(/\bid=(["'])([^"']*)\1/)
    const d = dMatch ? dMatch[2] : ''
    const id = idMatch ? idMatch[2].trim() : undefined
    if (d) result.push({ d, id: id || undefined })
  }
  if (withIds) return result
  return result.map((r) => r.d)
}

export function svgStringToPoints(svgString: string): PathPoint[] {
  const d = extractFirstPathD(svgString)
  if (!d) return []
  return parseSvgPathToPoints(d)
}

/**
 * Sanitize a string for use as a piece name (e.g. from SVG path id).
 */
function sanitizePieceName(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .replace(/^\s+|\s+$/g, '')
    .slice(0, 80)
}

/**
 * A closed path that ends back on its start point (`… L x0 y0 Z` or a final curve into the
 * start) has its start twice: merge the two, keeping the last point's incoming handle, so the
 * outline has no zero-length edge.
 */
export function mergeClosingDuplicate(points: PathPoint[], closed: boolean): PathPoint[] {
  if (!closed || points.length < 3) return points
  const first = points[0]
  const last = points[points.length - 1]
  if (Math.hypot(last.x - first.x, last.y - first.y) > 0.01) return points
  const inH = last.curve?.in
  const outH = first.curve?.out
  const merged: PathPoint =
    inH || outH
      ? { ...first, curve: { in: inH ?? { x: first.x, y: first.y }, out: outH ?? { x: first.x, y: first.y } } }
      : first
  return [merged, ...points.slice(1, -1)]
}

/**
 * Convert an SVG string to multiple PatternPieces (one piece per <path>).
 * Uses path `id` from the SVG as piece name when present.
 */
export function svgStringToPieces(svgString: string): { pieces: PatternPiece[]; hadUnsupportedCommands: boolean } {
  const entries = extractAllPathDs(svgString, true)
  let hadUnsupportedCommands = false
  const pieces = entries.map(({ d, id }, idx) => {
    const parsed = parseSvgPathToPiece(d)
    if (parsed.hadUnsupportedCommands) hadUnsupportedCommands = true
    const name =
      id && sanitizePieceName(id).length > 0 ? sanitizePieceName(id) : `Piece ${idx + 1}`
    return {
      id: createPieceId(),
      name,
      points: mergeClosingDuplicate(parsed.points, parsed.closed),
      closed: parsed.closed,
      seamAllowanceMm: 0,
      grainLine: null,
      grainLineLocked: false,
      notches: [],
      group: '',
    }
  })
  return { pieces, hadUnsupportedCommands }
}

/**
 * Translate a piece by (dx, dy). Mutates points and grainLine in place; returns the same piece.
 */
function translatePiece(piece: PatternPiece, dx: number, dy: number): PatternPiece {
  for (const pt of piece.points) {
    pt.x += dx
    pt.y += dy
    if (pt.curve) {
      pt.curve.in.x += dx
      pt.curve.in.y += dy
      pt.curve.out.x += dx
      pt.curve.out.y += dy
    }
  }
  if (piece.grainLine) {
    piece.grainLine.from.x += dx
    piece.grainLine.from.y += dy
    piece.grainLine.to.x += dx
    piece.grainLine.to.y += dy
  }
  return piece
}

/**
 * Deep-copy a piece (points and curve handles, grainLine) so translation does not mutate input.
 */
function copyPiece(piece: PatternPiece): PatternPiece {
  return {
    ...piece,
    points: piece.points.map((pt) => ({
      ...pt,
      curve: pt.curve
        ? {
            in: { x: pt.curve.in.x, y: pt.curve.in.y },
            out: { x: pt.curve.out.x, y: pt.curve.out.y },
          }
        : undefined,
    })),
    grainLine: piece.grainLine
      ? { from: { ...piece.grainLine.from }, to: { ...piece.grainLine.to } }
      : piece.grainLine,
  }
}

/**
 * Arrange pieces in a horizontal strip with fixed gap so they do not overlap.
 * Uses each piece's bounding box; places pieces left-to-right with gapMm between them.
 */
export function layoutPiecesWithSpacing(pieces: PatternPiece[], gapMm: number): PatternPiece[] {
  if (pieces.length === 0 || gapMm < 0) return pieces
  let currentX = 0
  const result: PatternPiece[] = []
  for (const piece of pieces) {
    const b = getBounds(piece)
    const w = b.maxX - b.minX
    const dx = currentX - b.minX
    const dy = -b.minY
    result.push(translatePiece(copyPiece(piece), dx, dy))
    currentX += w + gapMm
  }
  return result
}
