import type { Dart, Notch, NotchType, PathPoint, PatternPiece } from '../types/visual'
import { flattenPoints, getBoundsForPieces, getEffectiveSeamAllowance, interiorLabelPoint } from './visualEngine'
import { pointAtSegmentT } from './geometry/flatten'
import { tName } from '../i18n'
import type { XY } from './geometry/flatten'

export type { XY }

const DEFAULT_NOTCH_DEPTH_MM = 5

export function notchLine(piece: PatternPiece, notch: Notch): { a: XY; b: XY } | null {
  const geom = notchGeometry(piece, notch)
  if (!geom) return null
  const { p, normal } = geom
  return {
    a: { x: p.x + normal.x * 2, y: p.y + normal.y * 2 },
    b: { x: p.x + normal.x * 10, y: p.y + normal.y * 10 },
  }
}

/** Result of resolving a notch position and directions (for path drawing). */
export interface NotchGeometry {
  /** Point on the piece edge. */
  p: XY
  /** Unit tangent along edge (direction of travel). */
  tangent: XY
  /** Unit normal inward (perpendicular to tangent, into piece). */
  normal: XY
}

/**
 * Resolves notch position and tangent/normal. Returns null if segment not found.
 * Used by notchLine and notchPath.
 */
export function notchGeometry(piece: PatternPiece, notch: Notch): NotchGeometry | null {
  const pts: PathPoint[] = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === notch.pointId)
  if (i < 0 || i >= segCount) return null
  const a0 = pts[i]
  const b0 = pts[(i + 1) % n]
  const t = Math.max(0, Math.min(1, notch.t))
  const p = pointAtSegmentT(a0, b0, t)
  const p2 = pointAtSegmentT(a0, b0, Math.min(1, t + 0.02))
  let tx = p2.x - p.x
  let ty = p2.y - p.y
  const tl = Math.hypot(tx, ty) || 1
  tx /= tl
  ty /= tl
  const nLeft = { x: -ty, y: tx }
  const nRight = { x: ty, y: -tx }
  const normal = notch.side === 'left' ? nLeft : nRight
  return { p, tangent: { x: tx, y: ty }, normal }
}

/**
 * Returns SVG path `d` for the notch shape (V, U, or diamond).
 * Uses depthMm (default 5mm) and type (default 'v').
 */
export function notchPath(piece: PatternPiece, notch: Notch): string | null {
  const geom = notchGeometry(piece, notch)
  if (!geom) return null
  const { p, tangent, normal } = geom
  const depth = Number.isFinite(notch.depthMm) && notch.depthMm! > 0 ? notch.depthMm! : DEFAULT_NOTCH_DEPTH_MM
  const type: NotchType = notch.type ?? 'v'

  const add = (a: XY, b: XY): XY => ({ x: a.x + b.x, y: a.y + b.y })
  const mul = (a: XY, k: number): XY => ({ x: a.x * k, y: a.y * k })

  if (type === 'v') {
    const halfW = depth * 0.5
    const tip = add(p, mul(normal, depth))
    const leg1 = add(tip, mul(tangent, -halfW))
    const leg2 = add(tip, mul(tangent, halfW))
    return `M ${p.x} ${p.y} L ${leg1.x} ${leg1.y} M ${p.x} ${p.y} L ${leg2.x} ${leg2.y}`
  }

  if (type === 'u') {
    const halfW = depth
    const a = add(p, mul(tangent, -halfW))
    const b = add(p, add(mul(normal, depth), mul(tangent, -halfW)))
    const c = add(p, add(mul(normal, depth), mul(tangent, halfW)))
    const d = add(p, mul(tangent, halfW))
    return `M ${a.x} ${a.y} L ${b.x} ${b.y} L ${c.x} ${c.y} L ${d.x} ${d.y}`
  }

  if (type === 'diamond') {
    const halfW = depth * 0.5
    const tip = add(p, mul(normal, depth))
    const midR = add(p, add(mul(normal, depth * 0.5), mul(tangent, halfW)))
    const midL = add(p, add(mul(normal, depth * 0.5), mul(tangent, -halfW)))
    return `M ${p.x} ${p.y} L ${midR.x} ${midR.y} L ${tip.x} ${tip.y} L ${midL.x} ${midL.y} Z`
  }

  return null
}

