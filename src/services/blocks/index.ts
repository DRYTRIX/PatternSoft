/**
 * Catalog of garments a sewist can draft from their own measurements. Each entry knows
 * which measurements it uses (so the wizard only asks for those) and how to draft itself.
 */
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurementKey, BodyMeasurements } from './bodyMeasurements'
import { draftSkirt } from './skirtBlock'
import { draftBodice } from './bodiceBlock'
import { draftSleeve } from './sleeveBlock'
import { draftCircleSkirt, draftGatheredSkirt, draftShellTop } from './moreBlocks'
import { arrangeInRow, boundsOf, translatePiece } from './draftKit'
import { sewnEdgeLength } from '../fit/seamFit'

export * from './bodyMeasurements'
export { draftSkirt } from './skirtBlock'
export { draftBodice } from './bodiceBlock'
export { draftSleeve } from './sleeveBlock'
export { draftCircleSkirt, draftGatheredSkirt, draftShellTop } from './moreBlocks'
export * from './sizes'

export type BlockId =
  | 'skirt-straight'
  | 'skirt-aline'
  | 'skirt-gathered'
  | 'skirt-circle'
  | 'top'
  | 'top-sleeve'
  | 'bodice'
  | 'bodice-sleeve'
  | 'dress'
  | 'dress-gathered'

export interface BlockOptions {
  seamMm: number
  hemMm: number
  /** Skirt length override; falls back to the measurement. */
  skirtLengthMm?: number
}

export type BlockCategory = 'Skirts' | 'Tops & bodices' | 'Dresses'

export const BLOCK_CATEGORIES: BlockCategory[] = ['Skirts', 'Tops & bodices', 'Dresses']

export interface BlockDefinition {
  id: BlockId
  name: string
  category: BlockCategory
  description: string
  /** What the sewist gets, in their words. */
  pieces: string[]
  uses: BodyMeasurementKey[]
  draft: (m: BodyMeasurements, o: BlockOptions) => PatternPiece[]
}

const SKIRT_KEYS: BodyMeasurementKey[] = ['waist', 'hip', 'waistToHip', 'skirtLength']
const BODICE_KEYS: BodyMeasurementKey[] = ['bust', 'highBust', 'waist', 'neck', 'napeToWaist', 'shoulder']
const SLEEVE_KEYS: BodyMeasurementKey[] = ['upperArm', 'wrist', 'armLength']

function withLength(m: BodyMeasurements, o: BlockOptions): BodyMeasurements {
  return o.skirtLengthMm && o.skirtLengthMm > 0 ? { ...m, skirtLength: o.skirtLengthMm } : m
}

/** Stacks a second row of pieces under the first, with a gap for seam allowance. */
function stackRows(top: PatternPiece[], bottom: PatternPiece[], gapMm = 80): PatternPiece[] {
  if (!top.length) return bottom
  const maxY = Math.max(...top.map((p) => boundsOf(p).maxY))
  return [...top, ...bottom.map((p) => translatePiece(p, 0, maxY + gapMm))]
}

