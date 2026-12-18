/**
 * "Validate for Production" checks: open boundaries, duplicate notches, missing grainline,
 * invalid grade rules, self-intersections, duplicate piece names, zero-length segments,
 * seam allowance collapse/invert.
 */
import { seamMatches, sleeveCapFit } from './fit/seamFit'
import type { GradingTable, PatternPiece } from '../types/visual'
import {
  checkBoundarySelfIntersection,
  hasOpenBoundaries,
  applyGradingToPiece,
  getSegmentLengthMm,
  getEffectiveSeamAllowance,
  getSeamAllowanceOffsetPolyline,
  checkPolylineSelfIntersection,
  getPolygonAreaSigned,
} from './visualEngine'
import { getSizeStep, getBoundRuleIds, getRuleById, computeRuleDeltaMm } from './gradingRules'
import { buildFacing } from './facing'
import { t, tName } from '../i18n'

export type ValidationSeverity = 'error' | 'warning'

export interface ValidationIssue {
  code: string
  severity: ValidationSeverity
  message: string
  /** Optional: piece id for jump-to */
  pieceId?: string
  /** Optional: point id or other target */
  targetId?: string
  /** Optional: segment index for jump-to */
  segmentIndex?: number
  /** Optional: one plain-language sentence on how to fix it. */
  hint?: string
}

export interface ValidationResult {
  valid: boolean
  issues: ValidationIssue[]
}

const TOLERANCE_MM = 0.5
const ZERO_LENGTH_EPSILON_MM = 0.01
const SEAM_ALLOWANCE_AREA_EPSILON_MM2 = 0.01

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
        message: t('"{0}" has {1} notches on the same spot', tName(piece.name), ids.length),
        hint: t('Click one of them and delete it — only one is needed.'),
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
            message: t('Missing grade rule "{0}" bound to point', ruleId),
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
              message: t('Grade rule "{0}" yields non-finite value for size {1}', rule.name, sizeName),
              pieceId: piece.id,
              targetId: point.id,
            })
          }
        } catch {
          issues.push({
            code: 'invalid_grade_rule_expr',
            severity: 'error',
            message: t('Grade rule "{0}" has invalid expression for size {1}', rule.name, sizeName),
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
      message: t('This pattern has no pieces yet.'),
      hint: t('Use Rectangle, Line or Add point to draw one, or start from your measurements.'),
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
        message: t('{0} pieces share the same name', ids.length),
        hint: t('Give each piece its own name so you can tell them apart once cut.'),
      })
    }
  }

  if (hasOpenBoundaries(pieces)) {
    for (const p of pieces) {
      if (!p.closed && p.points.length > 0) {
        issues.push({
          code: 'open_boundary',
          severity: 'error',
          message: t('"{0}" isn\'t closed', p.name),
          hint: t('Its outline needs to end where it started. With Line or Add point, click the first point again.'),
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
        message: t('"{0}" crosses over itself', tName(piece.name)),
        hint: t('Two edges of the outline cross. Drag a point back so the outline is a single loop.'),
        pieceId: piece.id,
      })
    }

    const n = piece.points.length
    const segCount = piece.closed ? n : n - 1
    for (let segIdx = 0; segIdx < segCount; segIdx++) {
      const lenMm = getSegmentLengthMm(piece, segIdx)
      if (Number.isFinite(lenMm) && lenMm < ZERO_LENGTH_EPSILON_MM) {
        const startPoint = piece.points[segIdx]
        issues.push({
          code: 'zero_length_segment',
          severity: 'error',
          message: t('"{0}" has two points on top of each other', tName(piece.name)),
          hint: t('Select the point and use "Remove point", or drag it apart.'),
          pieceId: piece.id,
          segmentIndex: segIdx,
          targetId: startPoint?.id,
        })
      }
    }

    const effectiveSa = getEffectiveSeamAllowance(piece)
    const hasSeamAllowance =
      piece.closed &&
      (effectiveSa.defaultMm > 0 || Object.values(effectiveSa.perSegment).some((v) => Number(v) > 0))
    if (hasSeamAllowance) {
      const saPoly = getSeamAllowanceOffsetPolyline(piece)
      if (saPoly) {
        if (saPoly.pts.length < 3) {
          issues.push({
            code: 'seam_allowance_collapse',
            severity: 'error',
            message: t('"{0}": seam allowance can\'t be drawn', tName(piece.name)),
            hint: t('The piece is too small for its seam allowance. Make the allowance smaller.'),
            pieceId: piece.id,
          })
        } else if (checkPolylineSelfIntersection(saPoly.pts, saPoly.closed)) {
          issues.push({
            code: 'seam_allowance_collapse',
            severity: 'error',
            message: t('"{0}": seam allowance folds over itself', tName(piece.name)),
            hint: t('Usually a sharp inward corner or tight curve. Smooth the curve or use a smaller allowance there.'),
            pieceId: piece.id,
          })
        } else if (saPoly.closed && getPolygonAreaSigned(saPoly.pts) <= SEAM_ALLOWANCE_AREA_EPSILON_MM2) {
          issues.push({
            code: 'seam_allowance_collapse',
            severity: 'error',
            message: t('"{0}": seam allowance is inside out', tName(piece.name)),
            hint: t('The piece is too small for its seam allowance. Make the allowance smaller.'),
            pieceId: piece.id,
          })
        }
      }
    }

    if (!piece.grainLine && (piece.points.length ?? 0) > 0) {
      issues.push({
        code: 'missing_grainline',
        severity: 'warning',
        message: t('"{0}" has no grainline', tName(piece.name)),
        hint: t('Add one with the Grainline tool, so you know which way to lay it on the fabric.'),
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
          message: t('"{0}" crosses over itself in size {1}', tName(piece.name), sizeName),
          hint: t('A size step moves points too far. Check the size changes for this piece.'),
          pieceId: piece.id,
        })
      }
    }
  }

  issues.push(...checkSleeveCaps(pieces, grading))
  issues.push(...checkSeamLengths(pieces, grading))
  issues.push(...checkFacings(pieces))

  const hasError = issues.some((i) => i.severity === 'error')
  return { valid: !hasError, issues }
}

