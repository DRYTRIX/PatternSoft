import type { GradeRule, GradingTable } from '../types/visual'
import { evaluateExpression } from './expr'
import { t } from '../i18n'

const GRADE_RULE_LIBRARY_VERSION = 1

export interface GradeRuleLibraryFile {
  version: 1
  /** Optional label for the whole set, e.g. "Women's misses grading, sizes 0-20". */
  name?: string
  rules: GradeRule[]
}

/** Serialize a set of grade rules to a standalone, shareable JSON file — independent of any one pattern's GradingTable. */
export function serializeGradeRules(rules: GradeRule[], name?: string): string {
  const file: GradeRuleLibraryFile = { version: GRADE_RULE_LIBRARY_VERSION, name, rules }
  return JSON.stringify(file, null, 2)
}

export class GradeRuleLibraryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GradeRuleLibraryError'
  }
}

function isFiniteOrUndefined(v: unknown): v is number | undefined {
  return v === undefined || (typeof v === 'number' && Number.isFinite(v))
}

function isValidGradeRule(v: unknown): v is GradeRule {
  if (!v || typeof v !== 'object') return false
  const r = v as Record<string, unknown>
  return (
    typeof r.id === 'string' &&
    r.id.trim().length > 0 &&
    typeof r.name === 'string' &&
    typeof r.dxExpr === 'string' &&
    typeof r.dyExpr === 'string' &&
    (r.dxExprAbove === undefined || typeof r.dxExprAbove === 'string') &&
    (r.dyExprAbove === undefined || typeof r.dyExprAbove === 'string') &&
    isFiniteOrUndefined(r.stepThreshold)
  )
}

/**
 * Parse a grade-rule library file, rejecting anything malformed rather than
 * silently importing partial/corrupt rules. Ids are NOT remapped here — the
 * caller decides whether to keep them (replace) or regenerate them (merge into
 * an existing set without id collisions), since that's a UI-level choice.
 */
export function parseGradeRuleLibrary(json: string): GradeRuleLibraryFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new GradeRuleLibraryError('Not valid JSON.')
  }
  if (!parsed || typeof parsed !== 'object') throw new GradeRuleLibraryError('Expected a JSON object.')
  const obj = parsed as Record<string, unknown>
  if (!Array.isArray(obj.rules)) throw new GradeRuleLibraryError('Missing "rules" array.')
  const rules = obj.rules.filter(isValidGradeRule)
  if (rules.length === 0) throw new GradeRuleLibraryError(t('No valid rules found in file.'))
  return {
    version: 1,
    name: typeof obj.name === 'string' ? obj.name : undefined,
    rules,
  }
}

