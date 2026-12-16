/**
 * Fit adjustments a home sewist makes to a pattern, done the way they're done on paper.
 */
import type { PatternPiece, PathPoint } from '../types/visual'
import { getBounds } from './visualEngine'
import { crossingT, pointOnSegment, splitSegment } from './facingDarts'
import { t as tr } from '../i18n'

export interface LengthenLine {
  /** Stable key for UI selects. */
  key: string
  /** What to call it ("Hip line", "Middle of the piece"). */
  label: string
  /** Horizontal line (mm, y down) where the pattern is cut and spread. */
  y: number
}

/**
 * Places a piece can be lengthened or shortened: its near-horizontal internal lines (named by
 * the annotation next to them, e.g. "Hip line"), then the middle of the piece.
 */
export function lengthenLines(piece: PatternPiece): LengthenLine[] {
  const out: LengthenLine[] = []
  const b = getBounds(piece)
  ;(piece.internalPaths ?? []).forEach((path, k) => {
    if (path.length < 2) return
    const a = path[0]
    const z = path[path.length - 1]
    const dx = Math.abs(z.x - a.x)
    const dy = Math.abs(z.y - a.y)
    if (dx < 1 || dy > dx * 0.1) return
    const y = (a.y + z.y) / 2
    if (y <= b.minY + 1 || y >= b.maxY - 1) return
    const left = a.x < z.x ? a : z
    // A line's name is the label written just above it, at its left end (as on paper patterns).
    const named = (piece.pieceAnnotations ?? []).find(
      (n) => n.y <= y && y - n.y < 20 && Math.abs(n.x - left.x) < 60 && n.text.trim()
    )
    out.push({ key: `line-${k}`, label: named?.text.trim() || tr('Line {0}', k + 1), y })
  })
  out.push({ key: 'middle', label: tr('Middle of the piece'), y: (b.minY + b.maxY) / 2 })
  return out
}

/**
 * Lengthens (positive) or shortens (negative) a piece by `amountMm` across the horizontal line
 * at `lineY`: everything below the line moves straight down, like cutting the paper pattern
 * and spreading it. Edges crossing the line get longer and stay straight (trued). Curve handles,
 * internal lines, notes and the grainline's lower end move with their part of the piece.
 */
export function lengthenPiece(piece: PatternPiece, lineY: number, amountMm: number): PatternPiece {
  if (!amountMm) return piece
  const below = (y: number) => y > lineY
  const shift = (p: { x: number; y: number }) => (below(p.y) ? { x: p.x, y: p.y + amountMm } : p)
  const movePoint = <T extends PathPoint>(pt: T): T => {
    if (!below(pt.y)) {
      // A point above the line keeps its handles, except a handle reaching below the line.
      if (!pt.curve) return pt
      return { ...pt, curve: { in: shift(pt.curve.in), out: shift(pt.curve.out) } }
    }
    const moved = { ...pt, y: pt.y + amountMm }
    if (pt.curve) {
      moved.curve = {
        in: { x: pt.curve.in.x, y: pt.curve.in.y + amountMm },
        out: { x: pt.curve.out.x, y: pt.curve.out.y + amountMm },
      }
    }
    return moved
  }
  const next: PatternPiece = { ...piece, points: piece.points.map(movePoint) }
  if (piece.internalPaths) next.internalPaths = piece.internalPaths.map((path) => path.map(movePoint))
  if (piece.pieceAnnotations) next.pieceAnnotations = piece.pieceAnnotations.map((a) => ({ ...a, ...shift(a) }))
  if (piece.grainLine) next.grainLine = { from: shift(piece.grainLine.from), to: shift(piece.grainLine.to) }
  return next
}

// ── Adding fullness ──────────────────────────────────────────────────────────

export type FullnessKind = 'gather' | 'flare' | 'puff'

export interface FullnessOptions {
  kind: FullnessKind
  /** Gathers: finished width × this (1.5 light, 2 full, 2.5–3 very full). */
  ratio: number
  /** Flare: how much wider the hem gets (mm), the top staying as it is. Puff: how much wider the top gets. */
  hemMm: number
  /** Flare: how many slashes the extra is spread over. */
  slashes: number
}

