import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import type { CommandItem } from '../../context/CommandPaletteContext'
import { t as tr } from '../../i18n'

export interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  commands: CommandItem[]
}

/**
 * How well a command matches what was typed: the name starting with it, a word starting with
 * it, then containing it (name before keywords). Letters-in-order matching only counts when
 * nothing matches properly — otherwise "dart" would find "Show / hide properties panel".
 */
export function commandScore(query: string, cmd: Pick<CommandItem, 'label' | 'keywords' | 'shortcut'>): number {
  const q = query.toLowerCase().trim()
  if (!q) return 1
  const label = cmd.label.toLowerCase()
  const words = (cmd.keywords ?? []).map((k) => k.toLowerCase())
  const wordStart = (t: string) => t.startsWith(q) || t.includes(' ' + q) || t.includes('(' + q)
  if (label.startsWith(q) || label.replace(/^[a-z]+: /, '').startsWith(q)) return 100
  if (wordStart(label)) return 80
  if (words.some((k) => k === q)) return 70
  if (words.some(wordStart)) return 60
  if (label.includes(q)) return 50
  if (words.some((k) => k.includes(q))) return 40
  if (cmd.shortcut && cmd.shortcut.toLowerCase().includes(q)) return 30
  return 0
}

function fuzzyMatch(query: string, text: string): boolean {
  const q = query.toLowerCase().replace(/\s+/g, '')
  const t = text.toLowerCase()
  let i = 0
  for (const c of q) {
    i = t.indexOf(c, i)
    if (i === -1) return false
    i += 1
  }
  return true
}

export function CommandPalette({ open, onClose, commands }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    const scored = commands.map((c, order) => ({ c, order, score: commandScore(query, c) })).filter((x) => x.score > 0)
    if (!scored.length) return commands.filter((c) => fuzzyMatch(query, c.label))
    return scored.sort((a, b) => b.score - a.score || a.order - b.order).map((x) => x.c)
  }, [commands, query])

  const select = useCallback(
    (cmd: CommandItem) => {
      cmd.run()
      onClose()
      setQuery('')
      setSelectedIndex(0)
    },
    [onClose]
  )

  useEffect(() => {
    if (!open) return
    setQuery('')
    setSelectedIndex(0)
    const t = setTimeout(() => inputRef.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    setSelectedIndex((i) => Math.min(Math.max(0, i), Math.max(0, filtered.length - 1)))
  }, [filtered.length])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((i) => Math.max(i - 1, 0))
        return
      }
      if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault()
        select(filtered[selectedIndex])
        return
      }
      if (e.key === 'Tab' && dialogRef.current) {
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
        } else if (document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, filtered, selectedIndex, select, onClose])

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${selectedIndex}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[var(--elevation-4)] flex items-start justify-center pt-[15vh] px-4"
      style={{ background: 'rgba(0,0,0,0.4)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={tr('Command palette')}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg rounded-[var(--panel-radius)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] shadow-[var(--shadow-lg)] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center border-b border-[var(--color-border-subtle)] px-3">
          <span className="text-[var(--color-text-muted)] mr-2" aria-hidden>
            ⌘K
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Search commands…')}
            className="flex-1 h-12 bg-transparent border-none outline-none text-[var(--text-base)] placeholder:text-[var(--color-text-muted)]"
            aria-label={tr('Search commands')}
            autoComplete="off"
          />
        </div>
        <div
          ref={listRef}
          className="max-h-[60vh] overflow-y-auto py-2"
          role="listbox"
          aria-label={tr('Commands')}
        >
          {filtered.length === 0 ? (
            <div className="px-4 py-3 text-[var(--text-sm)] text-[var(--color-text-muted)]">
              {tr('No matching commands')}
            </div>
          ) : (
            filtered.map((cmd, i) => (
              <button
                key={cmd.id}
                type="button"
                data-index={i}
                role="option"
                aria-selected={i === selectedIndex}
                className="w-full flex items-center justify-between px-4 py-2.5 text-left text-[var(--text-sm)] transition-colors focus:outline-none focus-visible:bg-[var(--color-accent-subtle)]"
                style={{
                  background: i === selectedIndex ? 'var(--color-accent-subtle)' : 'transparent',
                  color: i === selectedIndex ? 'var(--color-accent)' : 'var(--color-text)',
                }}
                onMouseEnter={() => setSelectedIndex(i)}
                onClick={() => select(cmd)}
              >
                <span className="min-w-0">
                  <span className="block">{cmd.label}</span>
                  {cmd.hint && (
                    <span className="block text-[var(--text-xs)] text-[var(--color-text-muted)] truncate">{cmd.hint}</span>
                  )}
                </span>
                {cmd.shortcut && (
                  <span className="text-[var(--text-xs)] text-[var(--color-text-muted)] font-mono">
                    {cmd.shortcut}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
