/**
 * Small drafting toolkit for building finished pattern pieces in code: points with
 * absolute Bézier handles, notches/darts placed by distance, and curve-length measurement.
 *
 * Conventions (match the canvas/export code): mm, y grows downward, and every block piece is
 * traced clockwise on screen — so a notch/dart with side 'left' points *into* the piece.
 */
import type { Dart, Notch, PathPoint, PatternPiece, PieceAnnotation, Point2 } from '../../types/visual'
import { createPieceId, createPointId } from '../../types/visual'
import { flattenPoints } from '../geometry/flatten'

export type XY = Point2

export interface DraftPoint {
  x: number
  y: number
  /** Handle leaving this point toward the next (makes the outgoing segment a curve). */
  out?: XY
  /** Handle arriving at this point from the previous (makes the incoming segment a curve). */
  in?: XY
}

/**
 * Converts draft points to PathPoints. A segment A→B is a curve when A has `out` *or* B has
 * `in`; the missing handle is filled with the endpoint itself (a valid cubic), which keeps
 * the renderer's "both handles present" rule satisfied without forcing callers to spell out
 * degenerate handles.
 */
export function toPathPoints(pts: DraftPoint[], closed = true): PathPoint[] {
  const n = pts.length
  const curvedOut = pts.map((p, i) => {
    const next = pts[(i + 1) % n]
    if (!closed && i === n - 1) return false
    return !!p.out || !!next.in
  })
  return pts.map((p, i) => {
    const prevIdx = (i - 1 + n) % n
    const incomingCurved = (closed || i > 0) && curvedOut[prevIdx]
    const outgoingCurved = curvedOut[i]
    const base: PathPoint = { id: createPointId(), x: round(p.x), y: round(p.y) }
    if (incomingCurved || outgoingCurved) {
      // A missing handle is placed a third of the way along the chord to the neighbour: the
      // segment stays straight, but its tangent is well defined (a handle sitting on the
      // point itself has a zero-length tangent, which collapses seam allowance offsets).
      const prev = pts[prevIdx]
      const next = pts[(i + 1) % n]
      const third = (a: XY, b: XY): XY => ({ x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 })
      base.curve = {
        in: rnd(p.in ?? third(p, prev)),
        out: rnd(p.out ?? third(p, next)),
      }
    }
    return base
  })
}

function round(v: number): number {
  return Math.round(v * 100) / 100
}
function rnd(p: XY): XY {
  return { x: round(p.x), y: round(p.y) }
}

/** Length of segment i (points[i] → points[i+1]) including curves. */
export function segmentLength(points: PathPoint[], i: number): number {
  const a = points[i]
  const b = points[(i + 1) % points.length]
  const flat = flattenPoints([a, b], false, 60)
  let len = 0
  for (let k = 1; k < flat.length; k++) len += Math.hypot(flat[k].x - flat[k - 1].x, flat[k].y - flat[k - 1].y)
  return len
}

/** Length along consecutive segments [from, to) — e.g. a whole armhole made of two curves. */
export function pathLength(points: PathPoint[], fromSeg: number, toSegExclusive: number): number {
  let len = 0
  for (let i = fromSeg; i < toSegExclusive; i++) len += segmentLength(points, i)
  return len
}

/** Parameter t on segment i that sits `distMm` along it (by arc length). */
export function tAtDistance(points: PathPoint[], i: number, distMm: number): number {
  const a = points[i]
  const b = points[(i + 1) % points.length]
  const flat = flattenPoints([a, b], false, 120)
  const total = segmentLength(points, i)
  if (total <= 0) return 0
  const target = Math.max(0, Math.min(total, distMm))
  let acc = 0
  for (let k = 1; k < flat.length; k++) {
    const d = Math.hypot(flat[k].x - flat[k - 1].x, flat[k].y - flat[k - 1].y)
    if (acc + d >= target) {
      const local = d > 0 ? (target - acc) / d : 0
      return (k - 1 + local) / (flat.length - 1)
    }
    acc += d
  }
  return 1
}

let seq = 0
function uid(prefix: string): string {
  seq = (seq + 1) % 1e6
  return `${prefix}-${Date.now().toString(36)}-${seq}-${Math.random().toString(36).slice(2, 6)}`
}

/** Notch `distMm` along the outline starting at segment `segIndex` (walks into later segments). */
export function notchAt(points: PathPoint[], segIndex: number, distMm: number, type: Notch['type'] = 'v'): Notch {
  let seg = segIndex
  let d = Math.max(0, distMm)
  for (let guard = 0; guard < points.length; guard++) {
    const len = segmentLength(points, seg)
    if (d <= len || guard === points.length - 1) break
    d -= len
    seg = (seg + 1) % points.length
  }
  return { id: uid('notch'), pointId: points[seg].id, t: tAtDistance(points, seg, d), side: 'left', type, depthMm: 6 }
}

