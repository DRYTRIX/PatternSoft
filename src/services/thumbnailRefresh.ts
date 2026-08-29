import type { PatternRecord } from './repository'
import { visualThumbnailDataUrl } from './thumbnail'
import type { GradingTable, PatternPiece } from '../types/visual'

export function generateThumbnailForRecord(record: PatternRecord): string | null {
  if (record.type === 'visual') {
    const v = (record.visual ?? null) as { pieces?: unknown; grading?: unknown } | null
    const pieces = Array.isArray(v?.pieces) ? (v?.pieces as PatternPiece[]) : null
    const grading = (v?.grading && typeof v.grading === 'object') ? (v.grading as GradingTable) : null
    if (!pieces || !grading || typeof grading.baseSize !== 'string') return null
    try {
      return visualThumbnailDataUrl({ pieces, grading, sizeName: grading.baseSize })
    } catch {
      return null
    }
  }

  return null
}

