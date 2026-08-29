/**
 * Polygon-overlap check for the Layout view — reusable infrastructure beyond
 * auto-nest itself (which can't overlap by construction, being a shelf packer):
 * a post-drag "do any placed pieces overlap" warning, and a future collision
 * check while manually dragging a piece.
 */
import type { PatternPiece } from '../../types/visual'
import { flattenPoints, segmentSegmentIntersect } from '../visualEngine'

type XY = { x: number; y: number }

/** Ray-casting point-in-polygon test (even-odd rule). Boundary points are not guaranteed either way. */
function pointInPolygon(p: XY, poly: XY[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    const crosses = a.y > p.y !== b.y > p.y
    if (!crosses) continue
    const xAtY = ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    if (p.x < xAtY) inside = !inside
  }
  return inside
}

/**
 * True if two simple polygons (closed point lists, already flattened — no
 * curve/arc segments) overlap: any pair of edges properly crosses, or one
 * polygon is entirely inside the other (no edge crossings but still
 * overlapping). Polygons that only touch at a shared edge or vertex are not
 * considered overlapping.
 */
export function polygonsOverlap(a: XY[], b: XY[]): boolean {
  if (a.length < 3 || b.length < 3) return false

  for (let i = 0; i < a.length; i++) {
    const a1 = a[i]
    const a2 = a[(i + 1) % a.length]
    for (let j = 0; j < b.length; j++) {
      const b1 = b[j]
      const b2 = b[(j + 1) % b.length]
      if (segmentSegmentIntersect(a1, a2, b1, b2)) return true
    }
  }

  // No edges cross — either fully disjoint, or one polygon entirely contains
  // the other. A single containment sample is sufficient once we know no
  // edges cross: if it's not so, either every point of one side is inside the
  // other or none is.
  if (pointInPolygon(a[0], b)) return true
  if (pointInPolygon(b[0], a)) return true
  return false
}

/**
 * Given a set of pieces already transformed into layout (placed) coordinates
 * — e.g. via LayoutView's `applyPlacement` — returns the ids of every piece
 * that overlaps at least one other. Empty result means the layout is clean.
 * Only closed pieces with a boundary are checked; curved/arc segments are
 * tessellated via `flattenPoints` before the polygon check.
 */
export function findOverlappingPieces(placedPieces: PatternPiece[]): Set<string> {
  const polys = placedPieces
    .filter((p) => p.closed && p.points.length >= 3)
    .map((p) => ({ id: p.id, poly: flattenPoints(p.points, true, 16) }))

  const overlapping = new Set<string>()
  for (let i = 0; i < polys.length; i++) {
    for (let j = i + 1; j < polys.length; j++) {
      if (polygonsOverlap(polys[i].poly, polys[j].poly)) {
        overlapping.add(polys[i].id)
        overlapping.add(polys[j].id)
      }
    }
  }
  return overlapping
}
