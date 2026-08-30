import { useEffect, type ReactNode } from 'react'

export interface ToastProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  /** Auto-close after ms (0 = no auto-close) */
  durationMs?: number
}

export function Toast({ open, onClose, children, durationMs = 4000 }: ToastProps) {
  useEffect(() => {
    if (!open || durationMs <= 0) return
    const id = setTimeout(onClose, durationMs)
    return () => clearTimeout(id)
  }, [open, onClose, durationMs])

  if (!open) return null

  return (
    <div
      className="fixed bottom-6 right-6 z-[var(--elevation-4)] rounded-[var(--input-radius)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-3 text-[var(--text-sm)] text-[var(--color-text)] shadow-[var(--shadow-lg)]"
      role="status"
      aria-live="polite"
    >
      {children}
    </div>
  )
}
