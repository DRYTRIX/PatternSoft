import { useEffect, useRef, useState } from 'react'
import { DialogShell } from './DialogShell'
import { Button } from '../ui/Button'
import { t } from '../i18n'

export interface PromptDialogProps {
  open: boolean
  title: string
  message?: string
  defaultValue?: string
  placeholder?: string
  submitLabel?: string
  cancelLabel?: string
  onSubmit: (value: string | null) => void
  onCancel: () => void
  /** If provided, called on submit; return error message or null if valid. */
  validate?: (value: string) => string | null
}

export function PromptDialog({
  open,
  title,
  message,
  defaultValue = '',
  placeholder,
  submitLabel = 'OK',
  cancelLabel = t('Cancel'),
  onSubmit,
  onCancel,
  validate,
}: PromptDialogProps) {
  const [value, setValue] = useState(defaultValue)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setValue(defaultValue)
      setError(null)
      const t = requestAnimationFrame(() => {
        const input = inputRef.current
        // If the user has already started typing (a slow frame, or a fast typist), leave the
        // field alone: selecting now would make the next key replace what they typed.
        if (!input || input.value !== defaultValue) return
        input.focus()
        input.select?.()
      })
      return () => cancelAnimationFrame(t)
    }
  }, [open, defaultValue])

  const handleSubmit = () => {
    if (validate) {
      const err = validate(value)
      if (err != null) {
        setError(err)
        return
      }
    }
    setError(null)
    onSubmit(value.trim() || null)
    onCancel()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <DialogShell
      open={open}
      onClose={onCancel}
      titleId="prompt-dialog-title"
      descriptionId={message ? 'prompt-dialog-desc' : undefined}
      role="dialog"
      maxWidth="max-w-md"
      blurBackdrop={true}
    >
      {!open ? null : (
        <>
          <h3 id="prompt-dialog-title" className="text-panel-title mb-2">
            {title}
          </h3>
          {message != null && (
            <p id="prompt-dialog-desc" className="text-small mb-3" style={{ color: 'var(--color-text-muted)' }}>
              {message}
            </p>
          )}
          <input
            ref={inputRef}
            type="text"
            className={`input-base w-full px-3 py-2 text-small mb-3 ${error ? 'error' : ''}`}
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setError(null)
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-invalid={error != null}
            aria-describedby={error ? 'prompt-dialog-error' : undefined}
          />
          {error != null && (
            <p id="prompt-dialog-error" className="text-small mb-3" style={{ color: 'var(--color-error)' }}>
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={onCancel}>
              {cancelLabel}
            </Button>
            <Button variant="primary" onClick={handleSubmit}>
              {submitLabel}
            </Button>
          </div>
        </>
      )}
    </DialogShell>
  )
}
