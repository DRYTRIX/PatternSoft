/**
 * How pieces are actually cut from fabric at home, and how much fabric that takes.
 *
 * Folded (the usual way): fabric is folded selvedge to selvedge and every piece is cut through
 * both layers, so a "Cut 2" piece is laid once (giving a mirrored pair), a "Cut 1 on fold"
 * piece once with its fold edge on the fold, a "Cut 4" piece twice. The usable width is half
 * the fabric, and x = 0 is the fold.
 *
 * Single layer: every copy is laid out separately; pairs alternate with mirrored copies, and
 * pieces cut on the fold are laid out unfolded (both halves).
 */
import type { PatternPiece } from '../../types/visual'
import { getBounds, mirrorPiece } from '../visualEngine'
import { autoNestBest, grainAlignRotationDeg, type Placement } from './autoNest'
import { applyPlacement, centerOf, cutOutline } from './placement'
import { decimal, t as tr } from '../../i18n'

type XY = { x: number; y: number }
const COPY_SEP = '::'

/** The original piece id of a layout copy (`front::2` → `front`). */
export function sourceIdOf(copyId: string): string {
  const i = copyId.indexOf(COPY_SEP)
  return i < 0 ? copyId : copyId.slice(0, i)
}

/** How many times a piece is laid on the fabric. */
export function layoutCopiesOf(piece: PatternPiece, folded: boolean): number {
  const cut = Math.max(1, Math.round(piece.cutCount ?? 1))
  if (piece.cutOnFold) return cut // a fold piece is cut against a fold either way
  return folded ? Math.ceil(cut / 2) : cut
}

/** Width actually available for laying pieces. */
export function layoutWidthMm(fabricWidthMm: number, folded: boolean): number {
  return folded ? fabricWidthMm / 2 : fabricWidthMm
}

/** An edge is straight when its curve handles (if any) lie on the line between its ends. */
const isStraight = (p: PatternPiece, i: number) => {
  const a = p.points[i]
  const b = p.points[(i + 1) % p.points.length]
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const off = (q: XY) => Math.abs((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) / L
  return (!a.curve || off(a.curve.out) < 0.3) && (!b.curve || off(b.curve.in) < 0.3)
}

/**
 * The edge of a "cut on fold" piece that goes on the fold: a straight edge without seam
 * allowance (the longest, if several), else the longest straight edge along the grainline.
 */
export function foldEdgeOf(piece: PatternPiece): { a: XY; b: XY } | null {
  const i = foldSegmentIndex(piece)
  if (i == null) return null
  const a = piece.points[i]
  const b = piece.points[(i + 1) % piece.points.length]
  return { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } }
}

/** Index of the segment that goes on the fold (see foldEdgeOf), or null. */
export function foldSegmentIndex(piece: PatternPiece): number | null {
  if (!piece.cutOnFold || !piece.closed || piece.points.length < 3) return null
  const n = piece.points.length
  const per = piece.seamAllowance?.perSegment ?? {}
  const seg = (i: number) => ({ a: piece.points[i], b: piece.points[(i + 1) % n] })
  const len = (i: number) => Math.hypot(seg(i).b.x - seg(i).a.x, seg(i).b.y - seg(i).a.y)
  let best = -1
  for (let i = 0; i < n; i++) if (per[i] === 0 && isStraight(piece, i) && (best < 0 || len(i) > len(best))) best = i
  if (best < 0 && piece.grainLine) {
    const g = piece.grainLine
    const ga = Math.atan2(g.to.y - g.from.y, g.to.x - g.from.x)
    for (let i = 0; i < n; i++) {
      if (!isStraight(piece, i)) continue
      const s = seg(i)
      const d = Math.abs(Math.sin(Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) - ga))
      if (d < 0.02 && (best < 0 || len(i) > len(best))) best = i
    }
  }
  return best < 0 ? null : best
}