/** Sleeve cap vs armhole, in every size: warns when the sleeve can't be set in nicely. */
/** Seams that sew together (side seams, waist seam…) whose two sides differ in length. */
function checkSeamLengths(pieces: PatternPiece[], grading: GradingTable): ValidationIssue[] {
  const sizes = grading.sizes?.length ? grading.sizes : [grading.baseSize]
  const bad = new Map<string, { sizes: string[]; diffMm: number; a: string; b: string }>()
  for (const size of sizes) {
    const sized = size === grading.baseSize ? pieces : pieces.map((p) => applyGradingToPiece(p, grading, size))
    for (const m of seamMatches(sized)) {
      if (m.status !== 'off') continue
      const g = bad.get(m.seam) ?? { sizes: [], diffMm: m.diffMm, a: m.aPieces.map(tName).join(' + '), b: m.bPieces.map(tName).join(' + ') }
      g.sizes.push(size)
      bad.set(m.seam, g)
    }
  }
  const out: ValidationIssue[] = []
  for (const [seam, g] of bad) {
    const longer = g.diffMm > 0 ? g.b : g.a
    const shorter = g.diffMm > 0 ? g.a : g.b
    const which = sizes.length > 1 ? t(' (size {0})', g.sizes.join(', ')) : ''
    out.push({
      code: 'seam_length_mismatch',
      severity: 'warning',
      message: t('{0}: {1} is {2} mm longer than {3}{4}', tName(seam), longer, Math.round(Math.abs(g.diffMm)), shorter, which),
      hint: t('These edges are sewn together. Lengthen or shorten one side so they meet at the ends, darts closed.'),
      pieceId: pieces.find((p) => (p.name?.trim() || 'Piece') === longer.split(' + ')[0])?.id,
    })
  }
  return out
}

