/**
 * Projector sewing: the pattern drawn at true size on a projector pointed at the cutting table.
 * A projector's size on the table depends on how far away it is, so the scale is calibrated
 * once: a square of known size is shown, measured on the table with a ruler, and corrected.
 * The calibration is kept on this computer.
 */
const STORAGE_KEY = 'patternsoft-projector:v1'

/** 96 CSS pixels per inch: true size on a monitor with no scaling, before calibration. */
export const DEFAULT_PX_PER_MM = 96 / 25.4

export interface ProjectorSettings {
  /** Screen pixels (CSS px) per millimetre on the table. */
  pxPerMm: number
  calibrated: boolean
  lineWeight: 1 | 2 | 3
  color: 'white' | 'yellow' | 'green'
  showGrid: boolean
  showSeamAllowance: boolean
}

export const DEFAULT_PROJECTOR: ProjectorSettings = {
  pxPerMm: DEFAULT_PX_PER_MM,
  calibrated: false,
  lineWeight: 2,
  color: 'white',
  showGrid: false,
  showSeamAllowance: true,
}

export function loadProjectorSettings(): ProjectorSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<ProjectorSettings> | null
    if (!raw) return { ...DEFAULT_PROJECTOR }
    const px = Number(raw.pxPerMm)
    return {
      ...DEFAULT_PROJECTOR,
      ...raw,
      pxPerMm: Number.isFinite(px) && px > 0.05 && px < 100 ? px : DEFAULT_PX_PER_MM,
    }
  } catch {
    return { ...DEFAULT_PROJECTOR }
  }
}

export function saveProjectorSettings(s: ProjectorSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
  } catch {
    // Storage full or blocked: the projector still works for this session.
  }
}

/**
 * The scale after measuring the calibration square: shown `nominalMm` wide, it measured
 * `measuredMm` on the table. Null when the measurement is not usable.
 */
export function calibratedPxPerMm(current: number, nominalMm: number, measuredMm: number): number | null {
  if (!(measuredMm > 0) || !(nominalMm > 0)) return null
  const ratio = nominalMm / measuredMm
  // A square measuring less than a fifth or more than five times its size is a typo.
  if (ratio < 0.2 || ratio > 5) return null
  return current * ratio
}

/** The calibration square: 10 cm, or 4 in for inch users. */
export function calibrationSquareMm(units: 'mm' | 'cm' | 'in'): number {
  return units === 'in' ? 101.6 : 100
}

/** CSS filter that turns black-on-white pattern lines into bright lines on black. */
export function projectorFilter(color: ProjectorSettings['color']): string {
  if (color === 'yellow') return 'invert(1) sepia(1) saturate(6) hue-rotate(5deg) brightness(1.1)'
  if (color === 'green') return 'invert(1) sepia(1) saturate(6) hue-rotate(70deg) brightness(1.05)'
  return 'invert(1)'
}