function reflectAcross(a: XY, b: XY) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const L2 = dx * dx + dy * dy || 1
  return (p: XY): XY => {
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2
    const fx = a.x + t * dx
    const fy = a.y + t * dy
    return { x: 2 * fx - p.x, y: 2 * fy - p.y }
  }
}

/** A straight-edged outline opened out across its fold edge (both halves, one polygon). */
export function unfoldOutline(cut: PatternPiece, fold: { a: XY; b: XY }): PatternPiece | null {
  const pts = cut.points
  const n = pts.length
  const dx = fold.b.x - fold.a.x
  const dy = fold.b.y - fold.a.y
  const L = Math.hypot(dx, dy) || 1
  // Mitred corners can sit a hair past the fold line; treat them as on it.
  const onLine = (p: XY) => Math.abs((p.x - fold.a.x) * dy - (p.y - fold.a.y) * dx) / L < 1.5
  let k = -1
  let bestLen = 0
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % n]
    const l = Math.hypot(q.x - p.x, q.y - p.y)
    if (onLine(p) && onLine(q) && l > bestLen) [k, bestLen] = [i, l]
  }
  if (k < 0) return null
  // Grow the fold run to every consecutive vertex on the line, so none is mirrored back.
  let start = k
  let end = (k + 1) % n
  let guard = n
  while (guard-- > 0 && onLine(pts[(end + 1) % n]) && (end + 1) % n !== start) end = (end + 1) % n
  while (guard-- > 0 && onLine(pts[(start - 1 + n) % n]) && (start - 1 + n) % n !== end) start = (start - 1 + n) % n
  const reflect = reflectAcross(fold.a, fold.b)
  const len = ((start - end + n) % n) + 1
  const path = Array.from({ length: len }, (_, j) => pts[(end + j) % n])
  const back = [...path].reverse().slice(1, -1).map((p, j) => ({ id: `${p.id}-m${j}`, ...reflect(p) }))
  return { ...cut, points: [...path.map((p) => ({ id: p.id, x: p.x, y: p.y })), ...back] }
}

/** One piece as it is laid on the fabric. All parts share the id `${pieceId}::${n}`. */
export interface LayoutCopy {
  id: string
  sourceId: string
  /** The real piece (stitching line, grain, labels), mirrored for the second of a pair. */
  piece: PatternPiece
  /** What gets cut: the seam-allowance outline, opened out when a fold piece is unfolded. */
  cut: PatternPiece
  /** The other half of an unfolded fold piece (single layer only). */
  otherHalf?: PatternPiece
  /** Folded fabric: this piece's fold edge must lie on the fabric fold. */
  fold?: { a: XY; b: XY }
}

/** The piece reflected across a line (for drawing the other half of an unfolded piece). */
function mirrorAcross(piece: PatternPiece, fold: { a: XY; b: XY }): PatternPiece {
  const r = reflectAcross(fold.a, fold.b)
  return {
    ...piece,
    points: piece.points.map((pt) => ({
      ...pt,
      ...r(pt),
      curve: pt.curve ? { in: r(pt.curve.in), out: r(pt.curve.out) } : undefined,
    })),
    grainLine: undefined,
    notches: [],
    internalPaths: piece.internalPaths?.map((path) => path.map((pt) => ({ ...pt, ...r(pt), curve: undefined }))),
    pieceAnnotations: [],
  }
}

export function layoutCopies(pieces: PatternPiece[], folded: boolean): LayoutCopy[] {
  const out: LayoutCopy[] = []
  for (const p of pieces) {
    if (!p.closed || p.points.length < 3) continue
    const fold = foldEdgeOf(p)
    const n = layoutCopiesOf(p, folded)
    for (let k = 1; k <= n; k++) {
      const id = `${p.id}${COPY_SEP}${k}`
      const mirrored = !folded && !p.cutOnFold && k % 2 === 0
      const piece = { ...(mirrored ? mirrorPiece(p, 'h') : p), id }
      const cut = { ...cutOutline(piece), id }
      if (fold && !folded) {
        const open = unfoldOutline(cut, fold)
        if (open) {
          out.push({ id, sourceId: p.id, piece, cut: open, otherHalf: { ...mirrorAcross(piece, fold), id, name: '' } })
          continue
        }
      }
      out.push({ id, sourceId: p.id, piece, cut, fold: folded && fold ? fold : undefined })
    }
  }
  return out
}

