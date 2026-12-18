import type { PatternPiece } from '../../types/visual'
import { getBounds, getBoundsForPieces } from '../visualEngine'

export interface Placement {
  pieceId: string
  x: number
  y: number
  /** Rotation in degrees (0–360). Auto-nest uses 0; manual rotate can use 1° steps. */
  rotationDeg: number
  /** When true, piece is mirrored (flipped) before rotation. Used by auto-nest when mirrorAllowed. */
  mirror?: boolean
}

type XY = { x: number; y: number }

function rotatePt(p: XY, c: XY, angleDeg: number): XY {
  const a = (angleDeg * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos }
}

/** Returns axis-aligned bbox of piece after rotation (0/90/180/270) and optional mirror. */
function getRotatedBounds(piece: PatternPiece, rotationDeg: number, mirror: boolean): { minX: number; minY: number; maxX: number; maxY: number } {
  const b = getBounds(piece)
  const cx = (b.minX + b.maxX) / 2
  const cy = (b.minY + b.maxY) / 2
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const pt of piece.points) {
    let x = pt.x
    const y = pt.y
    if (mirror) x = 2 * cx - x
    const r = rotatePt({ x, y }, { x: cx, y: cy }, rotationDeg)
    minX = Math.min(minX, r.x)
    minY = Math.min(minY, r.y)
    maxX = Math.max(maxX, r.x)
    maxY = Math.max(maxY, r.y)
  }
  if (piece.grainLine) {
    for (const pt of [piece.grainLine.from, piece.grainLine.to]) {
      let x = pt.x
      const y = pt.y
      if (mirror) x = 2 * cx - x
      const r = rotatePt({ x, y }, { x: cx, y: cy }, rotationDeg)
      minX = Math.min(minX, r.x)
      minY = Math.min(minY, r.y)
      maxX = Math.max(maxX, r.x)
      maxY = Math.max(maxY, r.y)
    }
  }
  return { minX, minY, maxX, maxY }
}

interface Variant {
  rotationDeg: number
  mirror: boolean
  b: { minX: number; minY: number; maxX: number; maxY: number }
  w: number
  h: number
}

interface PieceWithOrientations {
  p: PatternPiece
  defaultW: number
  defaultH: number
  variants: Variant[]
}

/**
 * Builds each piece's candidate orientation set (bbox + dimensions per rotation/mirror
 * combination allowed by `rotationAllowed`/`mirrorAllowed`), filtered per-piece by
 * `grainLineLocked`: a grain-locked piece may only appear at 0°/180° (both preserve the
 * grain axis) and never mirrored, regardless of what the global options allow — a piece
 * marked "must stay on-grain" must never be silently auto-rotated 90°/270° or mirrored.
 */
/**
 * Rotation (degrees, same sense as `rotatePt`) that turns the piece's grainline parallel to
 * the fabric length (the layout's y axis), after an optional horizontal mirror. Null when the
 * piece has no usable grainline.
 */
export function grainAlignRotationDeg(p: PatternPiece, mirror: boolean): number | null {
  const g = p.grainLine
  if (!g) return null
  let dx = g.to.x - g.from.x
  const dy = g.to.y - g.from.y
  if (Math.hypot(dx, dy) < 1e-6) return null
  if (mirror) dx = -dx
  const a = (Math.atan2(dy, dx) * 180) / Math.PI
  let r = 90 - a
  r = ((r % 360) + 360) % 360
  // Snap tiny float error so on-grain pieces report exactly 0/90/180/270.
  const snapped = Math.round(r * 1000) / 1000
  return snapped % 360
}

function buildPiecesWithOrientations(
  pieces: PatternPiece[],
  rotationAllowed: boolean,
  mirrorAllowed: boolean,
  respectGrain = false
): PieceWithOrientations[] {
  const allOrientations: { rotationDeg: number; mirror: boolean }[] = [{ rotationDeg: 0, mirror: false }]
  if (rotationAllowed) {
    allOrientations.push({ rotationDeg: 90, mirror: false }, { rotationDeg: 180, mirror: false }, { rotationDeg: 270, mirror: false })
  }
  if (mirrorAllowed) {
    allOrientations.push({ rotationDeg: 0, mirror: true })
    if (rotationAllowed) {
      allOrientations.push({ rotationDeg: 90, mirror: true }, { rotationDeg: 180, mirror: true }, { rotationDeg: 270, mirror: true })
    }
  }

  return pieces.map((p) => {
    const defaultB = getBoundsForPieces([p])
    const defaultW = Math.max(1, defaultB.maxX - defaultB.minX)
    const defaultH = Math.max(1, defaultB.maxY - defaultB.minY)
    let orientations = p.grainLineLocked
      ? allOrientations.filter((o) => !o.mirror && (o.rotationDeg === 0 || o.rotationDeg === 180))
      : allOrientations
    if (respectGrain && grainAlignRotationDeg(p, false) != null) {
      // Grain-true placement: the grainline must run along the fabric length. Only the
      // aligning rotation (and its 180° flip, which keeps the grain axis) is allowed.
      const mirrors = p.grainLineLocked || !mirrorAllowed ? [false] : [false, true]
      orientations = []
      for (const mirror of mirrors) {
        const r0 = grainAlignRotationDeg(p, mirror)!
        orientations.push({ rotationDeg: r0, mirror })
        orientations.push({ rotationDeg: (r0 + 180) % 360, mirror })
      }
    }
    const variants = orientations.map(({ rotationDeg, mirror }) => {
      const b = getRotatedBounds(p, rotationDeg, mirror)
      const w = Math.max(1, b.maxX - b.minX)
      const h = Math.max(1, b.maxY - b.minY)
      return { rotationDeg, mirror, b, w, h }
    })
    return { p, defaultW, defaultH, variants }
  })
}

