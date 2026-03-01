/**
 * "Validate for Production" checks: open boundaries, duplicate notches, missing grainline,
 * invalid grade rules, self-intersections, duplicate piece names.
 */
import type { GradingTable, PatternPiece } from '../types/visual'
import { checkBoundarySelfIntersection, hasOpenBoundaries, applyGradingToPiece } from './visualEngine'
import { getSizeStep, getBoundRuleIds, getRuleById, computeRuleDeltaMm } from './gradingRules'

export type ValidationSeverity = 'error' | 'warning'

export interface ValidationIssue {
  code: string
  severity: ValidationSeverity
  message: string
  /** Optional: piece id for jump-to */
  pieceId?: string
  /** Optional: point id or other target */
  targetId?: string
}

export interface ValidationResult {
  valid: boolean
  issues: ValidationIssue[]
}

const TOLERANCE_MM = 0.5

function duplicateNotches(piece: PatternPiece): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const positions = new Map<string, string[]>()
  const { points } = piece
  const n = points.length
  const segCount = piece.closed ? n : n - 1
  for (const notch of piece.notches ?? []) {
    const i = points.findIndex((p) => p.id === notch.pointId)
    if (i < 0 || i >= segCount) continue
    const a = points[i]
    const b = points[(i + 1) % n]
    const x = a.x + (b.x - a.x) * notch.t
    const y = a.y + (b.y - a.y) * notch.t
    const key = `${Math.round(x / TOLERANCE_MM)}_${Math.round(y / TOLERANCE_MM)}`
    const list = positions.get(key) ?? []
    list.push(notch.id)
    positions.set(key, list)
  }
  for (const [, ids] of positions) {
    if (ids.length > 1) {
      issues.push({
        code: 'duplicate_notches',
        severity: 'warning',
        message: `Duplicate notches at same position (${ids.length} notches)`,
        pieceId: piece.id,
      })
    }
  }
  return issues
}

function checkGradeRules(
  grading: GradingTable,
  piece: PatternPiece
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const sizeName of grading.sizes ?? []) {
    if (sizeName === grading.baseSize) continue
    const step = getSizeStep(grading, sizeName)
    for (const point of piece.points) {
      const ruleIds = getBoundRuleIds(grading, point.id)
      for (const ruleId of ruleIds) {
        const rule = getRuleById(grading, ruleId)
        if (!rule) {
          issues.push({
            code: 'invalid_grade_rule_ref',
            severity: 'error',
            message: `Missing grade rule "${ruleId}" bound to point`,
            pieceId: piece.id,
            targetId: point.id,
          })
          continue
        }
        try {
          const d = computeRuleDeltaMm(rule, step)
          if (!Number.isFinite(d.dx) || !Number.isFinite(d.dy)) {
            issues.push({
              code: 'invalid_grade_rule_result',
              severity: 'error',
              message: `Grade rule "${rule.name}" yields non-finite value for size ${sizeName}`,
              pieceId: piece.id,
              targetId: point.id,
            })
          }
        } catch {
          issues.push({
            code: 'invalid_grade_rule_expr',
            severity: 'error',
            message: `Grade rule "${rule.name}" has invalid expression for size ${sizeName}`,
            pieceId: piece.id,
          })
        }
      }
    }
  }
  return issues
}

/**
 * Run all production validation checks on pieces and grading.
 */
export function validateForProduction(
  pieces: PatternPiece[],
  grading: GradingTable
): ValidationResult {
  const issues: ValidationIssue[] = []

  if (pieces.length === 0) {
    issues.push({
      code: 'no_pieces',
      severity: 'error',
      message: 'No pattern pieces.',
    })
    return { valid: issues.every((i) => i.severity !== 'error'), issues }
  }

  const names = new Map<string, string[]>()
  for (const p of pieces) {
    const name = (p.name ?? '').trim() || '(unnamed)'
    const list = names.get(name) ?? []
    list.push(p.id)
    names.set(name, list)
  }
  for (const [, ids] of names) {
    if (ids.length > 1) {
      issues.push({
        code: 'duplicate_piece_names',
        severity: 'warning',
        message: `Duplicate piece name (${ids.length} pieces).`,
      })
    }
  }

  if (hasOpenBoundaries(pieces)) {
    for (const p of pieces) {
      if (!p.closed && p.points.length > 0) {
        issues.push({
          code: 'open_boundary',
          severity: 'error',
          message: `Piece "${p.name}" has an open boundary (must be closed for production).`,
          pieceId: p.id,
        })
      }
    }
  }

  for (const piece of pieces) {
    if (piece.points.length >= 3 && checkBoundarySelfIntersection(piece)) {
      issues.push({
        code: 'self_intersection',
        severity: 'error',
        message: `Piece "${piece.name}" boundary self-intersects.`,
        pieceId: piece.id,
      })
    }

    if (!piece.grainLine && (piece.points.length ?? 0) > 0) {
      issues.push({
        code: 'missing_grainline',
        severity: 'warning',
        message: `Piece "${piece.name}" has no grainline.`,
        pieceId: piece.id,
      })
    }

    issues.push(...duplicateNotches(piece))
    issues.push(...checkGradeRules(grading, piece))
  }

  for (const sizeName of grading.sizes ?? []) {
    if (sizeName === grading.baseSize) continue
    for (const piece of pieces) {
      const graded = applyGradingToPiece(piece, grading, sizeName)
      if (graded.points.length >= 3 && checkBoundarySelfIntersection(graded)) {
        issues.push({
          code: 'self_intersection_after_grading',
          severity: 'error',
          message: `Piece "${piece.name}" self-intersects after grading to size "${sizeName}".`,
          pieceId: piece.id,
        })
      }
    }
  }

  const hasError = issues.some((i) => i.severity === 'error')
  return { valid: !hasError, issues }
}
