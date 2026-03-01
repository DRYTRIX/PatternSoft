import type { GradeRule, GradingTable } from '../types/visual'
import { evaluateExpression } from './expr'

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

export function getRuleById(grading: GradingTable, ruleId: string): GradeRule | null {
  const rules = grading.rules ?? []
  const found = rules.find((r) => r.id === ruleId)
  return found ?? null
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

