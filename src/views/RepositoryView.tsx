import { useEffect, useMemo, useState } from 'react'
import { Button } from '../ui/Button'
import type { PatternRecord } from '../services/repository'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import {
  addPattern,
  listPatterns,
  removePattern,
  searchPatterns,
  updatePattern,
  isTauri,
  listDirFiles,
  readProjectFile,
  writeProjectFile,
} from '../services/repository'
import { useSettings } from '../context/SettingsContext'
import { useAppLayout } from '../context/AppLayoutContext'
import { useStatusBarActions } from '../context/StatusBarContext'
import { PatternPreview } from '../components/PatternPreview'
import { DialogShell } from '../components/DialogShell'
import { HomeHero } from './HomeHero'
import type { PatternPiece } from '../types/visual'
import { generateThumbnailForRecord } from '../services/thumbnailRefresh'
import { exportBulkPatterns } from '../services/bundle'
import { tauriWriteBinaryFile } from '../services/tauriBinary'
import { t as tr, tn } from '../i18n'

/** Pieces to draw a live thumbnail from, when the record carries visual data. */
function visualPieces(p: PatternRecord): PatternPiece[] {
  const v = p.visual as { pieces?: PatternPiece[] } | undefined
  const pieces = Array.isArray(v?.pieces) ? v!.pieces : []
  return pieces.filter((x) => Array.isArray(x?.points) && x.points.length >= 2)
}