function checkSleeveCaps(pieces: PatternPiece[], grading: GradingTable): ValidationIssue[] {
  const out: ValidationIssue[] = []
  const sizes = grading.sizes?.length ? grading.sizes : [grading.baseSize]
  const bad: { size: string; easeMm: number; status: string }[] = []
  let sleeve: PatternPiece | null = null
  for (const size of sizes) {
    const sized = size === grading.baseSize ? pieces : pieces.map((p) => applyGradingToPiece(p, grading, size))
    const fit = sleeveCapFit(sized)
    if (!fit) return out
    sleeve = sleeve ?? pieces.find((p) => p.id === fit.sleeve.id) ?? null
    if (fit.status === 'short' || fit.status === 'too-much') bad.push({ size, easeMm: fit.easeMm, status: fit.status })
  }
  if (!bad.length) return out
  const short = bad.filter((b) => b.status === 'short')
  const which = (list: typeof bad) => (sizes.length > 1 ? t(' (size {0})', list.map((b) => b.size).join(', ')) : '')
  if (short.length) {
    out.push({
      code: 'sleeve_cap_short',
      severity: 'warning',
      message: t('The sleeve cap is {0} mm shorter than the armhole{1}', Math.round(-short[0].easeMm), which(short)),
      hint: t('The sleeve won’t reach around the armhole. Make the cap taller, or raise the underarm on the bodice. 1–4 cm longer than the armhole is usual.'),
      pieceId: sleeve?.id,
    })
  }
  const much = bad.filter((b) => b.status === 'too-much')
  if (much.length) {
    out.push({
      code: 'sleeve_cap_too_full',
      severity: 'warning',
      message: t('The sleeve cap is {0} mm longer than the armhole{1}', Math.round(much[0].easeMm), which(much)),
      hint: t('That is a lot to ease in: it will pucker. Lower the cap a little, or gather it on purpose for a puff sleeve. 1–4 cm is usual.'),
      pieceId: sleeve?.id,
    })
  }
  return out
}

/** Segments of a facing's outer edge: those before the end that leads to the inner edge. */
function facingOuterSegments(f: PatternPiece): number {
  const firstInner = f.points.findIndex((p) => f.edgeLabels?.[p.id] === 'Inner edge')
  return firstInner > 0 ? firstInner - 1 : 0
}

/**
 * A facing must match the edge it faces. When that edge was reshaped after the facing was made
 * (a lowered neckline, a moved shoulder), say so: the facing has to be made again.
 */
function checkFacings(pieces: PatternPiece[]): ValidationIssue[] {
  const out: ValidationIssue[] = []
  for (const f of pieces) {
    const rec = f.facingOf
    if (!rec) continue
    const src = pieces.find((p) => p.id === rec.pieceId)
    const start = src ? src.points.findIndex((p) => p.id === rec.startPointId) : -1
    const name = f.name?.trim() || 'Facing'
    if (!src || start < 0) {
      out.push({
        code: 'facing_source_gone',
        severity: 'warning',
        message: t('{0} was made from a piece (or an edge) that is no longer in the pattern', name),
        hint: t('Check it still fits, or delete it and make a new one with Facing… on the piece.'),
        pieceId: f.id,
      })
      continue
    }
    let fresh: PatternPiece
    try {
      fresh = buildFacing(src, { start, count: rec.count }, rec.widthMm).piece
    } catch {
      continue
    }
    const k = facingOuterSegments(fresh)
    let off = 0
    if (k === 0 || facingOuterSegments(f) !== k) off = Infinity
    else {
      for (let i = 0; i < k; i++) off = Math.max(off, Math.abs(getSegmentLengthMm(f, i) - getSegmentLengthMm(fresh, i)))
    }
    if (off > 2) {
      out.push({
        code: 'facing_mismatch',
        severity: 'warning',
        message: Number.isFinite(off)
          ? t('{0} no longer matches the {1}: its edge is {2} mm off', name, src.name || 'piece', Math.round(off))
          : t('{0} no longer matches the {1}', name, src.name || 'piece'),
        hint: t('The {0} changed after the facing was made. Delete the facing and make it again with Facing…', src.name || 'piece'),
        pieceId: f.id,
      })
    }
  }
  return out
}
