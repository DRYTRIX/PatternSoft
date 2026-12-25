import type { PatternRecord } from './repository'
import { STANDARD_SIZES, createDraftedPattern, getBlock } from './blocks'
import { t } from '../i18n'

/**
 * The built-in example: an A-line skirt drafted for a standard EU 40 / UK 12 / US 8 — fully marked
 * (seam & hem allowance, darts, notches, grainlines, fold, cut counts) so a new user sees
 * what a finished, printable pattern looks like before they draft their own.
 */
export async function loadSamplePatternRecord(): Promise<PatternRecord> {
  const size = STANDARD_SIZES.find((s) => s.id === '40') ?? STANDARD_SIZES[0]
  const block = getBlock('skirt-aline')
  const { pieces, grading } = createDraftedPattern(block.id, size.id, size.m, { seamMm: 15, hemMm: 25 })
  const now = new Date().toISOString()
  const id = `sample-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  return {
    id,
    type: 'visual',
    name: 'Example — A-line skirt',
    description: t('An example pattern drafted for EU 40 / UK 12 / US 8. Explore it, then draft your own from your measurements.'),
    notes: '',
    tags: ['sample', 'visual', block.id],
    sizes: grading.sizes,
    thumbnailPath: null,
    projectPath: null,
    createdAt: now,
    updatedAt: now,
    visual: { pieces, grading },
  }
}
