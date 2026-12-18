import { useRef } from 'react'
import { DialogShell } from './DialogShell'
import { t } from '../i18n'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  variant?: 'destructive' | 'primary'
  /** Optional second confirm button (e.g. "Use second" for two-intersection choice). */
  secondaryConfirmLabel?: string
  /** Called when secondary button is clicked. */
  onSecondaryConfirm?: () => void
  onConfirm: () => void
  onCancel: () => void
  /** Optional icon: 'warning' (destructive), 'info' (primary). */
  icon?: 'warning' | 'info'
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  variant = 'destructive',
  secondaryConfirmLabel,
  onSecondaryConfirm,
  onConfirm,
  onCancel,
  icon,
}: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null)

  const handleConfirm = () => {
    onConfirm()
    onCancel()
  }

  const handleSecondary = () => {
    onSecondaryConfirm?.()
    onCancel()
  }

  const iconSvg =
    icon === 'warning' ? (
      <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="var(--color-warning)" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
    ) : icon === 'info' ? (
      <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="var(--color-info)" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ) : null

  return (
    <DialogShell
      open={open}
      onClose={onCancel}
      titleId="confirm-dialog-title"
      descriptionId="confirm-dialog-desc"
      role="alertdialog"
      maxWidth="max-w-md"
      blurBackdrop={true}
    >
      {!open ? null : (
        <>
          <div className="flex" style={{ gap: 'var(--space-3)' }}>
            {iconSvg && <div style={{ marginTop: 2 }}>{iconSvg}</div>}
            <div className="min-w-0 flex-1">
              <h3 id="confirm-dialog-title" className="text-panel-title" style={{ marginBottom: 'var(--space-2)' }}>
                {title}
              </h3>
              <p id="confirm-dialog-desc" className="text-small" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}>
                {message}
              </p>
            </div>
          </div>
          <div className="flex justify-end flex-wrap" style={{ gap: 'var(--space-2)' }}>
            <button
              type="button"
              className={variant === 'destructive' ? 'btn-destructive px-3 py-2 text-small' : 'btn-primary px-3 py-2 text-small'}
              onClick={handleConfirm}
            >
              {confirmLabel}
            </button>
            {secondaryConfirmLabel != null && onSecondaryConfirm != null && (
              <button
                type="button"
                className="btn-secondary px-3 py-2 text-small"
                onClick={handleSecondary}
              >
                {secondaryConfirmLabel}
              </button>
            )}
            <button
              ref={cancelButtonRef}
              type="button"
              className="btn-secondary px-3 py-2 text-small"
              onClick={onCancel}
            >
              {t('Cancel')}
            </button>
          </div>
        </>
      )}
    </DialogShell>
  )
}
