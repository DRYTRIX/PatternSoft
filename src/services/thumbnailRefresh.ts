import type { PatternRecord } from './repository'
import { visualThumbnailDataUrl, svgStringToDataUrl } from './thumbnail'
import { stripFreesewingBranding } from './svgSanitize'
import { generateParametricSvg } from './parametric'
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

  if (record.type === 'parametric') {
    const p = (record.parametric ?? null) as Record<string, unknown> | null
    const designId = typeof p?.designId === 'string' ? p.designId : null
    const sets = Array.isArray(p?.measurementSets) ? (p?.measurementSets as unknown[]) : null
    if (!designId || !sets || sets.length === 0) return null
    const picked = (sets.find((s) => {
      if (!s || typeof s !== 'object') return false
      const name = (s as Record<string, unknown>).name
      return typeof name === 'string' && name.toUpperCase() === 'M'
    }) ?? sets[0]) as unknown
    const measurements = (picked && typeof picked === 'object' && typeof (picked as Record<string, unknown>).measurements === 'object')
      ? ((picked as Record<string, unknown>).measurements as Record<string, number>)
      : {}
    const options = (p?.options && typeof p.options === 'object') ? (p.options as Record<string, unknown>) : undefined
    const paperless = typeof p?.paperless === 'boolean' ? (p.paperless as boolean) : undefined
    try {
      const svg = generateParametricSvg(designId, { measurements, options, paperless })
      return svgStringToDataUrl(stripFreesewingBranding(svg))
    } catch {
      return null
    }
  }

  return null
}

