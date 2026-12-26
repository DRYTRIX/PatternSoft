/**
 * Turning a Seamly2D / Valentina pattern file into a PatternSoft document.
 */

import type { PatternRecord } from '../repository'
import { layoutPiecesWithSpacing } from '../svgImport'
import { createEmptyGrading } from '../visualDefaults'
import { importSeamlyPattern, type SeamlyImportResult, type SeamlyMeasurements } from './patternImport'

export const SEAMLY_PATTERN_EXTENSIONS = ['sm2d', 'val'] as const
export const SEAMLY_MEASUREMENT_EXTENSIONS = ['smis', 'vit', 'smms', 'vst'] as const

export const isSeamlyPatternName = (name: string) => /\.(sm2d|val)$/i.test(name)

/** The file name without folders and extension. */
export function fileStem(path: string): string {
  const base = path.split(/[\\/]/).pop() ?? path
  return base.replace(/\.[^.]+$/, '') || base
}

/**
 * The measurement file a pattern names, next to the pattern: Seamly2D stores it relative to the
 * pattern file (`../measurements/me.smis`), or absolute.
 */
export function resolveNextTo(patternPath: string, ref: string): string {
  const isAbs = /^([a-zA-Z]:[\\/]|[\\/])/.test(ref)
  if (isAbs) return ref
  const sep = patternPath.includes('\\') && !patternPath.includes('/') ? '\\' : '/'
  const parts = patternPath.split(/[\\/]/)
  parts.pop()
  for (const piece of ref.split(/[\\/]/)) {
    if (piece === '..') {
      if (parts.length > 1) parts.pop()
    } else if (piece && piece !== '.') parts.push(piece)
  }
  return parts.join(sep)
}

export interface SeamlyDocument {
  record: PatternRecord
  result: SeamlyImportResult
}

/** Drafts the pattern and wraps its pieces in a new visual document (null when no piece came out). */
export function seamlyDocument(
  xml: string,
  fileName: string,
  measurements: SeamlyMeasurements | null,
  id: string,
  now = new Date().toISOString(),
): SeamlyDocument {
  const result = importSeamlyPattern(xml, measurements)
  const pieces = layoutPiecesWithSpacing(result.pieces, 30)
  const name = fileStem(fileName)
  const record: PatternRecord = {
    id,
    type: 'visual',
    name,
    description: '',
    notes: '',
    tags: ['visual', 'seamly'],
    sizes: ['One'],
    thumbnailPath: null,
    projectPath: null,
    createdAt: now,
    updatedAt: now,
    visual: { pieces, grading: createEmptyGrading(['One'], 'One') },
  }
  return { record, result }
}