/** Dart wedge: apex = centre of the dart mouth on the edge, dart point inward, legs on the edge either side. */
export function dartWedge(piece: PatternPiece, dart: Dart): { apex: XY; dartPoint: XY; leg1: XY; leg2: XY } | null {
  const pts: PathPoint[] = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === dart.pointId)
  if (i < 0 || i >= segCount) return null
  const a0 = pts[i]
  const b0 = pts[(i + 1) % n]
  const t = Math.max(0, Math.min(1, dart.t))
  const apex = pointAtSegmentT(a0, b0, t)
  const apex2 = pointAtSegmentT(a0, b0, Math.min(1, t + 0.02))
  const tx = apex2.x - apex.x
  const ty = apex2.y - apex.y
  const tl = Math.hypot(tx, ty) || 1
  const ux = tx / tl
  const uy = ty / tl
  const nLeft = { x: -uy, y: ux }
  const nRight = { x: uy, y: -ux }
  const side = dart.side === 'left' ? nLeft : nRight
  const tilt = ((dart.tiltDeg ?? 0) * Math.PI) / 180
  const nn = tilt ? { x: side.x * Math.cos(tilt) - side.y * Math.sin(tilt), y: side.x * Math.sin(tilt) + side.y * Math.cos(tilt) } : side
  const halfW = dart.widthMm / 2
  const dartPoint = { x: apex.x + nn.x * dart.lengthMm, y: apex.y + nn.y * dart.lengthMm }
  // The dart's two legs open *along* the seam line (either side of the apex) and meet at the
  // dart point inside the piece — a V whose mouth sits on the edge, as drawn on paper patterns.
  const leg1 = { x: apex.x - ux * halfW, y: apex.y - uy * halfW }
  const leg2 = { x: apex.x + ux * halfW, y: apex.y + uy * halfW }
  return { apex, dartPoint, leg1, leg2 }
}

export function expandBoundsForSeamAllowance(pieces: PatternPiece[]): {
  minX: number
  minY: number
  maxX: number
  maxY: number
} {
  const b = getBoundsForPieces(pieces)
  let maxSa = 0
  for (const p of pieces) {
    const effective = getEffectiveSeamAllowance(p)
    maxSa = Math.max(maxSa, effective.defaultMm)
    for (const v of Object.values(effective.perSegment))
      maxSa = Math.max(maxSa, Number(v) || 0)
  }
  if (maxSa <= 0) return b
  return {
    minX: b.minX - maxSa,
    minY: b.minY - maxSa,
    maxX: b.maxX + maxSa,
    maxY: b.maxY + maxSa,
  }
}

/** Distance from segment a–b to an axis-aligned box (0 when they touch or cross). */
function segBoxDist(a: XY, b: XY, box: { minX: number; minY: number; maxX: number; maxY: number }): number {
  const inBox = (p: XY) => p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY
  if (inBox(a) || inBox(b)) return 0
  const corners: XY[] = [
    { x: box.minX, y: box.minY },
    { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY },
    { x: box.minX, y: box.maxY },
  ]
  const cross = (p: XY, q: XY, r: XY) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  for (let k = 0; k < 4; k++) {
    const c = corners[k]
    const d = corners[(k + 1) % 4]
    if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0
  }
  const ptSeg = (p: XY, u: XY, v: XY) => {
    const dx = v.x - u.x
    const dy = v.y - u.y
    const l2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((p.x - u.x) * dx + (p.y - u.y) * dy) / l2))
    return Math.hypot(p.x - (u.x + t * dx), p.y - (u.y + t * dy))
  }
  const boxPt = (p: XY) => Math.hypot(Math.max(box.minX - p.x, 0, p.x - box.maxX), Math.max(box.minY - p.y, 0, p.y - box.maxY))
  return Math.min(boxPt(a), boxPt(b), ...corners.map((c) => ptSeg(c, a, b)))
}

/**
 * Where a printed piece label goes (the centre of its text): a spot inside the outline where a
 * `boxW` × `boxH` label keeps as far as it can from the edges, darts, the grainline and internal
 * lines (hip line, fold lines), so the name never sits on a line you cut, fold or sew. Without a
 * size it falls back to the deepest point inside the piece.
 */
export function pieceLabelSpot(piece: PatternPiece, boxW = 0, boxH = 0): XY {
  const { x, y } = pieceLabelPlacement(piece, boxW, boxH)
  return { x, y }
}

/**
 * Like pieceLabelSpot, plus whether the label there touches nothing (`clear`), so callers can
 * try a smaller label when a piece is too narrow. When no spot is clear it picks the one that
 * crosses the fewest lines — a dart or grainline counts more than the outline.
 */
