import type { NamedEdge, NamedEdgeKind, PatternPiece } from '../../types/visual'
import { flattenPoints } from '../visualEngine'

/** Length (mm) of a named edge along the piece's current outline, or null if its points are gone. */
export function namedEdgeLength(piece: PatternPiece, edge: NamedEdge): number | null {
  const pts = piece.points
  const n = pts.length
  const from = pts.findIndex((p) => p.id === edge.fromPointId)
  const to = pts.findIndex((p) => p.id === edge.toPointId)
  if (from < 0 || to < 0 || from === to) return null
  if (!piece.closed && to < from) return null
  let len = 0
  for (let i = from; i !== to; i = (i + 1) % n) {
    const seg = flattenPoints([pts[i], pts[(i + 1) % n]], false, 60)
    for (let k = 1; k < seg.length; k++) len += Math.hypot(seg[k].x - seg[k - 1].x, seg[k].y - seg[k - 1].y)
  }
  return len
}

function totalOf(pieces: PatternPiece[], kind: NamedEdgeKind): { mm: number; pieces: PatternPiece[] } | null {
  let mm = 0
  const used: PatternPiece[] = []
  for (const p of pieces) {
    for (const e of p.namedEdges ?? []) {
      if (e.kind !== kind) continue
      const l = namedEdgeLength(p, e)
      if (l == null) continue
      mm += l
      if (!used.includes(p)) used.push(p)
    }
  }
  return used.length ? { mm, pieces: used } : null
}

export type CapFitStatus = 'short' | 'tight' | 'good' | 'full' | 'too-much'

export interface SleeveCapFit {
  capMm: number
  armholeMm: number
  /** Cap minus armhole: the amount eased in when setting the sleeve. */
  easeMm: number
  status: CapFitStatus
  sleeve: PatternPiece
}

/**
 * Typical cap ease for a set-in sleeve in woven fabric: about 1–4 cm. Below 0 the sleeve can't
 * be set in without stretching; over ~5 cm it puckers. Knits want little or none.
 */
export const CAP_EASE_GOOD_MIN_MM = 10
export const CAP_EASE_GOOD_MAX_MM = 40
export const CAP_EASE_MAX_MM = 55

export function capFitStatus(easeMm: number): CapFitStatus {
  if (easeMm < 0) return 'short'
  if (easeMm < CAP_EASE_GOOD_MIN_MM) return 'tight'
  if (easeMm <= CAP_EASE_GOOD_MAX_MM) return 'good'
  if (easeMm <= CAP_EASE_MAX_MM) return 'full'
  return 'too-much'
}

/** Compares the sleeve cap with the armhole (front + back), when both are marked. */
export function sleeveCapFit(pieces: PatternPiece[]): SleeveCapFit | null {
  const cap = totalOf(pieces, 'sleeve-cap')
  const arm = totalOf(pieces, 'armhole')
  if (!cap || !arm) return null
  const easeMm = cap.mm - arm.mm
  return { capMm: cap.mm, armholeMm: arm.mm, easeMm, status: capFitStatus(easeMm), sleeve: cap.pieces[0] }
}

/**
 * Sewn length of an edge: its length along the outline minus the darts that open on it (a dart
 * is sewn closed, so its mouth doesn't count).
 */
export function sewnEdgeLength(piece: PatternPiece, edge: NamedEdge): number | null {
  const len = namedEdgeLength(piece, edge)
  if (len == null) return null
  const pts = piece.points
  const n = pts.length
  const from = pts.findIndex((p) => p.id === edge.fromPointId)
  const to = pts.findIndex((p) => p.id === edge.toPointId)
  const onEdge = new Set<string>()
  for (let i = from; i !== to; i = (i + 1) % n) onEdge.add(pts[i].id)
  let darts = 0
  for (const d of piece.darts ?? []) if (onEdge.has(d.pointId)) darts += d.widthMm
  return Math.max(0, len - darts)
}

export type SeamMatchStatus = 'match' | 'eased' | 'off'

export interface SeamMatch {
  seam: string
  aMm: number
  bMm: number
  /** b − a */
  diffMm: number
  aPieces: string[]
  bPieces: string[]
  status: SeamMatchStatus
}

/** Lengths sewn together may differ by this much and still count as matching. */
export const SEAM_MATCH_TOLERANCE_MM = 3
/** How much longer an eased side (a back shoulder) may be. */
export const SEAM_EASE_MAX_MM = 12

/**
 * For each named seam with both sides present: do the two sides sew together? Sums every edge
 * on each side (front + back waist against the skirt's front + back waist).
 */
export function seamMatches(pieces: PatternPiece[]): SeamMatch[] {
  const groups = new Map<string, { a: number; b: number; aP: string[]; bP: string[]; eased: boolean; hasA: boolean; hasB: boolean }>()
  for (const p of pieces) {
    for (const e of p.namedEdges ?? []) {
      if (e.kind !== 'seam' || !e.seam || !e.side) continue
      const l = sewnEdgeLength(p, e)
      if (l == null) continue
      const g = groups.get(e.seam) ?? { a: 0, b: 0, aP: [], bP: [], eased: false, hasA: false, hasB: false }
      const name = p.name?.trim() || 'Piece'
      if (e.side === 'a') {
        g.a += l
        g.hasA = true
        if (!g.aP.includes(name)) g.aP.push(name)
      } else {
        g.b += l
        g.hasB = true
        if (!g.bP.includes(name)) g.bP.push(name)
        if (e.eased) g.eased = true
      }
      groups.set(e.seam, g)
    }
  }
  const out: SeamMatch[] = []
  for (const [seam, g] of groups) {
    if (!g.hasA || !g.hasB) continue
    const diff = g.b - g.a
    const status: SeamMatchStatus =
      Math.abs(diff) <= SEAM_MATCH_TOLERANCE_MM ? 'match' : g.eased && diff > 0 && diff <= SEAM_EASE_MAX_MM ? 'eased' : 'off'
    out.push({ seam, aMm: g.a, bMm: g.b, diffMm: diff, aPieces: g.aP, bPieces: g.bP, status })
  }
  return out
}