/**
 * Rotation (0/90/180/270) that turns the fold edge vertical and onto the left of the outline,
 * preferring the grain-aligned one. Null when quarter turns can't put it there.
 */
function foldRotation(cut: PatternPiece, fold: { a: XY; b: XY }, respectGrain: boolean): { r: number; foldX: number } | null {
  const c = centerOf(cut)
  const g = grainAlignRotationDeg(cut, false)
  const order = respectGrain && g != null ? [g, (g + 180) % 360] : [0, 90, 180, 270]
  for (const r of order) {
    const pl: Placement = { pieceId: cut.id, x: 0, y: 0, rotationDeg: r }
    const t = applyPlacement({ ...cut, points: [...cut.points, { id: 'fa', ...fold.a }, { id: 'fb', ...fold.b }] }, pl, c)
    const fa = t.points[t.points.length - 2]
    const fb = t.points[t.points.length - 1]
    const minX = Math.min(...t.points.slice(0, -2).map((p) => p.x))
    if (Math.abs(fa.x - fb.x) < 0.5 && Math.abs(fa.x - minX) < 1.5) return { r, foldX: fa.x }
  }
  return null
}

const placedBounds = (cut: PatternPiece, pl: Placement) => getBounds(applyPlacement(cut, pl, centerOf(cut)))

/**
 * Lays every copy on the fabric (x across the width, y along the length). On folded fabric,
 * fold pieces go first, one under the other against the fold at x = 0; everything else is
 * nested beside them if it fits, else below them, whichever uses less fabric.
 */
export function nestForCutting(
  copies: LayoutCopy[],
  opts: { widthMm: number; gapMm: number; rotationAllowed?: boolean; mirrorAllowed?: boolean; respectGrain?: boolean }
): Placement[] {
  const gap = opts.gapMm
  const nest = (cuts: PatternPiece[], width: number, dx: number, dy: number) =>
    autoNestBest({
      pieces: cuts,
      sheetWidthMm: width,
      gapMm: gap,
      rotationAllowed: opts.rotationAllowed ?? true,
      mirrorAllowed: opts.mirrorAllowed ?? false,
      respectGrain: opts.respectGrain ?? true,
    }).map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }))
  const extent = (pls: Placement[], cuts: PatternPiece[]) =>
    cuts.reduce(
      (m, c) => {
        const pl = pls.find((p) => p.pieceId === c.id)
        if (!pl) return m
        const b = placedBounds(c, pl)
        return { maxX: Math.max(m.maxX, b.maxX), maxY: Math.max(m.maxY, b.maxY) }
      },
      { maxX: 0, maxY: 0 }
    )

  const column: Placement[] = []
  let colW = 0
  let y = 0
  const rest: PatternPiece[] = []
  for (const copy of copies) {
    const fr = copy.fold ? foldRotation(copy.cut, copy.fold, opts.respectGrain ?? true) : null
    if (fr == null) {
      rest.push(copy.cut)
      continue
    }
    const b0 = placedBounds(copy.cut, { pieceId: copy.id, x: 0, y: 0, rotationDeg: fr.r })
    // The fold line itself goes on x = 0 (a mitred corner may poke a hair past it).
    column.push({ pieceId: copy.id, x: -fr.foldX, y: y - b0.minY, rotationDeg: fr.r })
    colW = Math.max(colW, b0.maxX - fr.foldX)
    y += b0.maxY - b0.minY + gap
  }
  // Pieces that are not cut on the fold keep a gap from the left edge: on folded fabric that
  // edge is the fold, and a piece touching it would be cut joined to its mirror copy there.
  if (!column.length) return nest(rest, opts.widthMm - gap, gap, 0)
  if (!rest.length) return column
  const colH = y - gap

  const below = nest(rest, opts.widthMm - gap, gap, colH + gap)
  const besideW = opts.widthMm - colW - gap
  if (besideW >= 50) {
    const beside = nest(rest, besideW, colW + gap, 0)
    const e = extent(beside, rest)
    if (e.maxX <= opts.widthMm + 0.5 && Math.max(colH, e.maxY) <= extent(below, rest).maxY) {
      return [...column, ...beside]
    }
  }
  return [...column, ...below]
}

