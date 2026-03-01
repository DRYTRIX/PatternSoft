/**
 * Geometry helpers for constrained drafting: distance/angle, perpendicular, bisect.
 * All angles in degrees; 0 = positive X, 90 = positive Y.
 */

export type XY = { x: number; y: number }

/** Point at distance and angle from origin. Angle in degrees, 0 = +X, 90 = +Y. */
export function pointFromDistanceAngle(
  origin: XY,
  distanceMm: number,
  angleDeg: number
): XY {
  const rad = (angleDeg * Math.PI) / 180
  return {
    x: origin.x + distanceMm * Math.cos(rad),
    y: origin.y + distanceMm * Math.sin(rad),
  }
}

/** Angle of vector from a to b in degrees (0 = +X, 90 = +Y). */
export function angleDeg(a: XY, b: XY): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  return (Math.atan2(dy, dx) * 180) / Math.PI
}

/** Length between two points. */
export function distance(a: XY, b: XY): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Project point p onto line a-b; returns t in [0,1] for segment, and projected point. */
export function projectPointToSegment(p: XY, a: XY, b: XY): { t: number; point: XY } {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const apx = p.x - a.x
  const apy = p.y - a.y
  const denom = abx * abx + aby * aby
  const t = denom > 0 ? Math.max(0, Math.min(1, (apx * abx + apy * aby) / denom)) : 0
  return {
    t,
    point: { x: a.x + abx * t, y: a.y + aby * t },
  }
}

/** Perpendicular from segment a-b: foot at t (0..1), then point at distance along normal. */
export function perpendicularFromSegment(
  a: XY,
  b: XY,
  t: number,
  distanceAlongNormal: number,
  side: 'left' | 'right'
): XY {
  const tx = b.x - a.x
  const ty = b.y - a.y
  const len = Math.hypot(tx, ty) || 1
  const ux = tx / len
  const uy = ty / len
  const foot = { x: a.x + ux * t * len, y: a.y + uy * t * len }
  const perpX = -uy
  const perpY = ux
  const sign = side === 'left' ? 1 : -1
  return {
    x: foot.x + sign * distanceAlongNormal * perpX,
    y: foot.y + sign * distanceAlongNormal * perpY,
  }
}

/** Unit vector pointing left of segment a->b (perpendicular). */
export function segmentLeftNormal(a: XY, b: XY): XY {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  return { x: -dy / len, y: dx / len }
}

/** Bisect angle at vertex b, with rays b->a and b->c. Returns direction (unit vector) of bisector. */
export function bisectAngleDirection(a: XY, b: XY, c: XY): XY {
  const ux = a.x - b.x
  const uy = a.y - b.y
  const vx = c.x - b.x
  const vy = c.y - b.y
  const lu = Math.hypot(ux, uy) || 1
  const lv = Math.hypot(vx, vy) || 1
  const rx = ux / lu + vx / lv
  const ry = uy / lu + vy / lv
  const r = Math.hypot(rx, ry) || 1
  return { x: rx / r, y: ry / r }
}

/** Point at distance along bisector from vertex b (a–b–c). */
export function bisectAnglePoint(a: XY, b: XY, c: XY, distanceMm: number): XY {
  const dir = bisectAngleDirection(a, b, c)
  return {
    x: b.x + distanceMm * dir.x,
    y: b.y + distanceMm * dir.y,
  }
}

/** Normalize angle to [-180, 180]. */
export function normalizeAngleDeg(deg: number): number {
  let d = deg % 360
  if (d > 180) d -= 360
  if (d < -180) d += 360
  return d
}