/** A double notch (back of armhole / sleeve cap, by convention), 6 mm apart. */
export function doubleNotchAt(points: PathPoint[], segIndex: number, distMm: number): Notch[] {
  return [notchAt(points, segIndex, distMm - 3), notchAt(points, segIndex, distMm + 3)]
}

export function dartAt(points: PathPoint[], segIndex: number, distMm: number, widthMm: number, lengthMm: number): Dart {
  return {
    id: uid('dart'),
    pointId: points[segIndex].id,
    t: tAtDistance(points, segIndex, distMm),
    widthMm: round(widthMm),
    lengthMm: round(lengthMm),
    side: 'left',
  }
}

export function label(x: number, y: number, text: string): PieceAnnotation {
  return { id: uid('ann'), x: round(x), y: round(y), text }
}

export interface PieceSpec {
  name: string
  points: PathPoint[]
  seamMm: number
  /** Segment index → allowance override (e.g. 0 on a fold, deeper hem). */
  seamPerSegment?: Record<number, number>
  /** What each edge is, by segment index ("Neckline", "Shoulder seam", "Hem"…). */
  edgeNames?: string[]
  grain: { from: XY; to: XY }
  notches?: Notch[]
  darts?: Dart[]
  annotations?: PieceAnnotation[]
  /** Internal construction lines (fold lines, hip line…). */
  internal?: XY[][]
  cutCount: number
  cutOnFold?: boolean
  sizeLabel?: string
  color?: string
}

export function buildPiece(spec: PieceSpec): PatternPiece {
  return {
    id: createPieceId(),
    name: spec.name,
    points: spec.points,
    closed: true,
    seamAllowanceMm: spec.seamMm,
    seamAllowance: { defaultMm: spec.seamMm, perSegment: spec.seamPerSegment ?? {}, cornerMode: 'miter' },
    grainLine: { from: rnd(spec.grain.from), to: rnd(spec.grain.to) },
    notches: spec.notches ?? [],
    edgeLabels: spec.edgeNames
      ? Object.fromEntries(spec.edgeNames.map((name, i) => [spec.points[i]?.id, name]).filter(([id, name]) => id && name))
      : undefined,
    darts: spec.darts ?? [],
    pieceAnnotations: spec.annotations ?? [],
    internalPaths: (spec.internal ?? []).map((line) => line.map((p) => ({ id: createPointId(), x: round(p.x), y: round(p.y) }))),
    cutCount: spec.cutCount,
    cutOnFold: spec.cutOnFold || undefined,
    labelSize: spec.sizeLabel,
    appearance: spec.color ? { color: spec.color, texture: 'solid' } : undefined,
  }
}

/** Shifts a piece so its bounding box starts at (x, y) — used to lay pieces side by side. */
export function translatePiece(piece: PatternPiece, dx: number, dy: number): PatternPiece {
  const mv = (p: XY): XY => ({ x: round(p.x + dx), y: round(p.y + dy) })
  return {
    ...piece,
    points: piece.points.map((p) => ({
      ...p,
      x: round(p.x + dx),
      y: round(p.y + dy),
      curve: p.curve ? { in: mv(p.curve.in), out: mv(p.curve.out) } : undefined,
    })),
    grainLine: piece.grainLine ? { from: mv(piece.grainLine.from), to: mv(piece.grainLine.to) } : piece.grainLine,
    pieceAnnotations: (piece.pieceAnnotations ?? []).map((a) => ({ ...a, ...mv(a) })),
    internalPaths: (piece.internalPaths ?? []).map((path) => path.map((p) => ({ ...p, ...mv(p) }))),
  }
}

export function boundsOf(piece: PatternPiece): { minX: number; minY: number; maxX: number; maxY: number } {
  const flat = flattenPoints(piece.points, true, 20)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of flat) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY }
}

/** Places pieces left-to-right with a gap (room for seam allowance), tops aligned at y = 0. */
export function arrangeInRow(pieces: PatternPiece[], gapMm = 60): PatternPiece[] {
  let cursor = 0
  return pieces.map((piece) => {
    const b = boundsOf(piece)
    const moved = translatePiece(piece, cursor - b.minX, -b.minY)
    cursor += b.maxX - b.minX + gapMm
    return moved
  })
}
