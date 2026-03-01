/**
 * Minimal measurement profile for block templates.
 * All values in mm.
 */

export interface MeasurementProfile {
  bustMm: number
  waistMm: number
  hipMm: number
  heightMm: number
  armLengthMm: number
}

/** Default M-like profile for form and tests. */
export const DEFAULT_MEASUREMENT_PROFILE: MeasurementProfile = {
  bustMm: 920,
  waistMm: 760,
  hipMm: 980,
  heightMm: 1680,
  armLengthMm: 580,
}

/** Preset key for "Load preset" dropdown. */
export type MeasurementProfilePresetKey = 'XS' | 'S' | 'M' | 'L' | 'XL'

/**
 * Presets derived from standard body measurements.
 * Bust maps from chest; arm length approximated from height (typical ~34% of height).
 */
export const MEASUREMENT_PROFILE_PRESETS: Record<MeasurementProfilePresetKey, MeasurementProfile> = {
  XS: { bustMm: 840, waistMm: 660, hipMm: 880, heightMm: 1620, armLengthMm: 551 },
  S: { bustMm: 880, waistMm: 700, hipMm: 920, heightMm: 1650, armLengthMm: 561 },
  M: { bustMm: 920, waistMm: 760, hipMm: 980, heightMm: 1680, armLengthMm: 571 },
  L: { bustMm: 1000, waistMm: 820, hipMm: 1040, heightMm: 1700, armLengthMm: 578 },
  XL: { bustMm: 1080, waistMm: 880, hipMm: 1120, heightMm: 1720, armLengthMm: 585 },
}

export const MEASUREMENT_PROFILE_PRESET_OPTIONS: { value: MeasurementProfilePresetKey; label: string }[] = [
  { value: 'XS', label: 'XS' },
  { value: 'S', label: 'S' },
  { value: 'M', label: 'M' },
  { value: 'L', label: 'L' },
  { value: 'XL', label: 'XL' },
]
