import type { ProjectSnapshot } from '../../services/snapshotHistory'
import { changedPieceIds } from '../../services/snapshotHistory'
import type { VisualProject } from '../../types/visual'

export interface VersionHistoryPanelProps {
  snapshots: ProjectSnapshot[]
  loading: boolean
  /** The project as it currently stands in the editor — used to show what's changed since each snapshot. */
  currentProject: VisualProject
  onCreate: () => void
  onRestore: (snapshot: ProjectSnapshot) => void
  onDelete: (snapshot: ProjectSnapshot) => void
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

/**
 * Presentational version-history list: create a snapshot, see how many pieces
 * changed since each one (relative to the live editor state), restore, or
 * delete. State (snapshots, persistence, and what "restore" actually writes
 * back) lives in the parent — this component only renders and calls back.
 */
export function VersionHistoryPanel({ snapshots, loading, currentProject, onCreate, onRestore, onDelete }: VersionHistoryPanelProps) {
  return (
    <div className="panel-chrome p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="text-small font-medium">Version history</div>
        <button type="button" className="btn-secondary px-2 py-1 text-small" onClick={onCreate}>
          Save snapshot
        </button>
      </div>
      {loading ? (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Loading…
        </p>
      ) : snapshots.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          No snapshots yet. Saving the pattern takes one automatically, or save one manually above.
        </p>
      ) : (
        <ul className="space-y-2">
          {snapshots.map((snap) => {
            const changed = changedPieceIds(snap, { ...snap, project: currentProject })
            return (
              <li key={snap.id} className="flex items-start justify-between gap-2 panel-chrome p-2">
                <div className="min-w-0">
                  <div className="text-small font-medium truncate">{snap.label || 'Snapshot'}</div>
                  <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    {formatTimestamp(snap.createdAt)}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    {changed.size === 0 ? 'No changes since this snapshot' : `${changed.size} piece${changed.size === 1 ? '' : 's'} changed since`}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" className="btn-secondary px-2 py-1 text-small" onClick={() => onRestore(snap)}>
                    Restore
                  </button>
                  <button
                    type="button"
                    className="text-xs hover:underline"
                    style={{ color: 'var(--color-error)' }}
                    onClick={() => onDelete(snap)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
