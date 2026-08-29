/**
 * Version history: a persisted snapshot of a visual project's state, taken on
 * each save, with a diff (`changedPieceIds`) against any other snapshot. This
 * was previously a fully-built but dead module (0 references anywhere) with an
 * in-memory-only `ProjectSnapshot` shape; it's now wired into VisualView's save
 * flow and persisted via the same local-first store pattern as measurement sets
 * and blocks.
 */

import type { LocalStoreRecord } from './localStore'
import { createLocalStore } from './localStore'
import type { VisualProject } from '../types/visual'
import type { PatternPiece } from '../types/visual'

export interface ProjectSnapshot extends LocalStoreRecord {
  /** The pattern this snapshot belongs to — versions are always scoped to one pattern. */
  patternId: string
  label?: string
  project: VisualProject
}

const store = createLocalStore<ProjectSnapshot>({
  idbDbName: 'patternsoft-version-history',
  idbStoreName: 'snapshots',
  lsKey: 'patternsoft-version-history:v1',
  tauriListCmd: 'ps_versions_list',
  tauriGetCmd: 'ps_versions_get',
  tauriPutCmd: 'ps_versions_put',
  tauriDeleteCmd: 'ps_versions_delete',
})

export function createSnapshotId(): string {
  return `snap-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

/** Build a snapshot record (does not persist it — call `addSnapshot` with the result). */
export function createSnapshot(patternId: string, project: VisualProject, label?: string): ProjectSnapshot {
  const now = new Date().toISOString()
  return {
    id: createSnapshotId(),
    patternId,
    createdAt: now,
    updatedAt: now,
    label,
    project: JSON.parse(JSON.stringify(project)),
  }
}

export function addSnapshot(snapshot: ProjectSnapshot): Promise<void> {
  return store.add(snapshot)
}

/**
 * All snapshots for one pattern, newest first. The underlying store has no
 * server-side filter (same as measurement sets/blocks — see `localStore.ts`),
 * so this lists everything and filters client-side; fine at desktop-app scale.
 */
export async function listSnapshotsForPattern(patternId: string): Promise<ProjectSnapshot[]> {
  const all = await store.list()
  return all.filter((s) => s.patternId === patternId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function removeSnapshot(id: string): Promise<void> {
  return store.remove(id)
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
