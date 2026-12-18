/**
 * Fabric substitution, v1: pure heuristic attribute-matching over the fabric
 * schema (weight, stretch, fiber content, cost) — no AI call needed, this ships
 * as soon as the fabric schema has real data (see `fabricLibrary.ts`). An
 * AI-assisted mode (reasoning beyond simple similarity) can be layered on later
 * using the same outbound HTTP path as other AI-integration work, once there's
 * a real provider to call — it is not needed for this to be useful today.
 */
import type { Fabric } from './fabricLibrary'
import { t } from '../i18n'

export interface FabricSubstitutionWeights {
  weight?: number
  stretch?: number
  fiber?: number
  cost?: number
}

const DEFAULT_WEIGHTS: Required<FabricSubstitutionWeights> = { weight: 0.35, stretch: 0.35, fiber: 0.2, cost: 0.1 }

export interface FabricSubstitutionResult {
  fabric: Fabric
  /** 0 (no similarity) to 1 (identical on every factor that both fabrics specify). */
  score: number
  reasons: string[]
}

function closeness(a: number, b: number, scale: number): number {
  if (scale <= 0) return a === b ? 1 : 0
  return Math.max(0, 1 - Math.abs(a - b) / scale)
}

/** Shared words between two fiber-content strings (case-insensitive), ignoring percentages/punctuation. */
function fiberWords(fiber: string): Set<string> {
  return new Set(
    fiber
      .toLowerCase()
      .replace(/[0-9%/.,]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && w !== 'and')
  )
}

function fiberSimilarity(a?: string, b?: string): number | null {
  if (!a || !b) return null
  const wa = fiberWords(a)
  const wb = fiberWords(b)
  if (wa.size === 0 || wb.size === 0) return null
  let shared = 0
  for (const w of wa) if (wb.has(w)) shared++
  return shared / Math.max(wa.size, wb.size)
}

/**
 * Rank candidate fabrics by similarity to `target` on weight/stretch/fiber/cost.
 * Factors either fabric doesn't specify are skipped (not counted as a mismatch)
 * and the remaining weights are renormalized, so a sparse library still ranks
 * sensibly rather than everything scoring near zero.
 */
export function suggestFabricSubstitutes(
  target: Fabric,
  candidates: Fabric[],
  opts?: { maxResults?: number; weights?: FabricSubstitutionWeights }
): FabricSubstitutionResult[] {
  const w = { ...DEFAULT_WEIGHTS, ...opts?.weights }
  const maxResults = opts?.maxResults ?? 5

  const results: FabricSubstitutionResult[] = []
  for (const candidate of candidates) {
    if (candidate.id === target.id) continue

    let weightedScore = 0
    let weightSum = 0
    const reasons: string[] = []

    if (target.weightGsm != null && candidate.weightGsm != null) {
      const s = closeness(target.weightGsm, candidate.weightGsm, 150)
      weightedScore += s * w.weight
      weightSum += w.weight
      if (s > 0.7) reasons.push(t('similar weight ({0} vs {1} gsm)', candidate.weightGsm, target.weightGsm))
    }
    if (target.stretch != null && candidate.stretch != null) {
      const s = closeness(target.stretch, candidate.stretch, 0.5)
      weightedScore += s * w.stretch
      weightSum += w.stretch
      if (s > 0.7) reasons.push('similar stretch')
    }
    const fiberSim = fiberSimilarity(target.fiberContent, candidate.fiberContent)
    if (fiberSim != null) {
      weightedScore += fiberSim * w.fiber
      weightSum += w.fiber
      if (fiberSim >= 0.99) reasons.push('same fiber content')
      else if (fiberSim > 0) reasons.push('shares a fiber')
    }
    if (target.costPerMeter != null && candidate.costPerMeter != null) {
      const s = closeness(target.costPerMeter, candidate.costPerMeter, target.costPerMeter || 10)
      weightedScore += s * w.cost
      weightSum += w.cost
      if (s > 0.7) reasons.push('similar cost')
    }

    const score = weightSum > 0 ? weightedScore / weightSum : 0
    results.push({ fabric: candidate, score, reasons })
  }

  return results.sort((a, b) => b.score - a.score).slice(0, maxResults)
}