export const BLOCKS: BlockDefinition[] = [
  {
    id: 'skirt-straight',
    category: 'Skirts',
    name: 'Straight skirt',
    description: 'A classic fitted pencil-style skirt with waist darts, a back zip and a waistband.',
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: SKIRT_KEYS,
    draft: (m, o) => draftSkirt(withLength(m, o), { seamMm: o.seamMm, hemMm: o.hemMm }),
  },
  {
    id: 'skirt-aline',
    category: 'Skirts',
    name: 'A-line skirt',
    description: 'Fitted at the waist and hip, gently flared to the hem. A great first project.',
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: SKIRT_KEYS,
    draft: (m, o) => {
      const mm = withLength(m, o)
      return draftSkirt(mm, { seamMm: o.seamMm, hemMm: Math.min(o.hemMm, 25), flareMm: Math.max(50, mm.skirtLength * 0.12) })
    },
  },
  {
    id: 'skirt-gathered',
    category: 'Skirts',
    name: 'Gathered skirt',
    description: 'Two rectangles gathered into a waistband, with a back zip. Easy to fit and to sew.',
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: ['waist', 'hip', 'skirtLength'],
    draft: (m, o) => arrangeWithBand(draftGatheredSkirt(withLength(m, o), { seamMm: o.seamMm, hemMm: o.hemMm })),
  },
  {
    id: 'skirt-circle',
    category: 'Skirts',
    name: 'Half-circle skirt',
    description: 'Smooth over the hips, swinging out to a full hem. No darts; a narrow hem.',
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: ['waist', 'skirtLength'],
    draft: (m, o) => arrangeWithBand(draftCircleSkirt(withLength(m, o), { seamMm: o.seamMm, hemMm: o.hemMm })),
  },
  {
    id: 'top',
    category: 'Tops & bodices',
    name: 'Shell top',
    description: 'A sleeveless top that skims the body, with a bust dart and a back opening. Ends just below the hip.',
    pieces: ['Front (on fold)', 'Back ×2'],
    uses: [...BODICE_KEYS, 'hip', 'waistToHip'],
    draft: (m, o) => {
      const t = draftShellTop(m, { seamMm: o.seamMm, hemMm: Math.min(o.hemMm, 25) })
      return arrangeInRow([t.back, t.front])
    },
  },
  {
    id: 'top-sleeve',
    category: 'Tops & bodices',
    name: 'Top with sleeves',
    description: 'The shell top with set-in sleeves drafted to fit its armhole.',
    pieces: ['Front (on fold)', 'Back ×2', 'Sleeve ×2'],
    uses: [...BODICE_KEYS, 'hip', 'waistToHip', ...SLEEVE_KEYS],
    draft: (m, o) => {
      const t = draftShellTop(m, { seamMm: o.seamMm, hemMm: Math.min(o.hemMm, 25) })
      const s = draftSleeve(m, t.armholeMm, { seamMm: o.seamMm })
      return arrangeInRow([t.back, t.front, s.piece])
    },
  },
  {
    id: 'bodice',
    category: 'Tops & bodices',
    name: 'Fitted bodice',
    description: 'A close-fitting bodice block with bust and waist darts — the base for tops and dresses.',
    pieces: ['Front (on fold)', 'Back ×2'],
    uses: BODICE_KEYS,
    draft: (m, o) => {
      const b = draftBodice(m, { seamMm: o.seamMm })
      return arrangeInRow([b.back, b.front])
    },
  },
  {
    id: 'bodice-sleeve',
    category: 'Tops & bodices',
    name: 'Bodice with sleeve',
    description: 'The fitted bodice plus a set-in sleeve whose cap is drafted to fit its armhole.',
    pieces: ['Front (on fold)', 'Back ×2', 'Sleeve ×2'],
    uses: [...BODICE_KEYS, ...SLEEVE_KEYS],
    draft: (m, o) => {
      const b = draftBodice(m, { seamMm: o.seamMm })
      const s = draftSleeve(m, b.frontArmholeMm + b.backArmholeMm, { seamMm: o.seamMm })
      return arrangeInRow([b.back, b.front, s.piece])
    },
  },
  {
    id: 'dress',
    category: 'Dresses',
    name: 'Darted dress',
    description: 'Bodice, sleeve and skirt drafted together so the waist seams match.',
    pieces: ['Bodice front & back', 'Sleeve ×2', 'Skirt front & back'],
    uses: [...BODICE_KEYS, ...SLEEVE_KEYS, 'hip', 'waistToHip', 'skirtLength'],
    draft: (m, o) => {
      const b = draftBodice(m, { seamMm: o.seamMm })
      const s = draftSleeve(m, b.frontArmholeMm + b.backArmholeMm, { seamMm: o.seamMm })
      // The skirt's waist must sew to the bodice's: find the skirt waist ease that makes the
      // sewn lengths (darts closed) equal. Two corrections get it within a fraction of a mm.
      const waistOf = (pieces: PatternPiece[], side: 'a' | 'b') =>
        pieces.reduce((sum, p) => {
          for (const e of p.namedEdges ?? []) if (e.kind === 'seam' && e.seam === 'Waist seam' && e.side === side) sum += sewnEdgeLength(p, e) ?? 0
          return sum
        }, 0)
      const bodiceWaist = waistOf([b.front, b.back], 'a')
      const skirtOpts = { seamMm: o.seamMm, hemMm: o.hemMm, includeWaistband: false, flareMm: 30 }
      let waistEaseMm = 10
      let skirt = draftSkirt(withLength(m, o), { ...skirtOpts, waistEaseMm })
      for (let k = 0; k < 3; k++) {
        const diff = bodiceWaist - waistOf(skirt, 'b')
        if (Math.abs(diff) < 0.3) break
        waistEaseMm += diff * 2
        skirt = draftSkirt(withLength(m, o), { ...skirtOpts, waistEaseMm })
      }
      return stackRows(arrangeInRow([b.back, b.front, s.piece]), skirt)
    },
  },
  {
    id: 'dress-gathered',
    category: 'Dresses',
    name: 'Gathered dress',
    description: 'The fitted bodice and sleeve over a gathered skirt: the skirt is gathered into the bodice waist.',
    pieces: ['Bodice front & back', 'Sleeve ×2', 'Skirt front & back'],
    uses: [...BODICE_KEYS, ...SLEEVE_KEYS, 'hip', 'skirtLength'],
    draft: (m, o) => {
      const b = draftBodice(m, { seamMm: o.seamMm })
      const s = draftSleeve(m, b.frontArmholeMm + b.backArmholeMm, { seamMm: o.seamMm })
      const skirt = draftGatheredSkirt(withLength(m, o), { seamMm: o.seamMm, hemMm: o.hemMm, includeWaistband: false })
      return stackRows(arrangeInRow([b.back, b.front, s.piece]), arrangeInRow(skirt))
    },
  },
]

/** Skirt panels side by side, the waistband (third piece) underneath them. */
function arrangeWithBand(pieces: PatternPiece[]): PatternPiece[] {
  const row = arrangeInRow(pieces.slice(0, 2))
  if (pieces.length < 3) return row
  const band = translatePiece(pieces[2], -boundsOf(pieces[2]).minX, 0)
  return stackRows(row, [band])
}

export function getBlock(id: BlockId): BlockDefinition {
  return BLOCKS.find((b) => b.id === id) ?? BLOCKS[0]
}
