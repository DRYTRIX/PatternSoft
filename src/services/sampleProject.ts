import { getTemplateManifest, loadTemplateSvg } from './templateLibrary'
import { svgStringToPieces } from './svgImport'
import { createEmptyGrading } from './visualDefaults'
import type { PatternRecord } from './repository'

const SAMPLE_TEMPLATE_ID = 'skirt-a-line'
const SAMPLE_SIZE = 'M'

/**
 * Loads the built-in sample pattern (e.g. skirt A-line M) and returns a pattern record
 * suitable for opening in the visual editor.
 */
export async function loadSamplePatternRecord(): Promise<PatternRecord> {
  const manifest = await getTemplateManifest(['templates'])
  const template = manifest.find((t) => t.id === SAMPLE_TEMPLATE_ID || t.id.endsWith(`::${SAMPLE_TEMPLATE_ID}`))
  if (!template) throw new Error('Sample template not found')
  const svg = await loadTemplateSvg(template, SAMPLE_SIZE)
  const { pieces } = svgStringToPieces(svg)
  if (!pieces.length || pieces.every((p) => p.points.length === 0)) throw new Error('Sample template has no paths')
  const sizes = template.sizes?.length ? template.sizes : ['One']
  const baseSize = SAMPLE_SIZE && sizes.includes(SAMPLE_SIZE) ? SAMPLE_SIZE : sizes[0]
  const grading = createEmptyGrading(sizes, baseSize)
  const now = new Date().toISOString()
  const id = `sample-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  return {
    id,
    type: 'visual',
    name: `${template.name} (sample)`,
    description: 'Sample project to explore the visual editor.',
    notes: '',
    tags: ['sample', 'visual', template.id],
    sizes: grading.sizes,
    thumbnailPath: null,
    projectPath: null,
    createdAt: now,
    updatedAt: now,
    visual: { pieces, grading },
  }
}
