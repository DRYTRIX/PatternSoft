import { useRef, useEffect, useState } from 'react'
import type { Units } from '../context/SettingsContext'
import { t } from '../i18n'

/**
 * Parses input like "50", "50 90", "50, 90", "50 90°" into length (mm) and optional angle (degrees).
 */
export function parseLengthAngle(input: string): { length?: number; angle?: number } {
  const trimmed = input.trim().replace(/°|deg/gi, '')
  if (!trimmed) return {}
  const parts = trimmed.split(/[\s,]+/).filter(Boolean).map((s) => Number.parseFloat(s))
  const length = parts[0] != null && Number.isFinite(parts[0]) ? parts[0] : undefined
  const angle = parts[1] != null && Number.isFinite(parts[1]) ? parts[1] : undefined
  return { length, angle }
}

export interface HeadsUpInputProps {
  /** Screen position (e.g. near cursor). */
  x: number
  y: number
  visible: boolean
  placeholder?: string
  /**
   * Called with the parsed length and optional angle (degrees) when the user presses
   * Enter. The length is in the caller's chosen `units` (mm by default) — the caller
   * is responsible for converting to mm via `unitToMm` if it isn't already mm.
   */
  onSubmit: (value: { length?: number; angle?: number }) => void
  onCancel: () => void
  /** Optional default value to show (e.g. current length). */
  defaultValue?: string
  /** Display unit for the placeholder/aria-label only; the parsed value is unit-less. Default 'mm'. */
  units?: Units
}

export function HeadsUpInput({
  x,
  y,
  visible,
  placeholder,
  onSubmit,
  onCancel,
  defaultValue = '',
  units = 'mm',
}: HeadsUpInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(defaultValue)

  useEffect(() => {
    setValue(defaultValue)
  }, [defaultValue, visible])

  useEffect(() => {
    if (visible && inputRef.current) {
      inputRef.current.focus()
    }
  }, [visible])

  if (!visible) return null

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      const parsed = parseLengthAngle(value)
      if (parsed.length != null || parsed.angle != null) {
        onSubmit(parsed)
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    }
  }

  return (
    <div
      className="fixed z-[100] min-w-[140px]"
      style={{
        left: Math.min(x + 12, window.innerWidth - 160),
        top: Math.min(y + 12, window.innerHeight - 44),
      }}
    >
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => onCancel()}
        placeholder={placeholder ?? `e.g. 50 or 50, 90° (${units})`}
        className="input-base w-full px-2 py-1.5 text-small font-mono shadow-[var(--shadow-lg)]"
        style={{ background: 'var(--color-surface)' }}
        aria-label={t('Enter length ({0}) or length, angle (degrees)', units)}
      />
    </div>
  )
}
