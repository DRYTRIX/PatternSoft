import { useEffect, useMemo, useState } from 'react'
import type { PatternRecord } from '../services/repository'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import {
  listPatterns,
  removePattern,
  searchPatterns,
  addPattern,
  updatePattern,
  isTauri,
  listDirFiles,
  readProjectFile,
  writeProjectFile,
} from '../services/repository'
import { useSettings } from '../context/SettingsContext'
import { useStatusBarActions } from '../context/StatusBarContext'
import { useRecentDocuments } from '../hooks/useRecentDocuments'
import { generateThumbnailForRecord } from '../services/thumbnailRefresh'
import { exportBulkPatterns } from '../services/bundle'
import { tauriWriteBinaryFile } from '../services/tauriBinary'

function generateId(): string {
  return `pattern-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

interface RepositoryViewProps {
  onOpenPattern?: (record: PatternRecord) => void
  onAddPattern?: () => void
  onTrySample?: () => void
}

export function RepositoryView({ onOpenPattern, onAddPattern, onTrySample }: RepositoryViewProps) {
  const { settings } = useSettings()
  const { setMessage } = useStatusBarActions()
  const [patterns, setPatterns] = useState<PatternRecord[]>([])
  const [search, setSearch] = useState('')
  const [folderFilter, setFolderFilter] = useState<string>('All')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<'parametric' | 'visual' | 'formula'>('parametric')
  const [newFolder, setNewFolder] = useState('')
  const [notesEditorId, setNotesEditorId] = useState<string | null>(null)
  const [notesDraft, setNotesDraft] = useState('')
  const [tagsDraft, setTagsDraft] = useState('')
  const [folderDraft, setFolderDraft] = useState('')
  const [notesSaving, setNotesSaving] = useState(false)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const [confirmBulkRemoveIds, setConfirmBulkRemoveIds] = useState<string[] | null>(null)
  const [addNameError, setAddNameError] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [bulkFolder, setBulkFolder] = useState('')
  const [historyPattern, setHistoryPattern] = useState<PatternRecord | null>(null)
  const [historyFiles, setHistoryFiles] = useState<string[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const REPO_PAGE_SIZE = 50
  const [visibleCount, setVisibleCount] = useState(REPO_PAGE_SIZE)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await listPatterns()
      setPatterns(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load patterns')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev
      const existing = new Set(patterns.map((p) => p.id))
      const next = new Set<string>()
      for (const id of prev) {
        if (existing.has(id)) next.add(id)
      }
      return next
    })
  }, [patterns])

  const folderOptions = useMemo(() => {
    const s = new Set<string>()
    for (const p of patterns) {
      const fp = (p.folderPath ?? '').trim()
      if (fp) s.add(fp)
    }
    return ['All', ...Array.from(s).sort((a, b) => a.localeCompare(b))]
  }, [patterns])

  const handleRemove = async (id: string) => {
    setConfirmRemoveId(id)
  }

  const doRemove = async (id: string) => {
    try {
      await removePattern(id)
      setPatterns((prev) => prev.filter((p) => p.id !== id))
      setConfirmRemoveId(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove')
    }
  }

  const handleAdd = async () => {
    const name = newName.trim()
    if (!name) {
      setAddNameError(true)
      return
    }
    setAddNameError(false)
    const record: PatternRecord = {
      id: generateId(),
      type: newType,
      name,
      description: '',
      notes: '',
      tags: [],
      folderPath: newFolder.trim() || undefined,
      sizes: [],
      thumbnailPath: null,
      projectPath: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    try {
      await addPattern(record)
      setPatterns((prev) => [...prev, record])
      setNewName('')
      setNewFolder('')
      setShowAdd(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add')
    }
  }

  const startEditNotes = (p: PatternRecord) => {
    setError(null)
    setNotesEditorId(p.id)
    setNotesDraft(p.notes ?? '')
    setTagsDraft((p.tags ?? []).join(', '))
    setFolderDraft(p.folderPath ?? '')
  }

  const cancelEditNotes = () => {
    setNotesEditorId(null)
    setNotesDraft('')
    setTagsDraft('')
    setFolderDraft('')
  }

  const saveNotes = async () => {
    if (!notesEditorId || notesSaving) return
    setNotesSaving(true)
    setError(null)
    try {
      const notes = notesDraft
      const tags = (tagsDraft ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      const folderPath = folderDraft.trim()
      await updatePattern(notesEditorId, { notes, tags, folderPath: folderPath || undefined })
      setPatterns((prev) =>
        prev.map((p) =>
          p.id === notesEditorId ? { ...p, notes, tags, folderPath: folderPath || undefined, updatedAt: new Date().toISOString() } : p
        )
      )
      setNotesEditorId(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save notes')
    } finally {
      setNotesSaving(false)
    }
  }

  const { recent } = useRecentDocuments()
  const recentPatterns = useMemo(() => {
    const byId = new Map(patterns.map((p) => [p.id, p]))
    return recent.map((e) => byId.get(e.id)).filter((p): p is PatternRecord => p != null)
  }, [recent, patterns])

  const filtered = searchPatterns(patterns, search).filter((p) => {
    if (folderFilter === 'All') return true
    return (p.folderPath ?? '').trim() === folderFilter
  })
  const sorted = [...filtered].sort((a, b) => {
    if (settings.repositorySort === 'name') return a.name.localeCompare(b.name)
    return b.updatedAt.localeCompare(a.updatedAt)
  })
  const visibleSorted = sorted.slice(0, visibleCount)
  const hasMore = visibleCount < sorted.length
  useEffect(() => {
    setVisibleCount(REPO_PAGE_SIZE)
  }, [search, folderFilter, settings.repositorySort])

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden" style={{ gap: 'var(--space-4)' }}>
      <h2 className="text-window-title" style={{ color: 'var(--color-text)', marginBottom: 0 }}>Repository</h2>
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-4)' }}>
        <input
          type="search"
          placeholder="Search patterns..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input-base flex-1 min-w-0 max-w-sm px-3 py-2 text-small focus-outline"
          style={{ maxWidth: 320 }}
          aria-label="Search patterns"
          id="projects-search"
        />
        <select
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value)}
          className="input-base px-3 py-2 text-small focus-outline"
          aria-label="Folder filter"
          title="Filter by folder"
        >
          {folderOptions.map((f) => (
            <option key={f} value={f}>
              {f === 'All' ? 'All folders' : f}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="btn-primary px-4 py-2 text-small"
          aria-label="Add new pattern"
        >
          Add pattern
        </button>
      </div>

      {recentPatterns.length > 0 && (
        <section className="panel-chrome" style={{ padding: 'var(--space-4)' }} aria-label="Recent">
          <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-2)' }}>Recent</h3>
          <div className="flex flex-wrap gap-2">
            {recentPatterns.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenPattern?.(p)}
                className="btn-secondary px-3 py-2 text-small"
              >
                {p.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="panel-chrome" style={{ padding: 'var(--space-4)' }} aria-label="Templates">
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-2)' }}>Templates</h3>
        <p className="text-small mb-3" style={{ color: 'var(--color-text-muted)' }}>
          Start from a block or garment template (visual editor).
        </p>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('patternsoft-open-template-picker'))}
          className="btn-secondary px-3 py-2 text-small"
        >
          New from template…
        </button>
      </section>

      {selectedIds.size > 0 && (
        <div className="panel-chrome flex flex-wrap items-center focus-outline" style={{ padding: 'var(--space-3)', gap: 'var(--space-2)' }}>
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Selected: {selectedIds.size}
          </span>
          <button
            type="button"
            className="btn-destructive px-3 py-2 text-small"
            onClick={() => {
              const ids = Array.from(selectedIds)
              if (ids.length === 1) setConfirmRemoveId(ids[0])
              else setConfirmBulkRemoveIds(ids)
            }}
          >
            Remove
          </button>
          <input
            value={bulkFolder}
            onChange={(e) => setBulkFolder(e.target.value)}
            className="input-base px-3 py-2 text-small w-56"
            placeholder="Move to folder…"
            aria-label="Bulk folder"
          />
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small"
            onClick={async () => {
              const fp = bulkFolder.trim()
              const ids = Array.from(selectedIds)
              if (!ids.length) return
              await Promise.all(ids.map((id) => updatePattern(id, { folderPath: fp || undefined }).catch(() => null)))
              setPatterns((prev) => prev.map((p) => (selectedIds.has(p.id) ? { ...p, folderPath: fp || undefined } : p)))
              setBulkFolder('')
              setSelectedIds(new Set())
            }}
          >
            Move
          </button>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small"
            onClick={async () => {
              const selected = patterns.filter((p) => selectedIds.has(p.id))
              if (!selected.length) return
              try {
                const bytes = await exportBulkPatterns(selected)
                if (isTauri()) {
                  const { save } = await import('@tauri-apps/plugin-dialog')
                  const path = await save({
                    defaultPath: `patterns-export-${Date.now()}.zip`,
                    filters: [{ name: 'ZIP', extensions: ['zip'] }],
                  })
                  if (path) {
                    await tauriWriteBinaryFile(path, bytes)
                    setMessage(`Exported ${selected.length} pattern(s).`, 2500)
                  }
                } else {
                  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: 'application/zip' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = `patterns-export-${Date.now()}.zip`
                  a.click()
                  URL.revokeObjectURL(url)
                  setMessage(`Exported ${selected.length} pattern(s).`, 2500)
                }
              } catch (e) {
                setMessage(e instanceof Error ? e.message : 'Export failed', 3500)
              }
            }}
          >
            Export selected
          </button>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small"
            onClick={() => setSelectedIds(new Set())}
          >
            Clear
          </button>
        </div>
      )}

      {error && (
        <div className="panel-chrome text-small" style={{ padding: 'var(--space-3) var(--space-4)', color: 'var(--color-error)' }} role="alert">
          {error}
        </div>
      )}

      {showAdd && (
        <div className="panel-chrome" style={{ padding: 'var(--space-4)' }}>
          <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-2)' }}>New pattern</h3>
          <div className="flex flex-col" style={{ gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
            <label className="block text-small font-medium" style={{ color: 'var(--color-text-muted)' }}>
              Pattern name
            </label>
            <input
              type="text"
              placeholder="Pattern name"
              value={newName}
              onChange={(e) => { setNewName(e.target.value); setAddNameError(false) }}
              className={`input-base px-3 py-2 text-small focus-outline ${addNameError ? 'error' : ''}`}
              style={{ width: 192 }}
              aria-invalid={addNameError}
              aria-describedby={addNameError ? 'new-pattern-name-error' : undefined}
              aria-label="Pattern name"
            />
            {addNameError && (
              <p id="new-pattern-name-error" className="text-small" style={{ color: 'var(--color-error)' }}>
                Name is required.
              </p>
            )}
            <label className="block text-small font-medium" style={{ color: 'var(--color-text-muted)' }}>
              Folder (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Womens/Tops"
              value={newFolder}
              onChange={(e) => setNewFolder(e.target.value)}
              className="input-base px-3 py-2 text-small focus-outline"
              style={{ width: 288 }}
              aria-label="New pattern folder"
            />
          </div>
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
            <label className="text-small font-medium" style={{ color: 'var(--color-text-muted)' }} htmlFor="new-pattern-type">
              Type
            </label>
            <select
              id="new-pattern-type"
              value={newType}
              onChange={(e) => setNewType(e.target.value as 'parametric' | 'visual' | 'formula')}
              className="input-base px-3 py-2 text-small focus-outline"
              aria-label="Pattern type"
            >
              <option value="parametric">Parametric</option>
              <option value="visual">Visual</option>
              <option value="formula">Formula</option>
            </select>
            <button type="button" onClick={handleAdd} className="btn-primary px-3 py-2 text-small">
              Save
            </button>
            <button
              type="button"
              onClick={() => { setShowAdd(false); setNewName(''); setNewFolder('') }}
              className="btn-secondary px-3 py-2 text-small"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto">
        {loading ? (
          <div style={{ padding: 'var(--space-6)' }} role="status" aria-live="polite">
            <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>Loading…</p>
          </div>
        ) : sorted.length === 0 ? (
          patterns.length === 0 ? (
            <EmptyState
              title="No patterns yet"
              description="Create a new pattern, open one from a file, or try a sample project to get started."
              action={{ label: 'Add pattern', onClick: () => onAddPattern?.() }}
              secondaryAction={onTrySample ? { label: 'Try a sample project', onClick: () => onTrySample() } : undefined}
            />
          ) : (
            <EmptyState
              compact
              title="No patterns match your search."
            />
          )
        ) : (
          <>
          <ul className="list-none p-0 m-0 flex flex-col" style={{ gap: 'var(--space-2)' }}>
            {visibleSorted.map((p) => (
              <li key={p.id} className="panel-chrome" style={{ padding: 'var(--space-3) var(--space-4)' }}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex items-start gap-3">
                    <div
                      className="h-12 w-12 rounded overflow-hidden shrink-0"
                      style={{ border: '1px solid var(--color-border-subtle)', background: 'var(--color-surface)' }}
                      aria-hidden
                    >
                      {p.thumbnailPath ? (
                        <img src={p.thumbnailPath} alt="" className="h-full w-full object-contain" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-xs" style={{ color: 'var(--color-text-muted)' }}>
                          {p.type === 'parametric' ? 'P' : 'V'}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-body">{p.name}</span>
                        <span className="text-small capitalize" style={{ color: 'var(--color-text-muted)' }}>
                          {p.type}
                        </span>
                        {p.sizes.length > 0 && (
                          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                            ({p.sizes.join(', ')})
                          </span>
                        )}
                        {(p.folderPath ?? '').trim() && (
                          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                            • {(p.folderPath ?? '').trim()}
                          </span>
                        )}
                      </div>
                      {(p.notes ?? '').trim() && notesEditorId !== p.id && (
                        <p className="text-small mt-1 truncate" style={{ color: 'var(--color-text-muted)' }}>
                          Notes: {(p.notes ?? '').trim()}
                        </p>
                      )}
                    </div>
                  </div>

                  <span className="flex gap-2 shrink-0">
                    <label className="flex items-center gap-2 text-small" style={{ color: 'var(--color-text-muted)' }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(p.id)}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setSelectedIds((prev) => {
                            const next = new Set(prev)
                            if (checked) next.add(p.id)
                            else next.delete(p.id)
                            return next
                          })
                        }}
                        aria-label={`Select ${p.name}`}
                      />
                      Select
                    </label>
                    {onOpenPattern && (
                      <button
                        type="button"
                        onClick={() => onOpenPattern(p)}
                        className="text-small hover:underline"
                        style={{ color: 'var(--color-accent)' }}
                      >
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const thumb = generateThumbnailForRecord(p)
                          if (!thumb) {
                            setError('Unable to refresh thumbnail for this pattern.')
                            return
                          }
                          await updatePattern(p.id, { thumbnailPath: thumb })
                          setPatterns((prev) => prev.map((x) => (x.id === p.id ? { ...x, thumbnailPath: thumb } : x)))
                        } catch (e) {
                          setError(e instanceof Error ? e.message : 'Failed to refresh thumbnail')
                        }
                      }}
                      className="text-small hover:underline"
                      style={{ color: 'var(--color-accent)' }}
                    >
                      Refresh thumbnail
                    </button>
                    {isTauri() && (settings.workspaceDir ?? '').trim() && p.projectPath && (
                      <button
                        type="button"
                        onClick={async () => {
                          setHistoryPattern(p)
                          setHistoryFiles([])
                          setHistoryError(null)
                          setHistoryLoading(true)
                          try {
                            const pathMod = await import('@tauri-apps/api/path')
                            const dir = await pathMod.join(settings.workspaceDir as string, 'PatternSoft', '.patternsoft', 'history', p.id)
                            const files = await listDirFiles(dir).catch(() => [])
                            const snap = (files ?? [])
                              .filter((f) => typeof f === 'string' && f.endsWith('.patternsoft.json'))
                              .sort((a, b) => b.localeCompare(a))
                            setHistoryFiles(snap)
                          } catch (e) {
                            setHistoryError(e instanceof Error ? e.message : 'Failed to load history')
                          } finally {
                            setHistoryLoading(false)
                          }
                        }}
                        className="text-small hover:underline"
                        style={{ color: 'var(--color-accent)' }}
                      >
                        History
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startEditNotes(p)}
                      className="text-small hover:underline"
                      style={{ color: 'var(--color-accent)' }}
                    >
                      Notes
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(p.id)}
                      className="btn-destructive text-small px-2 py-1"
                      aria-label={`Remove ${p.name}`}
                    >
                      Remove
                    </button>
                  </span>
                </div>

                {notesEditorId === p.id && (
                  <div className="mt-3">
                    <label className="block text-small mb-2">
                      <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Folder</span>
                      <input
                        value={folderDraft}
                        onChange={(e) => setFolderDraft(e.target.value)}
                        className="input-base w-full px-3 py-2 text-small"
                        placeholder="e.g. Womens/Tops"
                        aria-label={`Folder for ${p.name}`}
                      />
                    </label>
                    <label className="block text-small mb-2">
                      <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Tags</span>
                      <input
                        value={tagsDraft}
                        onChange={(e) => setTagsDraft(e.target.value)}
                        className="input-base w-full px-3 py-2 text-small"
                        placeholder="e.g. blouse, woven"
                        aria-label={`Tags for ${p.name}`}
                      />
                    </label>
                    <textarea
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      className="input-base w-full px-3 py-2 text-small"
                      rows={4}
                      placeholder="Add notes for this pattern…"
                      aria-label={`Notes for ${p.name}`}
                    />
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        className="btn-primary px-3 py-2 text-small"
                        onClick={() => saveNotes()}
                        disabled={notesSaving}
                      >
                        {notesSaving ? 'Saving…' : 'Save notes'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-small"
                        onClick={() => cancelEditNotes()}
                        disabled={notesSaving}
                      >
                        Cancel
                      </button>
                      <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                        Saved with this pattern in the repository.
                      </span>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {hasMore && sorted.length > 0 && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-small"
                onClick={() => setVisibleCount((n) => Math.min(n + REPO_PAGE_SIZE, sorted.length))}
              >
                Load more ({sorted.length - visibleCount} remaining)
              </button>
            </div>
          )}
          </>
        )}
      </div>

      {historyPattern && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Version history"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHistoryPattern(null)
          }}
          style={{ background: 'rgba(0,0,0,0.35)' }}
        >
          <div className="panel-chrome w-full max-w-3xl overflow-auto" style={{ background: 'var(--color-surface)' }}>
            <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <div>
                <div className="text-panel-title">History</div>
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {historyPattern.name}
                </div>
              </div>
              <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={() => setHistoryPattern(null)}>
                Close
              </button>
            </div>

            <div className="p-4 space-y-3">
              {!isTauri() || !(settings.workspaceDir ?? '').trim() ? (
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  History is only available in the desktop app with a workspace folder set.
                </div>
              ) : historyLoading ? (
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  Loading…
                </div>
              ) : historyError ? (
                <div className="text-small" style={{ color: 'var(--color-error)' }}>
                  {historyError}
                </div>
              ) : historyFiles.length === 0 ? (
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  No snapshots yet. Save a pattern a few times to build history.
                </div>
              ) : (
                <ul className="space-y-2">
                  {historyFiles.slice(0, 50).map((file) => {
                    const base = file.split(/[\\/]/).pop() ?? file
                                    const stem = base.replace('.patternsoft.json', '')
                                    const timePart = stem.slice(11).replace(/^(\d{2})-(\d{2})-(\d{2})-(\d{3})Z?$/, '$1:$2:$3.$4')
                                    const isoLike = stem.length >= 23 ? stem.slice(0, 10) + 'T' + timePart + 'Z' : stem
                                    const friendlyDate = stem.length >= 19 ? (() => { const d = new Date(isoLike); return isNaN(d.getTime()) ? stem : d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) })() : stem
                    return (
                      <li key={file} className="panel-chrome p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-small font-medium truncate" title={file}>{friendlyDate}</div>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary px-3 py-2 text-small"
                          onClick={async () => {
                            try {
                              if (!historyPattern.projectPath) throw new Error('No projectPath to restore into')
                              const raw = await readProjectFile(file)
                              const parsed = JSON.parse(raw) as unknown
                              const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
                              const rec = obj?.record && typeof obj.record === 'object' ? (obj.record as PatternRecord) : null
                              if (!rec || rec.id !== historyPattern.id) throw new Error('Snapshot does not match this pattern')
                              const restored: PatternRecord = {
                                ...historyPattern,
                                ...rec,
                                id: historyPattern.id,
                                projectPath: historyPattern.projectPath,
                              }
                              await updatePattern(historyPattern.id, restored)
                              await writeProjectFile(historyPattern.projectPath, JSON.stringify({ version: 1 as const, record: restored }, null, 2))
                              setHistoryPattern(null)
                              await load()
                            } catch (e) {
                              setHistoryError(e instanceof Error ? e.message : 'Restore failed')
                            }
                          }}
                        >
                          Restore
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmRemoveId !== null}
        title="Remove pattern"
        message={confirmRemoveId ? `Remove "${patterns.find((p) => p.id === confirmRemoveId)?.name ?? 'this pattern'}" from the repository? This cannot be undone.` : ''}
        confirmLabel="Remove"
        variant="destructive"
        icon="warning"
        onConfirm={() => confirmRemoveId !== null && doRemove(confirmRemoveId)}
        onCancel={() => setConfirmRemoveId(null)}
      />
      <ConfirmDialog
        open={confirmBulkRemoveIds !== null && confirmBulkRemoveIds.length > 0}
        title="Remove patterns"
        message={
          confirmBulkRemoveIds
            ? `Remove ${confirmBulkRemoveIds.length} patterns from the repository? This cannot be undone.`
            : ''
        }
        confirmLabel="Remove"
        variant="destructive"
        icon="warning"
        onConfirm={() => {
          if (confirmBulkRemoveIds == null) return
          Promise.all(confirmBulkRemoveIds.map((id) => removePattern(id).catch(() => null))).then(() => void load())
          setSelectedIds(new Set())
          setConfirmBulkRemoveIds(null)
        }}
        onCancel={() => setConfirmBulkRemoveIds(null)}
      />
    </div>
  )
}
