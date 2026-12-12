/**
 * Catalog of garments a sewist can draft from their own measurements. Each entry knows
 * which measurements it uses (so the wizard only asks for those) and how to draft itself.
 */
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurementKey, BodyMeasurements } from './bodyMeasurements'
import { draftSkirt } from './skirtBlock'
import { draftBodice } from './bodiceBlock'
import { draftSleeve } from './sleeveBlock'
import { arrangeInRow, boundsOf, translatePiece } from './draftKit'
import { sewnEdgeLength } from '../fit/seamFit'

export * from './bodyMeasurements'
export { draftSkirt } from './skirtBlock'
export { draftBodice } from './bodiceBlock'
export { draftSleeve } from './sleeveBlock'
export * from './sizes'

export type BlockId = 'skirt-straight' | 'skirt-aline' | 'bodice' | 'bodice-sleeve' | 'dress'

export interface BlockOptions {
  seamMm: number
  hemMm: number
  /** Skirt length override; falls back to the measurement. */
  skirtLengthMm?: number
}

export interface BlockDefinition {
  id: BlockId
  name: string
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
    name: 'Straight skirt',
    description: 'A classic fitted pencil-style skirt with waist darts, a back zip and a waistband.',
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: SKIRT_KEYS,
    draft: (m, o) => draftSkirt(withLength(m, o), { seamMm: o.seamMm, hemMm: o.hemMm }),
  },
  {
    id: 'skirt-aline',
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
    id: 'bodice',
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
]

export function getBlock(id: BlockId): BlockDefinition {
  return BLOCKS.find((b) => b.id === id) ?? BLOCKS[0]
}