/** Bottom-left shelf placement given pieces already sorted in the desired packing order. */
function placeSorted(sorted: PieceWithOrientations[], sheetW: number, gap: number): { placements: Placement[]; usedHeight: number } {
  let cursorX = gap
  let cursorY = gap
  let rowH = 0

  const placements: Placement[] = []
  for (const it of sorted) {
    let best: (typeof it.variants)[number]
    let w: number
    let h: number
    const candidates = it.variants.filter((v) => cursorX + v.w + gap <= sheetW)
    if (candidates.length > 0) {
      best = candidates.reduce((acc, v) => (v.h < acc.h ? v : acc))
      w = best.w
      h = best.h
    } else {
      cursorX = gap
      cursorY += rowH + gap
      rowH = 0
      best = it.variants.reduce((acc, v) => (v.h < acc.h ? v : acc))
      w = best.w
      h = best.h
    }
    placements.push({
      pieceId: it.p.id,
      x: cursorX - best.b.minX,
      y: cursorY - best.b.minY,
      rotationDeg: best.rotationDeg,
      ...(best.mirror ? { mirror: true } : {}),
    })
    cursorX += w + gap
    rowH = Math.max(rowH, h)
  }
  return { placements, usedHeight: cursorY + rowH }
}

export function autoNestBottomLeft(opts: {
  pieces: PatternPiece[]
  sheetWidthMm: number
  gapMm?: number
  rotationAllowed?: boolean
  mirrorAllowed?: boolean
  /** Keep every grainline parallel to the fabric length (overrides `rotationAllowed` for pieces with a grainline). */
  respectGrain?: boolean
}): Placement[] {
  const gap = opts.gapMm ?? 10
  const sheetW = Math.max(50, opts.sheetWidthMm)
  const piecesWithOrientations = buildPiecesWithOrientations(opts.pieces, opts.rotationAllowed ?? false, opts.mirrorAllowed ?? false, opts.respectGrain ?? false)
  const sorted = [...piecesWithOrientations].sort((a, b) => Math.max(b.defaultW, b.defaultH) - Math.max(a.defaultW, a.defaultH))
  return placeSorted(sorted, sheetW, gap).placements
}

/**
 * Same placement algorithm as `autoNestBottomLeft`, but tries a handful of initial
 * sort orders (the default longest-side-first, plus area/height/width descending) and
 * keeps whichever produces the smallest used sheet height — cheap to compute (a handful
 * of extra passes over what's usually a small piece count) and can noticeably improve
 * packing over always using one fixed heuristic, without the complexity of true
 * no-fit-polygon nesting.
 */
export function autoNestBest(opts: {
  pieces: PatternPiece[]
  sheetWidthMm: number
  gapMm?: number
  rotationAllowed?: boolean
  mirrorAllowed?: boolean
  /** Keep every grainline parallel to the fabric length (overrides `rotationAllowed` for pieces with a grainline). */
  respectGrain?: boolean
}): Placement[] {
  const gap = opts.gapMm ?? 10
  const sheetW = Math.max(50, opts.sheetWidthMm)
  const piecesWithOrientations = buildPiecesWithOrientations(opts.pieces, opts.rotationAllowed ?? false, opts.mirrorAllowed ?? false, opts.respectGrain ?? false)

  const sortOrders: ((a: PieceWithOrientations, b: PieceWithOrientations) => number)[] = [
    (a, b) => Math.max(b.defaultW, b.defaultH) - Math.max(a.defaultW, a.defaultH), // longest side desc (autoNestBottomLeft's default)
    (a, b) => b.defaultW * b.defaultH - a.defaultW * a.defaultH, // area desc
    (a, b) => b.defaultH - a.defaultH, // height desc
    (a, b) => b.defaultW - a.defaultW, // width desc
  ]

  let bestResult: { placements: Placement[]; usedHeight: number } | null = null
  for (const cmp of sortOrders) {
    const sorted = [...piecesWithOrientations].sort(cmp)
    const result = placeSorted(sorted, sheetW, gap)
    if (!bestResult || result.usedHeight < bestResult.usedHeight) bestResult = result
  }
  return (bestResult ?? { placements: [], usedHeight: 0 }).placements
}
