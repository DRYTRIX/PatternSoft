import { useEffect, useState } from 'react'
import { listPatterns, removePattern, searchPatterns } from '../../services/repository'
import { ConfirmDialog } from '../ConfirmDialog'
import type { PatternRecord } from '../../services/repository'
import type { OpenDocument } from '../../context/AppLayoutContext'
import { useSettings } from '../../context/SettingsContext'

interface ProjectsPanelProps {
  onOpenPattern: (doc: OpenDocument) => void
}

export function ProjectsPanel({ onOpenPattern }: ProjectsPanelProps) {
  const { settings } = useSettings()
  const [patterns, setPatterns] = useState<PatternRecord[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await listPatterns()
      setPatterns(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleOpen = (record: PatternRecord) => {
    onOpenPattern({
      id: record.id,
      type: record.type,
      name: record.name,
      pattern: record,
    })
  }

  const handleRemove = (id: string) => {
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

  const filtered = searchPatterns(patterns, search)
  const sorted = [...filtered].sort((a, b) => {
    if (settings.repositorySort === 'name') return a.name.localeCompare(b.name)
    return b.updatedAt.localeCompare(a.updatedAt)
  })

  return (
    <div className="flex flex-col gap-3 h-full">
      <input
        id="projects-search"
        type="search"
        placeholder="Search patterns..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="input-base w-full px-2 py-1.5 text-small"
        aria-label="Search patterns"
      />
      {error && (
        <p className="text-small" style={{ color: 'var(--color-error)' }}>
          {error}
        </p>
      )}
      {loading ? (
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          Loading…
        </p>
      ) : sorted.length === 0 ? (
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          {patterns.length === 0 ? 'No patterns yet.' : 'No matches.'}
        </p>
      ) : (
        <ul className="space-y-1 overflow-auto">
          {sorted.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 py-1.5 px-2 rounded"
              style={{ border: '1px solid var(--color-border-subtle)' }}
            >
              <span className="flex items-center gap-2 min-w-0 flex-1">
                <span
                  className="h-7 w-7 rounded overflow-hidden shrink-0"
                  style={{ border: '1px solid var(--color-border-subtle)', background: 'var(--color-surface)' }}
                  aria-hidden
                >
                  {p.thumbnailPath ? (
                    <img src={p.thumbnailPath} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <span className="h-full w-full flex items-center justify-center text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                      {p.type === 'parametric' ? 'P' : 'V'}
                    </span>
                  )}
                </span>
                <span className="text-small truncate min-w-0" title={p.name}>
                  {p.name}
                </span>
              </span>
              <span className="flex gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpen(p)}
                  className="text-small px-2 py-0.5 rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
                  style={{ color: 'var(--color-accent)' }}
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(p.id)}
                  className="btn-destructive text-small px-2 py-0.5"
                  aria-label={`Remove ${p.name}`}
                >
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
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
    </div>
  )
}
