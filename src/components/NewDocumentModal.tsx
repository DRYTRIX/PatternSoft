import { useEffect, useRef } from 'react'

export type NewDocumentType = 'visual' | 'parametric' | 'formula'

export function NewDocumentModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (type: NewDocumentType) => void
}) {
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
      aria-label="New document"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose()
      }}
      style={{ background: 'rgba(0,0,0,0.35)' }}
    >
      <div
        ref={dialogRef}
        className="panel-chrome w-full max-w-md p-5"
        style={{ background: 'var(--color-surface)' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-panel-title">New document</h3>
          <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={handleClose}>
            Close
          </button>
        </div>
        <p className="text-small mb-4" style={{ color: 'var(--color-text-muted)' }}>
          Choose the type of pattern or draft to create.
        </p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="w-full text-left px-4 py-3 rounded border-2 transition-colors focus-outline"
            style={{
              borderColor: 'var(--color-border-subtle)',
              background: 'var(--color-panel)',
              color: 'var(--color-text)',
            }}
            onClick={() => onPick('visual')}
          >
            <span className="font-medium block">Visual pattern</span>
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Draw pieces with points and curves; start blank or from a template.
            </span>
          </button>
          <button
            type="button"
            className="w-full text-left px-4 py-3 rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
            style={{
              borderColor: 'var(--color-border-subtle)',
              background: 'var(--color-panel)',
              color: 'var(--color-text)',
            }}
            onClick={() => onPick('parametric')}
          >
            <span className="font-medium block">Parametric pattern</span>
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Measurement-based drafts; pick a design and set measurements.
            </span>
          </button>
          <button
            type="button"
            className="w-full text-left px-4 py-3 rounded border-2 transition-colors focus-outline hover:border-[var(--color-accent)]"
            style={{
              borderColor: 'var(--color-border-subtle)',
              background: 'var(--color-panel)',
              color: 'var(--color-text)',
            }}
            onClick={() => onPick('formula')}
          >
            <span className="font-medium block">Formula draft (beta)</span>
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Draft from measurement formulas.
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
