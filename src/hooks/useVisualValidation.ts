import { useMemo } from 'react'
import { useAppLayout } from '../context/AppLayoutContext'
import { useVisualActions } from '../context/VisualActionsContext'
import { validateForProduction, type ValidationResult } from '../services/validation'
import type { GradingTable, PatternPiece } from '../types/visual'

/**
 * Validation for the currently-open visual pattern, preferring VisualView's live
 * editing state (via VisualActionsContext) over the last-saved document record.
 *
 * Both InspectorTabs and PropertiesPanelContent previously computed this from
 * `activeDocument.pattern.visual` directly — the *saved* snapshot — so the
 * Inspector's Properties/Validation tabs could show pre-edit results until the
 * next save, even while everything else on screen reflected live edits. When
 * VisualView is mounted and has published live pieces/grading, use those
 * instead; fall back to the saved record only when it hasn't (e.g. briefly
 * during mount, or for a visual document opened somewhere without VisualView).
 */
export function useVisualValidation(): ValidationResult | null {
  const { activeDocument } = useAppLayout()
  const { actions: visualActions } = useVisualActions()
  const isVisual = activeDocument?.type === 'visual'
  const pattern = activeDocument?.pattern ?? null

  return useMemo(() => {
    if (!isVisual) return null
    if (visualActions) {
      return validateForProduction(visualActions.pieces, visualActions.grading)
    }
    if (!pattern?.visual) return null
    const v = pattern.visual as { pieces?: PatternPiece[]; grading?: GradingTable }
    const pieces = Array.isArray(v.pieces) ? v.pieces : []
    const grading = v.grading ?? { sizes: [], baseSize: '', deltas: {}, rules: [] }
    return validateForProduction(pieces, grading)
  }, [isVisual, visualActions, pattern?.visual])
}
