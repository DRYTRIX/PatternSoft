import { useEffect, useMemo, useRef, useState } from 'react'
import type { TemplateManifestEntry } from '../services/templateLibrary'
import { getTemplateManifest, loadTemplateSvg } from '../services/templateLibrary'
import { useSettings } from '../context/SettingsContext'

type PickerChoice =
  | { kind: 'blank' }
  | { kind: 'template'; template: TemplateManifestEntry; size?: string }

export function TemplatePickerModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (choice: PickerChoice) => void
}) {
  const { settings } = useSettings()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [templates, setTemplates] = useState<TemplateManifestEntry[]>([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('All')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedSize, setSelectedSize] = useState<string | undefined>(undefined)
  const [previewSvg, setPreviewSvg] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  const selected = useMemo(
    () => (selectedId ? templates.find((t) => t.id === selectedId) ?? null : null),
    [selectedId, templates]
  )

  const categories = useMemo(() => {
    const s = new Set<string>(templates.map((t) => t.category).filter(Boolean))
    const preferred = ['Blocks', 'Garments', 'Details']
    const preferredPresent = preferred.filter((c) => s.has(c))
    const rest = Array.from(s)
      .filter((c) => !preferred.includes(c))
      .sort((a, b) => a.localeCompare(b))
    return ['All', ...preferredPresent, ...rest]
  }, [templates])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return templates
      .filter((t) => (category === 'All' ? true : t.category === category))
      .filter((t) => (!q ? true : t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [templates, query, category])

  useEffect(() => {
    if (!open) return
    setLoading(true)
    setError(null)
    setQuery('')
    setCategory('All')
    setSelectedId(null)
    setSelectedSize(undefined)
    setPreviewSvg(null)
    setPreviewError(null)
    setPreviewLoading(false)
    getTemplateManifest(settings.templateLocations)
      .then((list) => {
        setTemplates(list)
        setSelectedId(list.length ? list[0].id : null)
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load templates'))
      .finally(() => setLoading(false))
  }, [open, settings.templateLocations])

  const dialogRef = useRef<HTMLDivElement>(null)
  const previousActiveRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    previousActiveRef.current = document.activeElement as HTMLElement | null
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
        previousActiveRef.current?.focus()
        return
      }
      if (e.key !== 'Tab' || !dialogRef.current) return
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault()
          last.focus()
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    const raf = requestAnimationFrame(() => {
      const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      firstFocusable?.focus()
    })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKeyDown)
      previousActiveRef.current?.focus()
    }
  }, [onClose, open])

  useEffect(() => {
    if (!selected) return
    const sizes = selected.sizes
    if (sizes?.length) setSelectedSize((prev) => (prev && sizes.includes(prev) ? prev : sizes[0]))
    else setSelectedSize(undefined)
    setPreviewError(null)
    setPreviewLoading(false)
  }, [selected])

  useEffect(() => {
    if (!open || !selected) return
    setPreviewSvg(null)
    setPreviewError(null)
    setPreviewLoading(true)
    let cancelled = false
    loadTemplateSvg(selected, selectedSize)
      .then((svg) => {
        if (cancelled) return
        setPreviewSvg(svg)
        setPreviewError(null)
        setPreviewLoading(false)
      })
      .catch((e) => {
        if (cancelled) return
        setPreviewSvg(null)
        setPreviewError(e instanceof Error ? e.message : 'Preview unavailable.')
        setPreviewLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, selected, selectedSize])

  if (!open) return null

  const handleClose = () => {
    onClose()
    previousActiveRef.current?.focus()
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Start a new visual pattern"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose()
      }}
      style={{ background: 'rgba(0,0,0,0.35)' }}
    >
      <div ref={dialogRef} className="panel-chrome w-full max-w-5xl overflow-auto" style={{ background: 'var(--color-surface)' }}>
        <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <div>
            <div className="text-panel-title">New visual pattern</div>
            <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Start blank, or pick a starter block and load it into the canvas.
            </div>
          </div>
          <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={handleClose}>
            Close
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[320px_minmax(0,1fr)] min-h-[520px]">
          <div className="border-r p-4 space-y-3" style={{ borderColor: 'var(--color-border-subtle)' }}>
            <button
              type="button"
              className="w-full btn-primary px-4 py-2 text-small"
              onClick={() => onPick({ kind: 'blank' })}
            >
              Blank canvas
            </button>

            <div className="flex gap-2">
              <input
                className="input-base px-3 py-2 text-small w-full"
                placeholder="Search templates…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
              <select
                className="input-base px-2 py-2 text-small"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Category"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {loading && (
              <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                Loading templates…
              </div>
            )}
            {error && (
              <div className="text-small" style={{ color: 'var(--color-error)' }}>
                {error}
              </div>
            )}

            {!loading && !error && (
              <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                Showing {filtered.length} of {templates.length} templates
              </div>
            )}

            <div className="max-h-[360px] overflow-auto rounded border" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <ul className="divide-y" style={{ borderColor: 'var(--color-border-subtle)' }}>
                {filtered.map((t) => {
                  const isSel = t.id === selectedId
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        className="w-full text-left px-3 py-2 text-small"
                        onClick={() => setSelectedId(t.id)}
                        style={{
                          background: isSel ? 'var(--color-gray-200)' : 'transparent',
                          color: 'var(--color-text)',
                        }}
                      >
                        <div className="font-medium">{t.name}</div>
                        <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                          {t.category}
                          {t.sizes?.length ? ` • ${t.sizes.join(', ')}` : ' • One size'}
                        </div>
                      </button>
                    </li>
                  )
                })}
                {filtered.length === 0 && !loading && (
                  <li className="px-3 py-2 text-small" style={{ color: 'var(--color-text-muted)' }}>
                    No templates match your search.
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="p-4 space-y-3 min-w-0 flex flex-col">
            {!selected ? (
              <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                Select a template to preview.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] items-start gap-3">
                  <div className="min-w-0">
                    <div className="text-panel-title">{selected.name}</div>
                    <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                      {selected.category}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap sm:justify-end min-w-0 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-small font-medium">Size</span>
                      {selected.sizes?.length ? (
                        <select
                          className="input-base px-2 py-1 text-small font-mono"
                          value={selectedSize}
                          onChange={(e) => setSelectedSize(e.target.value)}
                          aria-label="Size"
                        >
                          {selected.sizes.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                          One size
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn-primary px-4 py-2 text-small"
                      onClick={() => onPick({ kind: 'template', template: selected, size: selectedSize })}
                    >
                      Create from template
                    </button>
                  </div>
                </div>

                <div
                  className="rounded border overflow-auto max-h-[420px] min-w-0"
                  style={{ borderColor: 'var(--color-border-subtle)', background: 'var(--color-surface)' }}
                >
                  {previewSvg ? (
                    <div className="p-3 min-w-0 max-w-full overflow-auto" dangerouslySetInnerHTML={{ __html: previewSvg }} />
                  ) : previewLoading ? (
                    <div className="p-4 text-small" style={{ color: 'var(--color-text-muted)' }}>
                      Loading preview…
                    </div>
                  ) : previewError ? (
                    <div className="p-4 text-small" style={{ color: 'var(--color-error)' }}>
                      {previewError}
                    </div>
                  ) : (
                    <div className="p-4 text-small" style={{ color: 'var(--color-text-muted)' }}>
                      Preview unavailable.
                    </div>
                  )}
                </div>

                <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  Tip: after loading, use points/curves tools to refine the block, then hit Save.
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