type XY = { x: number; y: number }

/**
 * The edge the piece stays anchored to while it is spread: its fold (or a centre front/back
 * seam) if that runs up and down, else its left side. `side` is where it is.
 */
function anchorOf(piece: PatternPiece): { x: number; side: 'left' | 'right' | 'centre' } {
  const b = getBounds(piece)
  const n = piece.points.length
  const centre = (i: number) => {
    const a = piece.points[i]
    const c = piece.points[(i + 1) % n]
    const isFold = (piece.seamAllowance?.perSegment?.[i] ?? -1) === 0 && piece.cutOnFold
    const isCentre = /^centre (front|back)$/i.test(piece.edgeLabels?.[a.id] ?? '')
    return (isFold || isCentre) && Math.abs(a.x - c.x) < 1 && Math.abs(a.y - c.y) > 20 ? a.x : null
  }
  for (let i = 0; i < n; i++) {
    const x = centre(i)
    if (x == null) continue
    return { x, side: x - b.minX < b.maxX - x ? 'left' : 'right' }
  }
  // No fold or centre seam (a sleeve, a panel): spread evenly about the grainline.
  const g = piece.grainLine
  if (g && Math.abs(g.to.x - g.from.x) < 1) return { x: (g.from.x + g.to.x) / 2, side: 'centre' }
  return { x: (b.minX + b.maxX) / 2, side: 'centre' }
}

/** Mirror y about `y0` (so a piece can be spread from its hem with the same steps). */
function mirrorY(piece: PatternPiece, y0: number): PatternPiece {
  const m = (p: XY): XY => ({ x: p.x, y: 2 * y0 - p.y })
  const mp = <T extends PathPoint>(p: T): T => ({ ...p, ...m(p), curve: p.curve ? { in: m(p.curve.in), out: m(p.curve.out) } : p.curve })
  return {
    ...piece,
    points: piece.points.map(mp),
    internalPaths: piece.internalPaths?.map((path) => path.map(mp)),
    pieceAnnotations: piece.pieceAnnotations?.map((a) => ({ ...a, ...m(a) })),
    grainLine: piece.grainLine ? { from: m(piece.grainLine.from), to: m(piece.grainLine.to) } : piece.grainLine,
  }
}

/** Mirror x about `x0` (so the anchor can always be treated as being on the left). */
function mirrorX(piece: PatternPiece, x0: number): PatternPiece {
  const m = (p: XY): XY => ({ x: 2 * x0 - p.x, y: p.y })
  const mp = <T extends PathPoint>(p: T): T => ({ ...p, ...m(p), curve: p.curve ? { in: m(p.curve.in), out: m(p.curve.out) } : p.curve })
  return {
    ...piece,
    points: piece.points.map(mp),
    internalPaths: piece.internalPaths?.map((path) => path.map(mp)),
    pieceAnnotations: piece.pieceAnnotations?.map((a) => ({ ...a, ...m(a) })),
    grainLine: piece.grainLine ? { from: m(piece.grainLine.from), to: m(piece.grainLine.to) } : piece.grainLine,
  }
}

/** Topmost point of the outline on the vertical line x = X (where a slash meets the top edge). */
function topAt(X: number, flat: XY[]): XY | null {
  let best: XY | null = null
  for (let i = 0; i < flat.length; i++) {
    const a = flat[i]
    const c = flat[(i + 1) % flat.length]
    if ((a.x - X) * (c.x - X) > 0 || a.x === c.x) continue
    const t = (X - a.x) / (c.x - a.x)
    const y = a.y + (c.y - a.y) * t
    if (!best || y < best.y) best = { x: X, y }
  }
  return best
}

/**
 * Adds fullness the way it is done on paper.
 * Gathers: the piece is cut into many strips and spread evenly, so it gets wider top and
 * bottom by the same ratio (the top is then gathered back to fit). Darts go: the gathers take
 * up their fullness.
 * Flare: slashes from the hem up to the top, each opened at the hem and pivoted at the top, so
 * the top keeps its length and the hem swings out.
 * The fold or centre seam stays where it is.
 */
