/**
 * Version control lite: snapshot history for visual project state.
 * Snapshots are in-memory or can be persisted; compare highlights changed pieces.
 */

import type { VisualProject } from '../types/visual'
import type { PatternPiece } from '../types/visual'

export interface ProjectSnapshot {
  id: string
  createdAt: number
  label?: string
  /** Full project state at snapshot time. */
  project: VisualProject
}

export function createSnapshot(project: VisualProject, label?: string): ProjectSnapshot {
  return {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    createdAt: Date.now(),
    label,
    project: JSON.parse(JSON.stringify(project)),
  }
}

/**
 * Compare two snapshots and return piece ids that differ (by piece id and points hash).
 */
export function changedPieceIds(a: ProjectSnapshot, b: ProjectSnapshot): Set<string> {
  const ids = new Set<string>()
  const piecesA = a.project.pieces ?? []
  const piecesB = b.project.pieces ?? []
  const mapB = new Map(piecesB.map((p) => [p.id, p]))
  for (const pa of piecesA) {
    const pb = mapB.get(pa.id)
    if (!pb || !pieceEquals(pa, pb)) ids.add(pa.id)
  }
  for (const pb of piecesB) {
    if (!ids.has(pb.id) && !piecesA.some((pa) => pa.id === pb.id)) ids.add(pb.id)
  }
  return ids
}

function pieceEquals(a: PatternPiece, b: PatternPiece): boolean {
  if (a.points.length !== b.points.length) return false
  for (let i = 0; i < a.points.length; i++) {
    const pa = a.points[i]
    const pb = b.points[i]
    if (
      Math.abs(pa.x - pb.x) > 1e-6 ||
      Math.abs(pa.y - pb.y) > 1e-6 ||
      (pa.curve != null) !== (pb.curve != null)
    )
      return false
  }
  return true
}
