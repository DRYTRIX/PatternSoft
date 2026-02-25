import type { Units } from '../context/SettingsContext'

const MM_PER_IN = 25.4

/**
 * Convert a length in mm to the display value in the given unit.
 * Internal pattern coordinates are always in mm (FreeSewing convention).
 */
export function mmToUnit(valueMm: number, units: Units): number {
  switch (units) {
    case 'mm':
      return valueMm
    case 'cm':
      return valueMm / 10
    case 'in':
      return valueMm / MM_PER_IN
    default:
      return valueMm
  }
}

/**
 * Convert a length from the user's display unit to mm.
 * Use when the user enters a value in their preferred unit (e.g. calibration).
 */
export function unitToMm(value: number, units: Units): number {
  switch (units) {
    case 'mm':
      return value
    case 'cm':
      return value * 10
    case 'in':
      return value * MM_PER_IN
    default:
      return value
  }
}

/**
 * Format a length (in mm) for display in the user's preferred unit.
 * Returns a string like "12.5 mm", "1.2 cm", or "0.5 in".
 */
export function formatLengthMm(valueMm: number, units: Units, decimals: number = 2): string {
  const value = mmToUnit(valueMm, units)
  const suffix = units === 'mm' ? ' mm' : units === 'cm' ? ' cm' : ' in'
  return value.toFixed(decimals) + suffix
}

/**
 * Format a numeric value (in mm) for ruler tick labels in the given unit.
 * Returns just the number string (no suffix), with appropriate decimals.
 */
export function formatRulerTickMm(valueMm: number, units: Units): string {
  const value = mmToUnit(valueMm, units)
  if (units === 'mm') return `${Math.round(value)}`
  if (units === 'cm') return value % 1 === 0 ? `${value}` : value.toFixed(1)
  return value.toFixed(2)
}