export function addFullness(piece: PatternPiece, opts: FullnessOptions, flatten: (p: PatternPiece) => XY[]): PatternPiece {
  if (opts.kind === 'puff') {
    // A flare upside down: slashed from the top, opened at the top, pivoting at the hem.
    const b = getBounds(piece)
    const yMid = (b.minY + b.maxY) / 2
    const up = mirrorY(piece, yMid)
    return mirrorY(addFullnessFrom(up, { ...opts, kind: 'flare' }, flatten, /hem/i), yMid)
  }
  return addFullnessFrom(piece, opts, flatten, /waist|cap|neck|top/i)
}

function addFullnessFrom(piece: PatternPiece, opts: FullnessOptions, flatten: (p: PatternPiece) => XY[], topRe: RegExp): PatternPiece {
  const anchor = anchorOf(piece)
  const x0 = anchor.x
  if (anchor.side === 'centre' && opts.kind === 'flare') {
    // Half the flare on each side of the middle.
    const half = { ...opts, hemMm: opts.hemMm / 2, slashes: Math.max(1, Math.round(opts.slashes / 2)) }
    const right = spreadFrom(piece, x0, half, flatten, topRe)
    return mirrorX(spreadFrom(mirrorX(right, x0), x0, half, flatten, topRe), x0)
  }
  const flip = anchor.side === 'right'
  const p = flip ? mirrorX(piece, x0) : piece
  const out = spreadFrom(p, x0, opts, flatten, topRe)
  return out === p ? piece : flip ? mirrorX(out, x0) : out
}

/** Adds fullness to the part of the piece right of x0, x0 staying put. */
function spreadFrom(piece: PatternPiece, x0: number, opts: FullnessOptions, flatten: (p: PatternPiece) => XY[], topRe: RegExp): PatternPiece {
  let p = piece

  if (opts.kind === 'gather') {
    const k = Math.max(1, opts.ratio)
    if (k === 1) return piece
    const sx = (q: XY): XY => ({ x: x0 + (q.x - x0) * k, y: q.y })
    const mp = <T extends PathPoint>(q: T): T => ({ ...q, ...sx(q), curve: q.curve ? { in: sx(q.curve.in), out: sx(q.curve.out) } : q.curve })
    p = {
      ...p,
      points: p.points.map(mp),
      internalPaths: p.internalPaths?.map((path) => path.map(mp)),
      pieceAnnotations: p.pieceAnnotations?.map((a) => ({ ...a, ...sx(a) })),
      // The grainline stays parallel to the fold; it moves with its part of the piece.
      grainLine: p.grainLine
        ? (() => {
            const dx = sx(p.grainLine.from).x - p.grainLine.from.x
            return { from: { ...p.grainLine.from, x: p.grainLine.from.x + dx }, to: { ...p.grainLine.to, x: p.grainLine.to.x + dx } }
          })()
        : p.grainLine,
      darts: [],
    }
  } else {
    const n = Math.max(1, Math.round(opts.slashes))
    if (!opts.hemMm) return piece
    const b = getBounds(p)
    const flat = flatten(p)
    // Slashes across the top edge, evenly between the anchor and the far side of the top.
    // The top edge: its named edges (waist, sleeve cap, neckline) if it has them, else the top tenth.
    const named: XY[] = []
    p.points.forEach((q, i) => {
      if (topRe.test(p.edgeLabels?.[q.id] ?? '')) named.push(q, p.points[(i + 1) % p.points.length])
    })
    const topPts = named.length ? named : flat.filter((q) => q.y < b.minY + (b.maxY - b.minY) * 0.1)
    const topRight = Math.max(...topPts.map((q) => q.x))
    if (!(topRight > x0 + 5)) return piece
    const xs = Array.from({ length: n }, (_, i) => x0 + ((topRight - x0) * (i + 1)) / (n + 1))
    // The top edge gets a point at each slash: it bends there, and is smoothed afterwards.
    const hingeIds: string[] = []
    for (const X of xs) {
      let best: { seg: number; t: number; y: number } | null = null
      for (let i = 0; i < p.points.length; i++) {
        const t = crossingT(p, i, { x: X, y: b.minY - 1 }, { x: X, y: b.maxY + 1 })
        if (t == null) continue
        const y = pointOnSegment(p, i, t).y
        if (!best || y < best.y) best = { seg: i, t, y }
      }
      if (!best || best.t < 0.01 || best.t > 0.99) {
        hingeIds.push('')
        continue
      }
      p = splitSegment(p, best.seg, best.t)
      hingeIds.push(p.points[best.seg + 1].id)
    }
    const flat2 = flatten(p)
    const hinges = xs.map((X, i) => p.points.find((q) => q.id === hingeIds[i]) ?? topAt(X, flat2) ?? { x: X, y: b.minY })
    // Region of an original point: how many slashes lie to its left.
    const region = (q: XY) => xs.filter((X) => q.x > X).length
    // Compose rotations left to right: each slash pivots everything to its right about its
    // (already moved) hinge, opening the hem by hemMm / n.
    type T = (q: XY) => XY
    const transforms: T[] = [(q) => q]
    for (let i = 0; i < n; i++) {
      const prev = transforms[i]
      const h = prev(hinges[i])
      const L = Math.max(1, b.maxY - hinges[i].y)
      const th = -Math.atan2(opts.hemMm / n, L)
      const c = Math.cos(th)
      const s = Math.sin(th)
      transforms.push((q) => {
        const r = prev(q)
        const dx = r.x - h.x
        const dy = r.y - h.y
        return { x: h.x + dx * c - dy * s, y: h.y + dx * s + dy * c }
      })
    }
    const rnd = (q: XY): XY => ({ x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 })
    const mp = <T2 extends PathPoint>(q: T2): T2 => {
      const t = transforms[region(q)]
      return { ...q, ...rnd(t(q)), curve: q.curve ? { in: rnd(t(q.curve.in)), out: rnd(t(q.curve.out)) } : q.curve }
    }
    p = {
      ...p,
      points: p.points.map(mp),
      internalPaths: p.internalPaths?.map((path) => path.map(mp)),
      pieceAnnotations: p.pieceAnnotations?.map((a) => ({ ...a, ...rnd(transforms[region(a)](a)) })),
    }
    p = smoothThrough(p, hingeIds.filter(Boolean))
  }
  return p
}