/**
 * Fabric length (mm) needed to cut every piece the right number of times, grain-true, at the
 * given fabric width. An estimate: a real cutter can usually squeeze a little more.
 */
export function estimateFabricLengthMm(
  pieces: PatternPiece[],
  fabricWidthMm: number,
  opts: { folded?: boolean; gapMm?: number; respectGrain?: boolean } = {}
): number | null {
  const folded = opts.folded ?? true
  const gap = opts.gapMm ?? 10
  const width = layoutWidthMm(fabricWidthMm, folded)
  const copies = layoutCopies(pieces, folded)
  if (!copies.length) return 0
  const placements = nestForCutting(copies, { widthMm: width, gapMm: gap, respectGrain: opts.respectGrain })
  let maxX = 0
  let maxY = 0
  for (const c of copies) {
    const pl = placements.find((p) => p.pieceId === c.id)
    if (!pl) continue
    const b = placedBounds(c.cut, pl)
    maxX = Math.max(maxX, b.maxX)
    maxY = Math.max(maxY, b.maxY)
  }
  if (maxX > width + 0.5) return null // some piece is wider than the fabric
  return maxY + gap
}

/** "1.3 m" / "1⅜ yd": rounded *up* to what a shop sells (10 cm, ⅛ yd). */
export function formatFabricLength(mm: number, units: 'mm' | 'cm' | 'in'): string {
  if (units === 'in') {
    const eighths = Math.ceil(mm / (914.4 / 8))
    const whole = Math.floor(eighths / 8)
    const fr = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][eighths % 8]
    return `${whole || !fr ? whole : ''}${fr} yd`
  }
  return `${decimal((Math.ceil(mm / 100) / 10).toFixed(1))} m`
}

/** Fabric widths a home sewist buys, in their units. */
export function commonFabricWidths(units: 'mm' | 'cm' | 'in'): { mm: number; label: string }[] {
  return units === 'in'
    ? [
        { mm: 1143, label: '45″' },
        { mm: 1524, label: '60″' },
      ]
    : [
        { mm: 1120, label: tr('112 cm') },
        { mm: 1500, label: tr('150 cm') },
      ]
}

/** Fusible interfacing is usually sold 90 cm (36″) wide. */
export const INTERFACING_WIDTH_MM = 900

/** The pieces cut from interfacing, each as many times as its interfacing count. */
export function interfacingPieces(pieces: PatternPiece[]): PatternPiece[] {
  return pieces
    .filter((p) => typeof p.interfacingCount === 'number' && p.interfacingCount > 0)
    .map((p) => ({ ...p, cutCount: p.interfacingCount }))
}

/**
 * Interfacing to buy (mm), or null when nothing is interfaced. Fusible interfacing is cut in a
 * single layer and (non-woven or knit) in any direction, so pieces may turn to fit.
 */
export function estimateInterfacingMm(pieces: PatternPiece[], widthMm = INTERFACING_WIDTH_MM): number | null {
  const list = interfacingPieces(pieces)
  if (!list.length) return null
  return estimateFabricLengthMm(list, widthMm, { folded: false, respectGrain: false })
}
