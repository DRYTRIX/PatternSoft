/**
 * Spreadsheet-style resolution for Formula view's points: a point's x/y expression
 * can reference base variables (named measurements) AND other points' resolved
 * coordinates via `<pointName>_x` / `<pointName>_y` — e.g. point C's x can be
 * `B_x + 20`. Points resolve in dependency order, not table order, and a point
 * becomes available to later formulas the moment it resolves. This is the
 * "constraint solving across linked geometry" gap: previously every point had to
 * be expressed in absolute terms from measurements only, with no way to say "this
 * point sits relative to that one."
 *
 * No changes to `expr.ts`'s grammar were needed — `B_x` already tokenizes as one
 * bare identifier, so this is purely a resolution-order change on top of it.
 */
import { evaluateExpression, ExprError } from './expr'
import { t } from '../i18n'

export interface FormulaPointInput {
  id: string
  name: string
  xExpr: string
  yExpr: string
}

export interface FormulaPointResult {
  id: string
  x: number
  y: number
}

export interface FormulaEvalResult {
  /** In the same order as the input rows, containing only points that resolved. */
  points: FormulaPointResult[]
  /** One message per point that never resolved (missing/invalid expression, or a cycle). */
  errors: string[]
}

export function evaluatePointGraph(rows: FormulaPointInput[], baseVars: Record<string, number>): FormulaEvalResult {
  const vars: Record<string, number> = { ...baseVars }
  const byId = new Map(rows.map((r) => [r.id, r]))
  const pendingIds = new Set(rows.map((r) => r.id))
  const resultById = new Map<string, FormulaPointResult>()
  const lastError = new Map<string, string>()

  // Fixed-point iteration: each full pass resolves whatever it can given what's
  // known so far. Stops as soon as a pass makes no progress — bounded by
  // pendingIds shrinking, so a cycle (or a genuinely missing reference) can never
  // loop forever, it just ends up reported as unresolved.
  let progressed = true
  while (progressed && pendingIds.size > 0) {
    progressed = false
    for (const id of Array.from(pendingIds)) {
      const row = byId.get(id)!
      const xExpr = (row.xExpr ?? '').trim()
      const yExpr = (row.yExpr ?? '').trim()
      if (!xExpr || !yExpr) {
        lastError.set(id, 'missing x/y')
        continue
      }
      try {
        const x = evaluateExpression(xExpr, vars)
        const y = evaluateExpression(yExpr, vars)
        resultById.set(id, { id, x, y })
        const key = (row.name ?? '').trim()
        if (key) {
          vars[`${key}_x`] = x
          vars[`${key}_y`] = y
        }
        pendingIds.delete(id)
        progressed = true
      } catch (e) {
        lastError.set(id, e instanceof ExprError ? e.message : e instanceof Error ? e.message : 'Invalid expression')
      }
    }
  }

  const errors: string[] = []
  for (const id of pendingIds) {
    const row = byId.get(id)!
    const reason = lastError.get(id) ?? 'unresolved (missing or circular dependency)'
    errors.push(t('Point "{0}": {1}', row.name || id.slice(0, 6), reason))
  }

  const points: FormulaPointResult[] = []
  for (const row of rows) {
    const r = resultById.get(row.id)
    if (r) points.push(r)
  }
  return { points, errors }
}

export interface PointDependencyLinks {
  /** Ids of points this point's x/y expressions directly reference (its drivers). */
  dependsOn: string[]
  /** Ids of points whose x/y expressions directly reference this point (what it drives). */
  dependents: string[]
}

const IDENTIFIER_RE = /[A-Za-z_][A-Za-z0-9_]*/g

/**
 * Direct (one-hop) point-to-point reference links, for canvas highlighting —
 * "what drives this point" / "what this point drives" — a companion to
 * evaluatePointGraph's dependency-order resolution, not a replacement for it.
 */
export function computeDependencyLinks(rows: FormulaPointInput[]): Map<string, PointDependencyLinks> {
  const idByName = new Map<string, string>()
  for (const row of rows) {
    const key = (row.name ?? '').trim()
    if (key) idByName.set(key, row.id)
  }

  const links = new Map<string, PointDependencyLinks>()
  for (const row of rows) links.set(row.id, { dependsOn: [], dependents: [] })

  for (const row of rows) {
    const text = `${row.xExpr ?? ''} ${row.yExpr ?? ''}`
    const seen = new Set<string>()
    for (const match of text.matchAll(IDENTIFIER_RE)) {
      const token = match[0]
      const suffixMatch = /^(.+)_(?:x|y)$/.exec(token)
      if (!suffixMatch) continue
      const refId = idByName.get(suffixMatch[1])
      if (!refId || refId === row.id || seen.has(refId)) continue
      seen.add(refId)
      links.get(row.id)!.dependsOn.push(refId)
      links.get(refId)!.dependents.push(row.id)
    }
  }
  return links
}