/**
 * Trues an edge through the given points: each gets handles along the line from its neighbour
 * before to its neighbour after (a third of the way), so the edge runs as one smooth curve.
 * Neighbours that had no handles get one pointing straight at the point, keeping their other
 * edge as it was.
 */
function smoothThrough(piece: PatternPiece, ids: string[]): PatternPiece {
  if (!ids.length) return piece
  const n = piece.points.length
  const pts = piece.points.map((q) => ({ ...q, curve: q.curve ? { in: { ...q.curve.in }, out: { ...q.curve.out } } : undefined }))
  const third = (a: XY, c: XY): XY => ({ x: a.x + (c.x - a.x) / 3, y: a.y + (c.y - a.y) / 3 })
  for (const id of ids) {
    const i = pts.findIndex((q) => q.id === id)
    if (i < 0) continue
    const prev = pts[(i - 1 + n) % n]
    const next = pts[(i + 1) % n]
    const cur = pts[i]
    const tx = next.x - prev.x
    const ty = next.y - prev.y
    const tl = Math.hypot(tx, ty) || 1
    const dPrev = Math.hypot(cur.x - prev.x, cur.y - prev.y) / 3
    const dNext = Math.hypot(next.x - cur.x, next.y - cur.y) / 3
    cur.curve = {
      in: { x: cur.x - (tx / tl) * dPrev, y: cur.y - (ty / tl) * dPrev },
      out: { x: cur.x + (tx / tl) * dNext, y: cur.y + (ty / tl) * dNext },
    }
    if (!prev.curve) prev.curve = { in: third(prev, pts[(i - 2 + n) % n]), out: third(prev, cur) }
    else if (!ids.includes(prev.id) && !prev.curve.out) prev.curve.out = third(prev, cur)
    if (!next.curve) next.curve = { in: third(next, cur), out: third(next, pts[(i + 2) % n]) }
  }
  return { ...piece, points: pts }
}
