/**
 * Compass-style drafting: arcs from center+radius, intersection of two circles.
 * Output as points for Bézier approximation or direct use.
 */

export type XY = { x: number; y: number }

/** Points along a circular arc. center, radius (mm), startAngle and endAngle in degrees (0 = +X, 90 = +Y). */
export function circleArcPoints(
  center: XY,
  radiusMm: number,
  startAngleDeg: number,
  endAngleDeg: number,
  steps: number = 24
): XY[] {
  const out: XY[] = []
  const start = (startAngleDeg * Math.PI) / 180
  const end = (endAngleDeg * Math.PI) / 180
  const n = Math.max(2, steps)
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const angle = start + t * (end - start)
    out.push({
      x: center.x + radiusMm * Math.cos(angle),
      y: center.y + radiusMm * Math.sin(angle),
    })
  }
  return out
}

/** Full circle as points. */
export function circlePoints(center: XY, radiusMm: number, steps: number = 32): XY[] {
  return circleArcPoints(center, radiusMm, 0, 360, steps)
}

/**
 * Intersection of two circles: centers c1, c2 and radii r1, r2.
 * Returns 0, 1, or 2 intersection points.
 */
export function arcIntersection(c1: XY, r1: number, c2: XY, r2: number): XY[] {
  const dx = c2.x - c1.x
  const dy = c2.y - c1.y
  const d = Math.hypot(dx, dy)
  if (d <= 1e-9) return [] // same center
  if (d > r1 + r2 + 1e-9) return [] // too far
  if (d < Math.abs(r1 - r2) - 1e-9) return [] // one inside other
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h2 = r1 * r1 - a * a
  if (h2 < -1e-9) return []
  const h = h2 <= 0 ? 0 : Math.sqrt(h2)
  const px = c1.x + (a * dx) / d
  const py = c1.y + (a * dy) / d
  if (h2 <= 1e-9) return [{ x: px, y: py }]
  const qx = (h * dy) / d
  const qy = (-h * dx) / d
  return [
    { x: px + qx, y: py + qy },
    { x: px - qx, y: py - qy },
  ]
}

