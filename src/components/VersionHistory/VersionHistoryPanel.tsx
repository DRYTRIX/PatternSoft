import { useState } from 'react'
import type { ProjectSnapshot } from '../../services/snapshotHistory'
import { changedPieceIds } from '../../services/snapshotHistory'
import type { VisualProject } from '../../types/visual'
import { t, tn, tName } from '../../i18n'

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
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

/** Older snapshots were labelled with internal names; show them the way people would say it. */
function displayLabel(label: string | undefined): string {
  if (!label) return t('Saved version')
  if (label === 'Save') return t('Saved')
  if (label === 'Manual snapshot') return t('Kept by hand')
  if (label === 'Before parametric upgrade') return t('Automatic backup before a format update')
  return tName(label)
}

/**
 * Presentational version-history list: create a snapshot, see how many pieces
 * changed since each one (relative to the live editor state), restore, or
 * delete. State (snapshots, persistence, and what "restore" actually writes
 * back) lives in the parent — this component only renders and calls back.
 */
export function VersionHistoryPanel({ snapshots, loading, currentProject, onCreate, onRestore, onDelete }: VersionHistoryPanelProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-3">
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          {t('A copy is kept every time you save. Restoring one replaces what’s on screen — undo (Ctrl+Z) takes you back.')}
        </p>
        <button type="button" className="btn-secondary px-2 py-1 text-small shrink-0" onClick={onCreate}>
          {t('Keep a copy now')}
        </button>
      </div>
      {loading ? (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {t('Loading…')}
        </p>
      ) : snapshots.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {t('No saved versions yet. Saving the pattern keeps one automatically.')}
        </p>
      ) : (
        <ul className="space-y-2">
          {snapshots.map((snap) => {
            const changed = changedPieceIds(snap, { ...snap, project: currentProject })
            const confirming = confirmDeleteId === snap.id
            return (
              <li key={snap.id} className="flex items-start justify-between gap-2 panel-chrome p-2">
                <div className="min-w-0">
                  <div className="text-small font-medium truncate">{displayLabel(snap.label)}</div>
                  <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    {formatTimestamp(snap.createdAt)}
                    {' · '}
                    {changed.size === 0
                      ? t('pieces same as now')
                      : tn(changed.size, '{0} piece different from now', '{0} pieces different from now')}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {confirming ? (
                    <>
                      <span className="text-xs">{t('Delete this version?')}</span>
                      <button
                        type="button"
                        className="btn-secondary px-2 py-1 text-small"
                        style={{ color: 'var(--color-error)' }}
                        onClick={() => {
                          setConfirmDeleteId(null)
                          onDelete(snap)
                        }}
                      >
                        {t('Delete')}
                      </button>
                      <button type="button" className="btn-secondary px-2 py-1 text-small" onClick={() => setConfirmDeleteId(null)}>
                        {t('Keep')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-secondary px-2 py-1 text-small"
                        onClick={() => onRestore(snap)}
                      >
                        {t('Restore')}
                      </button>
                      <button
                        type="button"
                        className="text-xs hover:underline"
                        style={{ color: 'var(--color-error)' }}
                        onClick={() => setConfirmDeleteId(snap.id)}
                      >
                        {t('Delete')}
                      </button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
