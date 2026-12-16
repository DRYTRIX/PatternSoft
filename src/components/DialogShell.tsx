import { useEffect, useRef, useState, type ReactNode } from 'react'
import { t } from '../i18n'

export interface DialogShellProps {
  open: boolean
  onClose: () => void
  /** Optional title; if provided, used for aria-labelledby. */
  titleId?: string
  /** Optional description id for aria-describedby. */
  descriptionId?: string
  /** Accessibility role: dialog (default) or alertdialog. */
  role?: 'dialog' | 'alertdialog'
  /** aria-label when title is not a heading inside the shell. */
  ariaLabel?: string
  /** Max width class for content (e.g. max-w-md, max-w-2xl). */
  maxWidth?: string
  /** Content to render inside the panel. */
  children: ReactNode
  /** Show header with title and close button. If string, used as title text. */
  header?: ReactNode
  /** When true, backdrop has subtle blur. */
  blurBackdrop?: boolean
}

export function DialogShell({
  open,
  onClose,
  titleId,
  descriptionId,
  role = 'dialog',
  ariaLabel,
  maxWidth = 'max-w-md',
  children,
  header,
  blurBackdrop = true,
}: DialogShellProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const previousActiveRef = useRef<HTMLElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!open) return
    previousActiveRef.current = document.activeElement as HTMLElement | null
    const raf = requestAnimationFrame(() => setVisible(true))
    return () => {
      cancelAnimationFrame(raf)
      setVisible(false)
    }
  }, [open])

  // Callers pass inline arrows; keep the latest in a ref so the key listener below is
  // registered once per open. Re-registering on every render dropped Escape presses: another
  // window listener could re-render us mid-dispatch, removing our listener before it ran.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseRef.current()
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
  }, [open])

  if (!open) return null

  const backdropClass = blurBackdrop
    ? `fixed inset-0 z-[100] flex items-center justify-center dialog-backdrop backdrop-blur-sm ${visible ? 'dialog-visible' : ''}`
    : `fixed inset-0 z-[100] flex items-center justify-center dialog-backdrop ${visible ? 'dialog-visible' : ''}`

  return (
    <div
      className={backdropClass}
      style={{
        background: 'rgba(0,0,0,0.35)',
        padding: 'var(--space-4)',
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      role={role}
      aria-modal="true"
      aria-labelledby={titleId ?? undefined}
      aria-describedby={descriptionId ?? undefined}
      aria-label={ariaLabel ?? undefined}
    >
      <div
        ref={dialogRef}
        className={`dialog-panel panel-chrome w-full ${maxWidth}`}
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--dialog-padding)',
          borderRadius: 'var(--panel-radius)',
          boxShadow: 'var(--shadow-md)',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {header !== undefined && (
          <div
            className="flex items-center justify-between shrink-0"
            style={{ gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}
          >
            {typeof header === 'string' ? (
              <h3 className="text-panel-title">{header}</h3>
            ) : (
              header
            )}
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-small rounded focus-outline"
              onClick={onClose}
              aria-label={t('Close')}
            >
              {t('Close')}
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