function relativeDate(iso: string): string {
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return ''
  const diff = Date.now() - t
  const min = 60_000
  const day = 86_400_000
  if (diff < min) return tr('Just now')
  if (diff < 60 * min) return tr('{0} min ago', Math.round(diff / min))
  if (diff < day) return tr('{0} h ago', Math.round(diff / (60 * min)))
  if (diff < 7 * day) return tr('{0} d ago', Math.round(diff / day))
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

interface RepositoryViewProps {
  onOpenPattern?: (record: PatternRecord) => void
  onAddPattern?: () => void
  onTrySample?: () => void
}

/** "Size 38, 40" for standard sizes; "For Anna" when the pattern was drafted for someone. */
function sizesText(sizes: string[]): string | null {
  if (!sizes.length) return null
  const standard = (s: string) => /^(\d{1,3}|x{0,3}[sml]|xx?l|\d?xl)$/i.test(s.trim())
  if (sizes.every(standard)) return tr('Size {0}', sizes.join(', '))
  if (sizes.length === 1) return tr('For {0}', sizes[0])
  return `${sizes.length} sizes`
}

export function RepositoryView({ onOpenPattern, onAddPattern, onTrySample }: RepositoryViewProps) {
  const { settings } = useSettings()
  const { setMessage } = useStatusBarActions()
  const [patterns, setPatterns] = useState<PatternRecord[]>([])
  const [search, setSearch] = useState('')
  const [folderFilter, setFolderFilter] = useState<string>('All')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notesEditorId, setNotesEditorId] = useState<string | null>(null)
  const [notesDraft, setNotesDraft] = useState('')
  const [nameDraft, setNameDraft] = useState('')
  const { documents, updateDocument } = useAppLayout()
  const [tagsDraft, setTagsDraft] = useState('')
  const [folderDraft, setFolderDraft] = useState('')
  const [notesSaving, setNotesSaving] = useState(false)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const [confirmBulkRemoveIds, setConfirmBulkRemoveIds] = useState<string[] | null>(null)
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
      setError(e instanceof Error ? e.message : tr('Failed to load patterns'))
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
      setError(e instanceof Error ? e.message : tr('Failed to remove'))
    }
  }

  const makeCopy = async (p: PatternRecord) => {
    setError(null)
    try {
      const now = new Date().toISOString()
      const copy: PatternRecord = {
        ...p,
        id: `pattern-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        name: `${p.name} (copy)`,
        projectPath: null,
        createdAt: now,
        updatedAt: now,
      }
      await addPattern(copy)
      setPatterns((prev) => [copy, ...prev])
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Could not copy the pattern'))
    }
  }

  const startEditNotes = (p: PatternRecord) => {
    setError(null)
    setNotesEditorId(p.id)
    setNameDraft(p.name)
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
      const current = patterns.find((p) => p.id === notesEditorId)
      const name = nameDraft.trim() || current?.name || 'Untitled'
      await updatePattern(notesEditorId, { name, notes, tags, folderPath: folderPath || undefined })
      setPatterns((prev) =>
        prev.map((p) =>
          p.id === notesEditorId ? { ...p, name, notes, tags, folderPath: folderPath || undefined, updatedAt: new Date().toISOString() } : p
        )
      )
      // Keep an open tab in step, so its next save doesn't bring the old name or notes back.
      const doc = documents.find((d) => d.id === notesEditorId)
      if (doc) updateDocument(doc.id, { name, pattern: doc.pattern ? { ...doc.pattern, name, notes, tags, folderPath: folderPath || undefined } : doc.pattern })
      setNotesEditorId(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Failed to save notes'))
    } finally {
      setNotesSaving(false)
    }
  }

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

  const anySelected = selectedIds.size > 0
  const toggleSelected = (id: string, checked: boolean) =>
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  const notesPattern = notesEditorId ? patterns.find((p) => p.id === notesEditorId) ?? null : null

  return (
    <div className="h-full min-h-0 overflow-auto" style={{ margin: 'calc(var(--panel-padding) * -1)', padding: 'var(--panel-padding)' }}>
      <div className="mx-auto flex flex-col" style={{ maxWidth: 1180, gap: 'var(--space-7)', paddingBottom: 'var(--space-7)' }}>
      <HomeHero hasPatterns={patterns.length > 0} />

      <section aria-labelledby="my-patterns-title" className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
        <h2 id="my-patterns-title" className="text-panel-title" style={{ color: 'var(--color-text)', marginRight: 'auto' }}>
          {tr('My patterns')}
          {patterns.length > 0 && (
            <span className="text-small" style={{ color: 'var(--color-text-muted)', fontWeight: 400, marginLeft: 8 }}>
              {patterns.length}
            </span>
          )}
        </h2>
        {patterns.length > 0 && (
          <>
            <input
              type="search"
              placeholder={tr('Search patterns…')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-base px-3 py-2 text-small focus-outline"
              style={{ width: 240 }}
              aria-label={tr('Search patterns')}
              id="projects-search"
            />
            {folderOptions.length > 1 && (
              <select
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="input-base px-3 py-2 text-small focus-outline"
                aria-label={tr('Folder filter')}
                title={tr('Filter by folder')}
              >
                {folderOptions.map((f) => (
                  <option key={f} value={f}>
                    {f === 'All' ? tr('All folders') : f}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
        <Button variant="primary" onClick={() => onAddPattern?.()} aria-label={tr('Start a new pattern')}>
          {tr('New pattern')}
        </Button>
      </div>

      {anySelected && (
        <div className="panel-chrome flex flex-wrap items-center focus-outline" style={{ padding: 'var(--space-3)', gap: 'var(--space-2)' }}>
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            {tr('{0} selected', selectedIds.size)}
          </span>
          <Button
            variant="destructive"
            onClick={() => {
              const ids = Array.from(selectedIds)
              if (ids.length === 1) setConfirmRemoveId(ids[0])
              else setConfirmBulkRemoveIds(ids)
            }}
          >
            {tr('Remove')}
          </Button>
          <input
            value={bulkFolder}
            onChange={(e) => setBulkFolder(e.target.value)}
            className="input-base px-3 py-2 text-small w-56"
            placeholder={tr('Move to folder…')}
            aria-label={tr('Bulk folder')}
          />
          <Button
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
            {tr('Move')}
          </Button>
          <Button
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
                    setMessage(tn(selected.length, 'Exported {0} pattern.', 'Exported {0} patterns.'), 2500)
                  }
                } else {
                  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: 'application/zip' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = `patterns-export-${Date.now()}.zip`
                  a.click()
                  URL.revokeObjectURL(url)
                  setMessage(tn(selected.length, 'Exported {0} pattern.', 'Exported {0} patterns.'), 2500)
                }
              } catch (e) {
                setError(e instanceof Error ? e.message : tr('Export failed'))
              }
            }}
          >
            {tr('Back up selected')}
          </Button>
          <Button variant="ghost" onClick={() => setSelectedIds(new Set())}>
            {tr('Clear selection')}
          </Button>
        </div>
      )}

      {error && (
        <div className="panel-chrome text-small" style={{ padding: 'var(--space-3) var(--space-4)', color: 'var(--color-error)' }} role="alert">
          {error}
        </div>
      )}

      <div>
        {loading ? (
          <div style={{ padding: 'var(--space-6)' }} role="status" aria-live="polite">
            <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>{tr('Loading…')}</p>
          </div>
        ) : sorted.length === 0 ? (
          patterns.length === 0 ? (
            <div
              className="flex flex-col items-center text-center"
              style={{ padding: 'var(--space-6)', border: '1px dashed var(--color-border)', borderRadius: 'var(--panel-radius)', gap: 'var(--space-2)' }}
            >
              <p className="text-body font-medium" style={{ color: 'var(--color-text)' }}>{tr('Your saved patterns will appear here')}</p>
              <p className="text-small" style={{ color: 'var(--color-text-muted)', maxWidth: 420 }}>
                {tr('Draft one from your measurements above, or open the example to see what a finished pattern looks like.')}
              </p>
              {onTrySample && (
                <Button onClick={() => onTrySample()}>{tr('Open the example pattern')}</Button>
              )}
            </div>
          ) : (
            <EmptyState compact title={tr('No patterns match your search.')} />
          )
        ) : (
          <>
          <ul className="list-none p-0 m-0 grid" style={{ gap: 'var(--space-4)', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
            {visibleSorted.map((p) => {
              const pieces = visualPieces(p)
              const checked = selectedIds.has(p.id)
              return (
              <li key={p.id} className="home-card group relative flex flex-col overflow-hidden" style={checked ? { borderColor: 'var(--color-accent)' } : undefined}>
                <button
                  type="button"
                  className="paper-grid block w-full focus-outline"
                  style={{ height: 150, borderBottom: '1px solid var(--color-border-subtle)', cursor: 'pointer' }}
                  onClick={() => onOpenPattern?.(p)}
                  aria-label={tr('Open {0}', p.name)}
                >
                  {pieces.length ? (
                    <PatternPreview pieces={pieces} detailed={false} style={{ width: '100%', height: '100%' }} label={tr('{0} thumbnail', p.name)} />
                  ) : p.thumbnailPath ? (
                    <img src={p.thumbnailPath} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                      {p.type === 'formula' ? tr('Formula draft') : tr('Empty pattern')}
                    </span>
                  )}
                </button>
                <label
                  className={`absolute top-2 left-2 flex items-center justify-center rounded ${anySelected || checked ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}`}
                  style={{ width: 26, height: 26, background: 'var(--color-surface)', border: '1px solid var(--color-border)', transition: 'opacity 120ms' }}
                  title={tr('Select')}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => toggleSelected(p.id, e.target.checked)}
                    aria-label={tr('Select {0}', p.name)}
                  />
                </label>
                <div className="flex items-start" style={{ padding: 'var(--space-3)', gap: 'var(--space-2)' }}>
                  <button type="button" className="min-w-0 flex-1 text-left focus-outline" onClick={() => onOpenPattern?.(p)}>
                    <span className="block font-medium text-small truncate" style={{ color: 'var(--color-text)' }} title={p.name}>{p.name}</span>
                    <span className="block text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
                      {[relativeDate(p.updatedAt), sizesText(p.sizes), (p.folderPath ?? '').trim() || null]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {(p.notes ?? '').trim() && (
                      <span className="block text-xs truncate" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
                        {(p.notes ?? '').trim()}
                      </span>
                    )}
                  </button>
                  <details className="relative shrink-0">
                    <summary
                      className="list-none cursor-pointer rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-outline"
                      style={{ width: 28, height: 28, color: 'var(--color-text-muted)' }}
                      aria-label={tr('More actions for {0}', p.name)}
                      title={tr('More')}
                    >
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden><circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="13" cy="8" r="1.4" /></svg>
                    </summary>
                    <div
                      className="absolute right-0 top-full z-50 mt-1 w-48 panel-chrome dropdown-menu"
                      role="menu"
                      onClick={(e) => {
                        // Close the menu once a choice is made.
                        if ((e.target as Element).closest('[role="menuitem"]')) e.currentTarget.closest('details')?.removeAttribute('open')
                      }}
                    >
                      {onOpenPattern && (
                        <button type="button" role="menuitem" className="menu-item" onClick={() => onOpenPattern(p)}>{tr('Open')}</button>
                      )}
                      <button type="button" role="menuitem" className="menu-item" onClick={() => startEditNotes(p)}>{tr('Rename, notes & folder…')}</button>
                      <button type="button" role="menuitem" className="menu-item" onClick={() => void makeCopy(p)}>{tr('Make a copy')}</button>
                      {!pieces.length && (
                      <button
                        type="button"
                        role="menuitem"
                        className="menu-item"
                        onClick={async () => {
                          try {
                            const thumb = generateThumbnailForRecord(p)
                            if (!thumb) {
                              setError(tr('Unable to refresh thumbnail for this pattern.'))
                              return
                            }
                            await updatePattern(p.id, { thumbnailPath: thumb })
                            setPatterns((prev) => prev.map((x) => (x.id === p.id ? { ...x, thumbnailPath: thumb } : x)))
                          } catch (e) {
                            setError(e instanceof Error ? e.message : tr('Failed to refresh thumbnail'))
                          }
                        }}
                      >
                        {tr('Refresh thumbnail')}
                      </button>
                      )}
                      {isTauri() && (settings.workspaceDir ?? '').trim() && p.projectPath && (
                        <button
                          type="button"
                          role="menuitem"
                          className="menu-item"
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
                              setHistoryError(e instanceof Error ? e.message : tr('Failed to load history'))
                            } finally {
                              setHistoryLoading(false)
                            }
                          }}
                        >
                          {tr('History…')}
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        className="menu-item"
                        style={{ color: 'var(--color-error)' }}
                        onClick={() => handleRemove(p.id)}
                        aria-label={tr('Remove {0}', p.name)}
                      >
                        {tr('Remove…')}
                      </button>
                    </div>
                  </details>
                </div>
              </li>
              )
            })}
          </ul>
          {hasMore && sorted.length > 0 && (
            <div className="mt-3 flex justify-center">
              <Button
                onClick={() => setVisibleCount((n) => Math.min(n + REPO_PAGE_SIZE, sorted.length))}
              >
                {tr('Load more ({0} remaining)', sorted.length - visibleCount)}
              </Button>
            </div>
          )}
          </>
        )}
      </div>
      </section>
      </div>

      <DialogShell
        open={notesPattern !== null}
        onClose={() => cancelEditNotes()}
        header={notesPattern ? tr('About {0}', notesPattern.name) : tr('About this pattern')}
        maxWidth="max-w-lg"
      >
        <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
          <label className="block text-small">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{tr('Name')}</span>
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="input-base w-full px-3 py-2 text-small"
              aria-label={tr('Pattern name')}
            />
          </label>
          <label className="block text-small">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{tr('Notes')}</span>
            <textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              className="input-base w-full px-3 py-2 text-small"
              rows={5}
              placeholder={tr("Fabric used, fit changes, what you'd do differently…")}
              aria-label={tr('Notes')}
            />
          </label>
          <label className="block text-small">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{tr('Tags')}</span>
            <input
              value={tagsDraft}
              onChange={(e) => setTagsDraft(e.target.value)}
              className="input-base w-full px-3 py-2 text-small"
              placeholder={tr('e.g. summer, linen, gift')}
              aria-label={tr('Tags')}
            />
          </label>
          <label className="block text-small">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{tr('Folder')}</span>
            <input
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              className="input-base w-full px-3 py-2 text-small"
              placeholder={tr('e.g. Skirts')}
              aria-label={tr('Folder')}
            />
          </label>
          <div className="flex items-center justify-end" style={{ gap: 'var(--space-2)' }}>
            <Button onClick={() => cancelEditNotes()} disabled={notesSaving}>{tr('Cancel')}</Button>
            <Button variant="primary" onClick={() => saveNotes()} disabled={notesSaving}>
              {notesSaving ? tr('Saving…') : tr('Save')}
            </Button>
          </div>
        </div>
      </DialogShell>

      {historyPattern && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={tr('Version history')}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHistoryPattern(null)
          }}
          style={{ background: 'rgba(0,0,0,0.35)' }}
        >
          <div className="panel-chrome w-full max-w-3xl overflow-auto" style={{ background: 'var(--color-surface)' }}>
            <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <div>
                <div className="text-panel-title">{tr('History')}</div>
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {historyPattern.name}
                </div>
              </div>
              <Button size="sm" onClick={() => setHistoryPattern(null)}>
                {tr('Close')}
              </Button>
            </div>

            <div className="p-4 space-y-3">
              {!isTauri() || !(settings.workspaceDir ?? '').trim() ? (
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {tr('History is only available in the desktop app with a workspace folder set.')}
                </div>
              ) : historyLoading ? (
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {tr('Loading…')}
                </div>
              ) : historyError ? (
                <div className="text-small" style={{ color: 'var(--color-error)' }}>
                  {historyError}
                </div>
              ) : historyFiles.length === 0 ? (
                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {tr('No snapshots yet. Save a pattern a few times to build history.')}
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
                        <Button
                          onClick={async () => {
                            try {
                              if (!historyPattern.projectPath) throw new Error('No projectPath to restore into')
                              const raw = await readProjectFile(file)
                              const parsed = JSON.parse(raw) as unknown
                              const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
                              const rec = obj?.record && typeof obj.record === 'object' ? (obj.record as PatternRecord) : null
                              if (!rec || rec.id !== historyPattern.id) throw new Error(tr('Snapshot does not match this pattern'))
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
                          {tr('Restore')}
                        </Button>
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
        title={tr('Remove pattern')}
        message={confirmRemoveId ? tr('Remove "{0}" from My patterns? This cannot be undone.', patterns.find((p) => p.id === confirmRemoveId)?.name ?? 'this pattern') : ''}
        confirmLabel={tr('Remove')}
        variant="destructive"
        icon="warning"
        onConfirm={() => confirmRemoveId !== null && doRemove(confirmRemoveId)}
        onCancel={() => setConfirmRemoveId(null)}
      />
      <ConfirmDialog
        open={confirmBulkRemoveIds !== null && confirmBulkRemoveIds.length > 0}
        title={tr('Remove patterns')}
        message={
          confirmBulkRemoveIds
            ? tr('Remove {0} patterns from My patterns? This cannot be undone.', confirmBulkRemoveIds.length)
            : ''
        }
        confirmLabel={tr('Remove')}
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
