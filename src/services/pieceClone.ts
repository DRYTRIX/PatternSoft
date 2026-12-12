/**
 * Deep-clone a PatternPiece with fresh ids for itself, its points, notches, and
 * darts, remapping notch/dart `pointId` references to the new point ids. Used
 * whenever a piece is duplicated from a source that isn't itself in the live
 * project (e.g. inserting a saved block) so point/notch ids can never collide
 * with anything already in the target project.
 */
import type { PatternPiece } from '../types/visual'
import { createPieceId, createPointId } from '../types/visual'

function newAuxId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function clonePieceWithNewIds(piece: PatternPiece, overrides?: Partial<Pick<PatternPiece, 'name'>>): PatternPiece {
  const cloned = JSON.parse(JSON.stringify(piece)) as PatternPiece

  const idMap = new Map<string, string>()
  cloned.points = cloned.points.map((pt) => {
    const id = createPointId()
    idMap.set(pt.id, id)
    return { ...pt, id }
  })
  cloned.notches = (cloned.notches ?? []).map((n) => ({
    ...n,
    id: newAuxId('notch'),
    pointId: idMap.get(n.pointId) ?? n.pointId,
  }))
  if (cloned.darts) {
    cloned.darts = cloned.darts.map((d) => ({
      ...d,
      id: newAuxId('dart'),
      pointId: idMap.get(d.pointId) ?? d.pointId,
    }))
  }
  if (cloned.namedEdges) {
    cloned.namedEdges = cloned.namedEdges
      .map((e) => ({ ...e, fromPointId: idMap.get(e.fromPointId) ?? '', toPointId: idMap.get(e.toPointId) ?? '' }))
      // A copy is usually a variation to try, not another half of the same seam: don't count
      // it twice in "does it sew together".
      .filter((e) => e.fromPointId && e.toPointId && e.kind !== 'seam')
  }
  if (cloned.edgeLabels) {
    cloned.edgeLabels = Object.fromEntries(
      Object.entries(cloned.edgeLabels)
        .map(([id, label]) => [idMap.get(id) ?? '', label] as const)
        .filter(([id]) => id),
    )
  }
  cloned.id = createPieceId()
  if (overrides?.name != null) cloned.name = overrides.name
  return cloned
}