export function pieceLabelPlacement(piece: PatternPiece, boxW = 0, boxH = 0): XY & { clear: boolean } {
  const avoid: Array<[XY, XY]> = []
  for (const d of piece.darts ?? []) {
    const w = dartWedge(piece, d)
    if (!w) continue
    avoid.push([w.leg1, w.dartPoint], [w.leg2, w.dartPoint])
  }
  if (piece.grainLine) avoid.push([piece.grainLine.from, piece.grainLine.to])
  for (const path of piece.internalPaths ?? []) {
    const flat = flattenPoints(path, false)
    for (let k = 1; k < flat.length; k++) avoid.push([flat[k - 1], flat[k]])
  }
  const fallback = interiorLabelPoint(piece, avoid)
  if (!(boxW > 0 && boxH > 0) || !piece.closed || piece.points.length < 3) return { ...fallback, clear: true }
  const poly = flattenPoints(piece.points, true)
  const edges: Array<[XY, XY]> = []
  for (let k = 0; k < poly.length; k++) edges.push([poly[k], poly[(k + 1) % poly.length]])
  const inside = (x: number, y: number) => {
    let c = false
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]
      const d = poly[j]
      if (a.y > y !== d.y > y && x < ((d.x - a.x) * (y - a.y)) / (d.y - a.y) + a.x) c = !c
    }
    return c
  }
  const cap = boxH * 1.5
  const segInfo = [
    ...avoid.map(([p, q]) => ({ p, q, avoid: true })),
    ...edges.map(([p, q]) => ({ p, q, avoid: false })),
  ].map((sg) => ({ ...sg, minX: Math.min(sg.p.x, sg.q.x), maxX: Math.max(sg.p.x, sg.q.x), minY: Math.min(sg.p.y, sg.q.y), maxY: Math.max(sg.p.y, sg.q.y) }))
  const b = getBoundsForPieces([piece])
  const mid = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
  const diag = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) || 1
  const score = (c: XY) => {
    const box = { minX: c.x - boxW / 2, maxX: c.x + boxW / 2, minY: c.y - boxH / 2, maxY: c.y + boxH / 2 }
    if (!inside(c.x, c.y)) return -Infinity
    const corners = [inside(box.minX, box.minY), inside(box.maxX, box.minY), inside(box.maxX, box.maxY), inside(box.minX, box.maxY)]
    const out = corners.filter((v) => !v).length
    let m = cap
    let hitsAvoid = 0
    let hitsEdge = 0
    for (const sg of segInfo) {
      // Lines further away than `cap` can't change the score: skip them cheaply.
      if (sg.minX - box.maxX > cap || box.minX - sg.maxX > cap || sg.minY - box.maxY > cap || box.minY - sg.maxY > cap) continue
      const d = segBoxDist(sg.p, sg.q, box)
      if (d === 0) {
        if (sg.avoid) hitsAvoid++
        else hitsEdge++
      }
      m = Math.min(m, d)
    }
    const near = 0.02 * Math.hypot(c.x - mid.x, c.y - mid.y)
    if (!out && !hitsAvoid && !hitsEdge) return m - near
    // Not clear: fewest lines crossed, darts/grainline worst, then nearest the middle.
    return -1000 * hitsAvoid - 300 * out - 100 * Math.min(hitsEdge, 3) - (near / diag) * 10
  }
  let best: XY = fallback
  let bestScore = score(fallback)
  const N = 18
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const c = { x: b.minX + ((b.maxX - b.minX) * i) / N, y: b.minY + ((b.maxY - b.minY) * j) / N }
      const sc = score(c)
      if (sc > bestScore) [best, bestScore] = [c, sc]
    }
  }
  // Clear spots score about zero or more; any crossing costs at least 100.
  return { ...best, clear: bestScore > -50 }
}

/** Grainline with an arrowhead at each end, as one SVG path (mm). */
export function grainlinePathD(g: { from: XY; to: XY }, headMm = 6): string {
  const dx = g.to.x - g.from.x
  const dy = g.to.y - g.from.y
  const L = Math.hypot(dx, dy)
  if (L < 1e-6) return ''
  const ux = dx / L
  const uy = dy / L
  const h = Math.min(headMm, L / 3)
  const w = h * 0.45
  const head = (tip: XY, dir: 1 | -1) => {
    const bx = tip.x - ux * h * dir
    const by = tip.y - uy * h * dir
    return `M ${bx - uy * w} ${by + ux * w} L ${tip.x} ${tip.y} L ${bx + uy * w} ${by - ux * w}`
  }
  return `M ${g.from.x} ${g.from.y} L ${g.to.x} ${g.to.y} ${head(g.to, 1)} ${head(g.from, -1)}`
}

/**
 * The marks a sewer copies onto the fabric besides the outline: inner lines (hip line, placement
 * lines) as SVG paths, and the notes written on the piece ("CF fold", "+ BP").
 */
export function pieceMarkings(piece: PatternPiece): { lines: string[]; notes: Array<{ x: number; y: number; text: string }> } {
  const lines: string[] = []
  for (const path of piece.internalPaths ?? []) {
    if (path.length < 2) continue
    const flat = flattenPoints(path, false)
    lines.push(flat.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' '))
  }
  const notes = (piece.pieceAnnotations ?? [])
    .filter((a) => a.text?.trim())
    .map((a) => ({ x: a.x, y: a.y, text: tName(a.text.trim()) }))
  return { lines, notes }
}
