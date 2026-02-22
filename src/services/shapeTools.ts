import type { PathPoint } from '../types/visual'
import { createPointId } from '../types/visual'

/**
 * Returns four path points for a rectangle (closed path).
 * Order: top-left, top-right, bottom-right, bottom-left.
 */
export function pointsForRectangle(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): PathPoint[] {
  const minX = Math.min(x1, x2)
  const maxX = Math.max(x1, x2)
  const minY = Math.min(y1, y2)
  const maxY = Math.max(y1, y2)
  return [
    { id: createPointId(), x: minX, y: minY },
    { id: createPointId(), x: maxX, y: minY },
    { id: createPointId(), x: maxX, y: maxY },
    { id: createPointId(), x: minX, y: maxY },
  ]
}

/**
 * Returns two path points for a line (open path).
 */
export function pointsForLine(x1: number, y1: number, x2: number, y2: number): PathPoint[] {
  return [
    { id: createPointId(), x: x1, y: y1 },
    { id: createPointId(), x: x2, y: y2 },
  ]
}
