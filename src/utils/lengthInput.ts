import type { Units } from '../context/SettingsContext'
import { mmToUnit, unitToMm } from './units'
import { decimal } from '../i18n'

/**
 * Parses a length typed by a sewist: "72", "72.5", "72,5", "28 1/2", "5/8", "1-1/4",
 * optionally with a unit suffix ("72cm", "28in", '28"', "720 mm") that overrides `units`.
 * Returns mm, or null when the text isn't a length.
 */
export function parseLengthToMm(text: string, units: Units): number | null {
  let s = text.trim().toLowerCase().replace(/,/g, '.')
  if (!s) return null
  let unit: Units = units
  const suffix = s.match(/(mm|cm|in|inch|inches|")\s*$/)
  if (suffix) {
    const u = suffix[1]
    unit = u === 'mm' ? 'mm' : u === 'cm' ? 'cm' : 'in'
    s = s.slice(0, suffix.index).trim()
  }
  // whole + fraction: "28 1/2" or "1-1/4"
  const mixed = s.match(/^(\d+(?:\.\d+)?)[\s-]+(\d+)\s*\/\s*(\d+)$/)
  let value: number | null = null
  if (mixed) {
    const den = Number(mixed[3])
    if (den === 0) return null
    value = Number(mixed[1]) + Number(mixed[2]) / den
  } else {
    const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/)
    if (frac) {
      const den = Number(frac[2])
      if (den === 0) return null
      value = Number(frac[1]) / den
    } else if (/^-?\d*\.?\d+$/.test(s)) {
      value = Number(s)
    }
  }
  if (value == null || !Number.isFinite(value)) return null
  return unitToMm(value, unit)
}

const FRACTIONS: [number, string][] = [
  [1 / 8, '1/8'],
  [1 / 4, '1/4'],
  [3 / 8, '3/8'],
  [1 / 2, '1/2'],
  [5 / 8, '5/8'],
  [3 / 4, '3/4'],
  [7 / 8, '7/8'],
]

/**
 * Formats mm for an editable field in the user's unit: cm with one decimal, mm whole,
 * inches as a sewist writes them ("28 1/2") when within 1/16" of an eighth, else decimal.
 */
export function formatLengthForInput(mm: number, units: Units): string {
  if (!Number.isFinite(mm)) return ''
  const v = mmToUnit(mm, units)
  // Half up, with a nudge for float error (20.45 cm is 204.49999… tenths), like formatLengthMm.
  const nudge = v >= 0 ? 1e-9 : -1e-9
  if (units === 'mm') return String(Math.round(v + nudge))
  if (units === 'cm') return decimal(Math.round(v * 10 + nudge) / 10)
  const whole = Math.floor(v)
  const rest = v - whole
  if (rest < 1 / 16) return String(whole)
  if (rest > 15 / 16) return String(whole + 1)
  for (const [f, label] of FRACTIONS) {
    if (Math.abs(rest - f) < 1 / 16) return whole ? `${whole} ${label}` : label
  }
  return decimal(Math.round(v * 100) / 100)
}

export function unitShort(units: Units): string {
  return units === 'in' ? 'in' : units
}
