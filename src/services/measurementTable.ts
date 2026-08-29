/**
 * Measurement table: named measurements and derived formulas.
 * Formulas are evaluated with `expr.ts`'s hand-rolled, `eval`-free evaluator — the
 * same one `gradingRules.ts` and `FormulaView.tsx` use — not `new Function`/`eval`,
 * since these formula strings can come from an imported file (see
 * `measurementSetRepository.ts`), not just values the user typed into this session.
 */

import type { MeasurementTable } from '../types/parametric'
import { evaluateExpression, ExprError } from './expr'

export function evaluateMeasurementTable(table: MeasurementTable): Record<string, number> {
  const out: Record<string, number> = { ...table.named }
  const derived = table.derived ?? {}
  let changed = true
  while (changed) {
    changed = false
    for (const [name, formula] of Object.entries(derived)) {
      if (out[name] != null) continue
      try {
        const value = evaluateExpression(formula, out)
        out[name] = value
        changed = true
      } catch (e) {
        if (!(e instanceof ExprError)) throw e
        // Not resolvable yet (depends on another not-yet-resolved derived measurement,
        // or references an unknown name) — try again next pass, or leave unresolved.
      }
    }
  }
  return out
}

/** Identifier names referenced by a formula (for dependency/impact display). */
export function getDependencies(formula: string): string[] {
  const match = (formula ?? '').match(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g)
  if (!match) return []
  return Array.from(new Set(match))
}
