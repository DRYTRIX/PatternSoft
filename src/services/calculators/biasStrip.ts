import { t } from '../../i18n'
/**
 * Bias strip calculator: how many strips and how much fabric when
 * total bias length and strip width are known, with adjustable fabric width.
 *
 * - From rectangle W × L: total bias yield ≈ (W - margin) × (L - margin) / stripWidth.
 * - Number of strips to cut = ceil(totalLengthNeeded / lengthPerStrip).
 *   Length per strip when cutting at 45° from rectangle ≈ min(W, L) × √2 (simplified).
 * - Square method: square of side S yields S² / stripWidth bias length,
 *   so S = √(totalLength × stripWidth) for yardage from scratch.
 */

export interface BiasStripInputs {
  /** Total bias length needed (mm). */
  totalLengthMm: number
  /** Cut width of each strip (mm). */
  stripWidthMm: number
  /** Usable fabric width (mm), e.g. 1100 for full width, 500 for half. */
  fabricWidthMm: number
  /** Usable fabric length (mm). Omit to get recommendation only. */
  fabricLengthMm?: number
}

export interface BiasStripResult {
  /** Number of strips to cut. */
  numStrips: number
  /** Total bias length yielded from the given fabric (mm). */
  lengthYieldedMm: number
  /** Whether the given fabric is enough for totalLengthMm. */
  isEnough: boolean
  /** Recommended square side (mm) to get enough bias from scratch. */
  squareSideMm: number | null
  /** Recommended fabric length (mm) for given fabric width. */
  recommendedFabricLengthMm: number | null
  /** Short human-readable summary. */
  summary: string
}

const MARGIN_MM = 5

/** Total bias length (mm) from rectangle W × L, cutting stripWidth-mm strips. */
function biasYieldRectangle(
  widthMm: number,
  lengthMm: number,
  stripWidthMm: number
): number {
  if (stripWidthMm <= 0 || widthMm <= MARGIN_MM || lengthMm <= MARGIN_MM) return 0
  const w = widthMm - MARGIN_MM
  const l = lengthMm - MARGIN_MM
  return (w * l) / stripWidthMm
}

/** Square side (mm) so that square yields at least totalLengthMm: S²/stripWidth = total => S = √(total × stripWidth). */
function squareSideForBias(totalLengthMm: number, stripWidthMm: number): number {
  if (totalLengthMm <= 0 || stripWidthMm <= 0) return 0
  return Math.sqrt(totalLengthMm * stripWidthMm)
}

/** Approximate length (mm) of one strip when cutting at 45° from fabric of given width (along the strip). */
function lengthPerStripMm(fabricWidthMm: number): number {
  if (fabricWidthMm <= MARGIN_MM) return 0
  return (fabricWidthMm - MARGIN_MM) * Math.SQRT2
}

export function calculateBiasStrips(input: BiasStripInputs): BiasStripResult {
  const total = Math.max(0, input.totalLengthMm)
  const stripW = Math.max(0.1, input.stripWidthMm)
  const fabricW = Math.max(0, input.fabricWidthMm)
  const fabricL = input.fabricLengthMm ?? 0

  const squareSide = squareSideForBias(total, stripW)
  let lengthYieldedMm = 0
  let recommendedFabricLengthMm: number | null = null

  if (fabricW > 0 && fabricL > 0) {
    lengthYieldedMm = biasYieldRectangle(fabricW, fabricL, stripW)
    const lenPerStrip = lengthPerStripMm(fabricW)
    if (total > 0 && lenPerStrip > 0 && lengthYieldedMm < total) {
      const needStrips = Math.ceil(total / lenPerStrip)
      recommendedFabricLengthMm = needStrips * stripW + MARGIN_MM
    }
  } else if (fabricW > 0 && total > 0 && stripW > 0) {
    const lenPerStrip = lengthPerStripMm(fabricW)
    const needStrips = lenPerStrip > 0 ? Math.ceil(total / lenPerStrip) : 0
    recommendedFabricLengthMm = needStrips * stripW + MARGIN_MM
  }

  const lenPerStrip = fabricW > 0 ? lengthPerStripMm(fabricW) : 0
  const numStrips =
    total > 0 && lenPerStrip > 0 ? Math.ceil(total / lenPerStrip) : (total > 0 && squareSide > 0 ? Math.ceil(total / (squareSide * Math.SQRT2)) : 0)

  const isEnough = lengthYieldedMm >= total
  let summary: string
  if (fabricW > 0 && fabricL > 0) {
    summary = isEnough
      ? t('Your fabric ({0}×{1} mm) yields ~{2} mm — enough. Cut {3} strip(s).', fabricW, fabricL, Math.round(lengthYieldedMm), numStrips)
      : t('Your fabric yields ~{0} mm; you need {1} mm. Use length ≥ {2} mm or a {3} mm square.', Math.round(lengthYieldedMm), total, recommendedFabricLengthMm != null ? Math.ceil(recommendedFabricLengthMm) : '?', Math.ceil(squareSide))
  } else if (fabricW > 0) {
    summary = t('Width {0} mm: use length ≥ {1} mm, or a {2} mm square. Cut {3} strip(s).', fabricW, recommendedFabricLengthMm != null ? Math.ceil(recommendedFabricLengthMm) : '?', Math.ceil(squareSide), numStrips)
  } else {
    summary = t('Use a {0} mm square (√(length × width)).', Math.ceil(squareSide))
  }

  return {
    numStrips,
    lengthYieldedMm,
    isEnough,
    squareSideMm: squareSide > 0 ? squareSide : null,
    recommendedFabricLengthMm,
    summary,
  }
}
