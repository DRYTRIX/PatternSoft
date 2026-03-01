/**
 * Measurement table: named measurements and derived formulas.
 * Unit-safe expressions (e.g. bustEase = bust / 10).
 */

import type { MeasurementTable } from '../types/parametric'

const SAFE_VARS = new Set(['bust', 'waist', 'hip', 'length', 'ease', 'bustEase', 'armholeDepth'])

function evaluateSimpleFormula(formula: string, vars: Record<string, number>): number {
  let expr = formula.trim().replace(/\s+/g, ' ')
  for (const [name, value] of Object.entries(vars)) {
    const re = new RegExp(`\\b${name}\\b`, 'g')
    expr = expr.replace(re, String(value))
  }
  try {
    const fn = new Function(`return (${expr})`)
    const result = fn()
    return Number.isFinite(result) ? result : NaN
  } catch {
    return NaN
  }
}

export function evaluateMeasurementTable(table: MeasurementTable): Record<string, number> {
  const out: Record<string, number> = { ...table.named }
  const derived = table.derived ?? {}
  let changed = true
  while (changed) {
    changed = false
    for (const [name, formula] of Object.entries(derived)) {
      if (out[name] != null) continue
      const value = evaluateSimpleFormula(formula, out)
      if (Number.isFinite(value)) {
        out[name] = value
        changed = true
      }
    }
  }
  return out
}

export function getDependencies(formula: string): string[] {
  const names: string[] = []
  for (const v of SAFE_VARS) {
    if (new RegExp(`\\b${v}\\b`).test(formula)) names.push(v)
  }
  const match = formula.match(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g)
  if (match) {
    for (const m of match) {
      if (!names.includes(m) && SAFE_VARS.has(m)) names.push(m)
    }
  }
  return names
}
