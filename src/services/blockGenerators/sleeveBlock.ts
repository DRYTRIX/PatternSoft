import type { PatternPiece } from '../../types/visual'
import type { MeasurementProfile } from '../../types/measurementProfile'
import { generateSleeve } from '../generators/sleeve'

export interface SleeveBlockOptions {
  seamAllowanceMm?: number
  name?: string
}

/** Armhole ease added to quarter bust to get sleeve cap width (mm). */
const ARMHOLE_EASE_MM = 30

/** Cuff as fraction of armhole (top) width. */
const CUFF_TO_ARMHOLE_RATIO = 0.55

/**
 * Derive sleeve block dimensions from a measurement profile.
 * Arm length → length; bust → armhole (top) width; cuff proportional to armhole.
 */
export function generateSleeveBlock(
  profile: MeasurementProfile,
  options?: SleeveBlockOptions
): PatternPiece {
  const bust = Math.max(100, profile.bustMm)
  const armLength = Math.max(50, profile.armLengthMm)

  const topWidthMm = bust / 4 + ARMHOLE_EASE_MM
  const bottomWidthMm = Math.max(50, topWidthMm * CUFF_TO_ARMHOLE_RATIO)

  return generateSleeve({
    topWidthMm,
    bottomWidthMm,
    lengthMm: armLength,
    seamAllowanceMm: options?.seamAllowanceMm ?? 10,
    name: options?.name ?? 'Sleeve block',
  })
}
