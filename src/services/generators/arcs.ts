import type { PathPoint } from '../../types/visual'
import { createPointId } from '../../types/visual'

type XY = { x: number; y: number }

/**
 * Points along a circular arc of radius `r` from angle `a0` to `a1` (radians, either
 * direction; y down, so positive angles turn clockwise on screen). Split into pieces of at most
 * 90° so the cubic Béziers stay within 0.03 % of a true circle. Handles point along the arc in
 * the direction of travel; the free handles at both ends are left for the caller.
 */
export function arcPoints(r: number, a0: number, a1: number, center: XY = { x: 0, y: 0 }): PathPoint[] {
  const span = a1 - a0
  const steps = Math.max(1, Math.ceil(Math.abs(span) / (Math.PI / 2) - 1e-9))
  const da = span / steps
  const k = (4 / 3) * Math.tan(da / 4) * r // signed: follows the direction of travel
  const at = (a: number): XY => ({ x: center.x + r * Math.cos(a), y: center.y + r * Math.sin(a) })
  const tangent = (a: number): XY => ({ x: -Math.sin(a), y: Math.cos(a) })
  const out: PathPoint[] = []
  for (let i = 0; i <= steps; i++) {
    const a = a0 + da * i
    const p = at(a)
    const t = tangent(a)
    out.push({
      id: createPointId(),
      x: p.x,
      y: p.y,
      curve: {
        in: { x: p.x - t.x * k, y: p.y - t.y * k },
        out: { x: p.x + t.x * k, y: p.y + t.y * k },
      },
    })
  }
  return out
}

/**
 * A ring sector (flounce, circle-skirt panel): outer arc and inner arc joined by two straight
 * edges, centred on the vertical axis with the inner (waist) arc at the top. `sweepRad` is
 * capped just under a full turn: a full ring is cut with one seam, so it keeps a hairline slit.
 */
export function annularSector(innerR: number, outerR: number, sweepRad: number): PathPoint[] {
  const sweep = Math.min(sweepRad, Math.PI * 2 * 0.995)
  const mid = Math.PI / 2 // straight down from the centre (y is down)
  const a0 = mid - sweep / 2
  const a1 = mid + sweep / 2
  // Outline: inner arc a1→a0 (over the top of the hole), straight edge out, outer arc a0→a1,
  // straight edge back in.
  const inner = arcPoints(innerR, a1, a0)
  const outer = arcPoints(outerR, a0, a1)
  const third = (from: PathPoint, to: XY) => ({ x: from.x + (to.x - from.x) / 3, y: from.y + (to.y - from.y) / 3 })
  const iFirst = inner[0]
  const iLast = inner[inner.length - 1]
  const oFirst = outer[0]
  const oLast = outer[outer.length - 1]
  iLast.curve = { in: iLast.curve!.in, out: third(iLast, oFirst) }
  oFirst.curve = { in: third(oFirst, iLast), out: oFirst.curve!.out }
  oLast.curve = { in: oLast.curve!.in, out: third(oLast, iFirst) }
  iFirst.curve = { in: third(iFirst, oLast), out: iFirst.curve!.out }
  return [...inner, ...outer]
}
