/**
 * Standard measurement presets (approximate body measurements in mm).
 * Used for "Load from standard table" in Parametric view.
 */

export interface SizePresetRow {
  name: string
  measurements: Record<string, number>
}

/** Common keys used in presets; values in mm. */
const STANDARD_MEASUREMENTS: Record<string, Record<string, number>> = {
  XS: {
    chest: 840,
    waist: 660,
    hips: 880,
    neck: 360,
    biceps: 280,
    wrist: 160,
    inseam: 760,
    outseam: 1020,
    height: 1620,
    head: 560,
  },
  S: {
    chest: 880,
    waist: 700,
    hips: 920,
    neck: 370,
    biceps: 290,
    wrist: 165,
    inseam: 770,
    outseam: 1040,
    height: 1650,
    head: 560,
  },
  M: {
    chest: 920,
    waist: 760,
    hips: 980,
    neck: 380,
    biceps: 310,
    wrist: 170,
    inseam: 780,
    outseam: 1050,
    height: 1680,
    head: 570,
  },
  L: {
    chest: 1000,
    waist: 820,
    hips: 1040,
    neck: 400,
    biceps: 330,
    wrist: 175,
    inseam: 790,
    outseam: 1060,
    height: 1700,
    head: 580,
  },
  XL: {
    chest: 1080,
    waist: 880,
    hips: 1120,
    neck: 420,
    biceps: 350,
    wrist: 180,
    inseam: 800,
    outseam: 1070,
    height: 1720,
    head: 590,
  },
  '1X': {
    chest: 1160,
    waist: 960,
    hips: 1200,
    neck: 440,
    biceps: 370,
    wrist: 185,
    inseam: 810,
    outseam: 1080,
    height: 1720,
    head: 590,
  },
  '2X': {
    chest: 1240,
    waist: 1040,
    hips: 1280,
    neck: 460,
    biceps: 390,
    wrist: 190,
    inseam: 820,
    outseam: 1090,
    height: 1720,
    head: 600,
  },
  '3X': {
    chest: 1320,
    waist: 1120,
    hips: 1360,
    neck: 480,
    biceps: 410,
    wrist: 195,
    inseam: 830,
    outseam: 1100,
    height: 1720,
    head: 600,
  },
  '4X': {
    chest: 1400,
    waist: 1200,
    hips: 1440,
    neck: 500,
    biceps: 430,
    wrist: 200,
    inseam: 840,
    outseam: 1110,
    height: 1720,
    head: 610,
  },
}

export const STANDARD_PRESET_OPTIONS = [
  { id: 'xs-s-m-l-xl', label: 'Standard (XS–XL)', sizes: ['XS', 'S', 'M', 'L', 'XL'] as const },
  { id: 's-m-l-xl', label: 'Standard (S–XL)', sizes: ['S', 'M', 'L', 'XL'] as const },
  { id: 'plus-1x-4x', label: 'Plus (1X–4X)', sizes: ['1X', '2X', '3X', '4X'] as const },
  { id: 'all', label: 'All (XS–4X)', sizes: ['XS', 'S', 'M', 'L', 'XL', '1X', '2X', '3X', '4X'] as const },
] as const

const defaultMm = (key: string): number => {
  const lower = key.toLowerCase()
  if (lower === 'chest') return 920
  if (lower === 'waist') return 760
  if (lower === 'hips') return 980
  if (lower === 'neck') return 380
  if (lower === 'biceps') return 310
  if (lower === 'wrist') return 170
  if (lower === 'inseam') return 780
  if (lower === 'outseam') return 1050
  if (lower === 'height') return 1720
  if (lower === 'head') return 560
  return 500
}

/**
 * Build size preset rows for the given size names and measurement keys.
 * Fills in missing keys from default values.
 */
export function buildPresetRows(
  sizeNames: readonly string[],
  measurementKeys: string[]
): SizePresetRow[] {
  return sizeNames.map((name) => {
    const base = STANDARD_MEASUREMENTS[name] ?? {}
    const measurements: Record<string, number> = {}
    for (const k of measurementKeys) {
      measurements[k] = Number.isFinite(base[k]) ? (base[k] as number) : defaultMm(k)
    }
    return { name, measurements }
  })
}
