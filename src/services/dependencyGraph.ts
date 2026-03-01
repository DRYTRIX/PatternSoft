/**
 * Dependency graph: which points/segments depend on which measurements.
 * Used for "impacted objects" view when a measurement changes.
 */

import type { PatternPiece } from '../types/visual'
import type { GradingTable } from '../types/visual'
import { getBoundRuleIds } from './gradingRules'

export interface DependencyNode {
  id: string
  type: 'point' | 'segment' | 'piece'
  pieceId?: string
  pointId?: string
  segmentIndex?: number
  /** Measurement or rule names that affect this node */
  dependsOn: string[]
}

/**
 * Returns list of point ids that are affected by the given grade rule or measurement name.
 */
export function getImpactedPointIds(
  pieces: PatternPiece[],
  grading: GradingTable,
  measurementOrRuleName: string
): string[] {
  const impacted: string[] = []
  const rules = grading.rules ?? []
  const rule = rules.find((r) => r.id === measurementOrRuleName || r.name === measurementOrRuleName)
  if (!rule) return impacted
  for (const piece of pieces) {
    for (const pt of piece.points) {
      const boundRules = getBoundRuleIds(grading, pt.id)
      if (boundRules.includes(rule.id)) impacted.push(pt.id)
    }
  }
  return impacted
}

/**
 * Build dependency nodes for the current project (points that have grade rules bound).
 */
export function buildDependencyGraph(
  pieces: PatternPiece[],
  grading: GradingTable
): DependencyNode[] {
  const nodes: DependencyNode[] = []
  const bindings = grading.bindings ?? {}
  const rules = grading.rules ?? []
  for (const piece of pieces) {
    for (let i = 0; i < piece.points.length; i++) {
      const pt = piece.points[i]
      const ruleIds = bindings[pt.id] ?? []
      if (ruleIds.length === 0) continue
      const dependsOn = ruleIds.map((rid) => rules.find((r) => r.id === rid)?.name ?? rid)
      nodes.push({
        id: `point-${piece.id}-${pt.id}`,
        type: 'point',
        pieceId: piece.id,
        pointId: pt.id,
        dependsOn,
      })
    }
  }
  return nodes
}
