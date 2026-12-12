import { useEffect, useRef, useState } from 'react'
import type { Units } from '../context/SettingsContext'
import { formatLengthForInput, parseLengthToMm } from '../utils/lengthInput'

export interface LengthInputProps {
  /** Current value in mm (the internal unit). */
  valueMm: number
  /** Called with the new value in mm on Enter or blur — not on every keystroke. */
  onCommit: (mm: number) => void
  units: Units
  ariaLabel: string
  /** Minimum allowed value in mm (default 0). */
  minMm?: number
  width?: number | string
  id?: string
  disabled?: boolean
  /** Allow negative values (e.g. move offsets). */
  allowNegative?: boolean
}

/**
 * Length field in the user's unit (mm / cm / in). Accepts "1.5", "5/8", "28 1/2", or an explicit
 * unit ("2cm", '1"'); shows the unit as a suffix; Escape reverts.
 */
export function LengthInput({
  valueMm,
  onCommit,
  units,
  ariaLabel,
  minMm = 0,
  width = 96,
  id,
  disabled,
  allowNegative,
}: LengthInputProps) {
  const [text, setText] = useState(() => formatLengthForInput(valueMm, units))
  const [editing, setEditing] = useState(false)
  const cancelledRef = useRef(false)
  useEffect(() => {
    if (!editing) setText(formatLengthForInput(valueMm, units))
  }, [valueMm, units, editing])

  const parse = (t: string): number | null => {
    const neg = allowNegative && t.trim().startsWith('-')
    const mm = parseLengthToMm(neg ? t.trim().slice(1) : t, units)
    if (mm == null) return null
    return neg ? -mm : mm
  }
  const parsed = parse(text)
  const invalid = text.trim() !== '' && parsed == null

  const commit = () => {
    setEditing(false)
    if (cancelledRef.current) {
      cancelledRef.current = false
      setText(formatLengthForInput(valueMm, units))
      return
    }
    if (parsed == null) {
      setText(formatLengthForInput(valueMm, units))
      return
    }
    const v = allowNegative ? parsed : Math.max(minMm, parsed)
    if (Math.abs(v - valueMm) > 1e-6) onCommit(v)
    setText(formatLengthForInput(v, units))
  }

  return (
    <span className="relative inline-flex items-center" style={{ width }}>
      <input
        id={id}
        inputMode="decimal"
        disabled={disabled}
        className="input-base w-full text-small"
        style={{
          padding: '4px 30px 4px 8px',
          fontFamily: "'IBM Plex Mono', monospace",
          borderColor: invalid ? 'var(--color-warning)' : undefined,
        }}
        value={text}
        aria-label={`${ariaLabel} (${units})`}
        aria-invalid={invalid || undefined}
        onFocus={(e) => {
          setEditing(true)
          e.currentTarget.select()
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            // Blur commits (once) via onBlur.
            ;(e.target as HTMLInputElement).blur()
          } else if (e.key === 'Escape') {
            e.stopPropagation()
            cancelledRef.current = true
            ;(e.target as HTMLInputElement).blur()
          }
        }}
      />
      <span
        className="absolute right-2 text-xs pointer-events-none"
        style={{ color: 'var(--color-text-muted)' }}
        aria-hidden
      >
        {units}
      </span>
    </span>
  )
}
