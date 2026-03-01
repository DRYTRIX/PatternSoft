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
    let y = pt.y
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
      let y = pt.y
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

export function autoNestBottomLeft(opts: {
  pieces: PatternPiece[]
  sheetWidthMm: number
  gapMm?: number
  rotationAllowed?: boolean
  mirrorAllowed?: boolean
}): Placement[] {
  const gap = opts.gapMm ?? 10
  const sheetW = Math.max(50, opts.sheetWidthMm)
  const rotationAllowed = opts.rotationAllowed ?? false
  const mirrorAllowed = opts.mirrorAllowed ?? false

  const orientations: { rotationDeg: number; mirror: boolean }[] = [{ rotationDeg: 0, mirror: false }]
  if (rotationAllowed) {
    orientations.push({ rotationDeg: 90, mirror: false }, { rotationDeg: 180, mirror: false }, { rotationDeg: 270, mirror: false })
  }
  if (mirrorAllowed) {
    orientations.push({ rotationDeg: 0, mirror: true })
    if (rotationAllowed) {
      orientations.push({ rotationDeg: 90, mirror: true }, { rotationDeg: 180, mirror: true }, { rotationDeg: 270, mirror: true })
    }
  }

  const piecesWithOrientations = opts.pieces.map((p) => {
    const defaultB = getBoundsForPieces([p])
    const defaultW = Math.max(1, defaultB.maxX - defaultB.minX)
    const defaultH = Math.max(1, defaultB.maxY - defaultB.minY)
    const variants = orientations.map(({ rotationDeg, mirror }) => {
      const b = getRotatedBounds(p, rotationDeg, mirror)
      const w = Math.max(1, b.maxX - b.minX)
      const h = Math.max(1, b.maxY - b.minY)
      return { rotationDeg, mirror, b, w, h }
    })
    return { p, defaultB, defaultW, defaultH, variants }
  })

  piecesWithOrientations.sort((a, b) => Math.max(b.defaultW, b.defaultH) - Math.max(a.defaultW, a.defaultH))

  let cursorX = gap
  let cursorY = gap
  let rowH = 0

  const placements: Placement[] = []
  for (const it of piecesWithOrientations) {
    let best = it.variants[0]
    let w = best.w
    let h = best.h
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
  return placements
}