export function createGradeRuleId(): string {
  return `gr-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function getSizeStep(grading: GradingTable, sizeName: string): number {
  const sizes = grading.sizes ?? []
  const baseIdx = sizes.findIndex((s) => s === grading.baseSize)
  const idx = sizes.findIndex((s) => s === sizeName)
  if (baseIdx < 0 || idx < 0) return 0
  return idx - baseIdx
}

export function computeRuleDeltaMm(rule: GradeRule, step: number): { dx: number; dy: number } {
  const vars = {
    step,
    absStep: Math.abs(step),
    sign: step === 0 ? 0 : step > 0 ? 1 : -1,
  }
  const useAbove =
    rule.stepThreshold != null &&
    step > rule.stepThreshold &&
    ((rule.dxExprAbove ?? '').trim() !== '' || (rule.dyExprAbove ?? '').trim() !== '')
  const dxExpr = useAbove ? (rule.dxExprAbove ?? '').trim() : (rule.dxExpr ?? '').trim()
  const dyExpr = useAbove ? (rule.dyExprAbove ?? '').trim() : (rule.dyExpr ?? '').trim()
  const dx = dxExpr ? evaluateExpression(dxExpr, vars) : 0
  const dy = dyExpr ? evaluateExpression(dyExpr, vars) : 0
  return {
    dx: Number.isFinite(dx) ? dx : 0,
    dy: Number.isFinite(dy) ? dy : 0,
  }
}

export function getBoundRuleIds(grading: GradingTable, pointId: string): string[] {
  const b = grading.bindings?.[pointId]
  if (!Array.isArray(b)) return []
  return b.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
}

export function getBoundSeamAllowanceRuleIds(grading: GradingTable, pieceId: string): string[] {
  const b = grading.seamAllowanceBindings?.[pieceId]
  if (!Array.isArray(b)) return []
  return b.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
}

export function getRuleById(grading: GradingTable, ruleId: string): GradeRule | null {
  const rules = grading.rules ?? []
  const found = rules.find((r) => r.id === ruleId)
  return found ?? null
}

/**
 * Ids of the other points bound to at least one of the same grade rules as `pointId` — they move
 * together under that rule at graded sizes. Grade rules don't chain point-to-point the way Formula
 * view's references do, so this is the grading analog of "what this drives": siblings, not a
 * directed dependency.
 */
export function getPointsSharingRules(grading: GradingTable, pointId: string): string[] {
  const myRules = new Set(getBoundRuleIds(grading, pointId))
  if (myRules.size === 0) return []
  const bindings = grading.bindings ?? {}
  const out: string[] = []
  for (const [otherId, ruleIds] of Object.entries(bindings)) {
    if (otherId === pointId || !Array.isArray(ruleIds)) continue
    if (ruleIds.some((id) => myRules.has(id))) out.push(otherId)
  }
  return out
}

/**
 * Sum of bound seam-allowance rules' `dxExpr` output for one piece at one size —
 * the mm delta to add to that piece's base seam allowance. Uses the same rule
 * evaluation as point grading (`computeRuleDeltaMm`), just reading `dx` as a
 * scalar mm delta rather than an x offset.
 */
export function computeSeamAllowanceDeltaMm(grading: GradingTable, pieceId: string, sizeName: string): number {
  if (sizeName === grading.baseSize) return 0
  const step = getSizeStep(grading, sizeName)
  if (step === 0) return 0
  let dx = 0
  for (const id of getBoundSeamAllowanceRuleIds(grading, pieceId)) {
    const rule = getRuleById(grading, id)
    if (!rule) continue
    dx += computeRuleDeltaMm(rule, step).dx
  }
  return dx
}

export function computeBoundRulesDeltaMm(grading: GradingTable, pointId: string, sizeName: string): { dx: number; dy: number } {
  if (sizeName === grading.baseSize) return { dx: 0, dy: 0 }
  const step = getSizeStep(grading, sizeName)
  if (step === 0) return { dx: 0, dy: 0 }

  let dx = 0
  let dy = 0
  const ruleIds = getBoundRuleIds(grading, pointId)
  for (const id of ruleIds) {
    const rule = getRuleById(grading, id)
    if (!rule) continue
    const d = computeRuleDeltaMm(rule, step)
    dx += d.dx
    dy += d.dy
  }
  return { dx, dy }
}

export interface RuleContribution {
  ruleId: string
  ruleName: string
  dx: number
  dy: number
}

export interface PointGradingBreakdown {
  sizeName: string
  step: number
  /** One entry per rule bound to this point, in binding order — this is the "which rule fired" view. */
  ruleContributions: RuleContribution[]
  ruleDx: number
  ruleDy: number
  manualDx: number
  manualDy: number
  totalDx: number
  totalDy: number
}

/**
 * Full per-rule breakdown of a point's grading for one size: manual override,
 * every bound rule's individual contribution (not just their sum), and the
 * combined total — the "which rule fired vs. manual override" view a grading
 * debugger needs. Pulled out of VisualView's inline point-grading panel so it
 * has one implementation instead of being re-derived at each call site.
 */
export function computePointGradingBreakdown(
  grading: GradingTable,
  pointId: string,
  sizeName: string
): PointGradingBreakdown {
  const manual = grading.deltas[sizeName]?.[pointId] ?? { dx: 0, dy: 0 }
  const step = getSizeStep(grading, sizeName)
  const ruleContributions: RuleContribution[] = []
  let ruleDx = 0
  let ruleDy = 0

  if (sizeName !== grading.baseSize && step !== 0) {
    for (const ruleId of getBoundRuleIds(grading, pointId)) {
      const rule = getRuleById(grading, ruleId)
      if (!rule) continue
      const d = computeRuleDeltaMm(rule, step)
      ruleContributions.push({ ruleId: rule.id, ruleName: rule.name, dx: d.dx, dy: d.dy })
      ruleDx += d.dx
      ruleDy += d.dy
    }
  }

  return {
    sizeName,
    step,
    ruleContributions,
    ruleDx,
    ruleDy,
    manualDx: manual.dx,
    manualDy: manual.dy,
    totalDx: ruleDx + manual.dx,
    totalDy: ruleDy + manual.dy,
  }
}

