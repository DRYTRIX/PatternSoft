/**
 * Catalog of garments a sewist can draft from their own measurements. Each entry knows
 * which measurements it uses (so the wizard only asks for those) and how to draft itself.
 */
import { applyExtras, extrasFor, type ExtraOption, type ExtrasChoice } from './accessories'
export type { ExtraOption, ExtrasChoice, ExtraId } from './accessories'
import type { PatternPiece } from '../../types/visual'
import type { BodyMeasurementKey, BodyMeasurements } from './bodyMeasurements'
import { draftSkirt } from './skirtBlock'
import { draftBodice } from './bodiceBlock'
import { draftSleeve } from './sleeveBlock'
import { draftCircleSkirt, draftElasticSkirt, draftGatheredSkirt, draftGoredSkirt, draftShellTop, draftWrapSkirt } from './moreBlocks'
import { draftKimonoTop, draftRaglan, draftTee } from './topBlocks'
import { draftTrousers } from './trouserBlock'
import { draftShirt } from './shirtBlock'
import { arrangeInRow, boundsOf, translatePiece } from './draftKit'
import { sewnEdgeLength } from '../fit/seamFit'
import { t as tr, tName } from '../../i18n'

export * from './bodyMeasurements'
export { draftSkirt } from './skirtBlock'
export { draftBodice } from './bodiceBlock'
export { draftSleeve } from './sleeveBlock'
export { draftCircleSkirt, draftElasticSkirt, draftGatheredSkirt, draftGoredSkirt, draftShellTop, draftWrapSkirt } from './moreBlocks'
export { draftKimonoTop, draftRaglan, draftTee } from './topBlocks'
export { draftTrousers } from './trouserBlock'
export { draftShirt } from './shirtBlock'
export * from './sizes'

export type BlockId =
  | 'skirt-straight'
  | 'skirt-aline'
  | 'skirt-gathered'
  | 'skirt-circle'
  | 'skirt-circle-full'
  | 'skirt-elastic'
  | 'skirt-gored'
  | 'skirt-wrap'
  | 'tee'
  | 'tee-long'
  | 'tank'
  | 'kimono-top'
  | 'shirt'
  | 'sweatshirt'
  | 'hoodie'
  | 'raglan-tee'
  | 'raglan-sweatshirt'
  | 'top'
  | 'top-sleeve'
  | 'bodice'
  | 'bodice-sleeve'
  | 'dress'
  | 'dress-gathered'
  | 'dress-shift'
  | 'dress-tee'
  | 'dress-swing'
  | 'trousers'
  | 'trousers-pull-on'
  | 'shorts'
  | 'leggings'

export interface BlockOptions {
  seamMm: number
  hemMm: number
  /** Skirt length override; falls back to the measurement. */
  skirtLengthMm?: number
  /** Details on or off (pockets, zip…); missing ones take the garment's default. */
  extras?: ExtrasChoice
}

export type BlockCategory = 'Skirts' | 'Tops & bodices' | 'Dresses' | 'Trousers'

export const BLOCK_CATEGORIES: BlockCategory[] = ['Skirts', 'Tops & bodices', 'Dresses', 'Trousers']

export interface BlockDefinition {
  id: BlockId
  name: string
  category: BlockCategory
  description: string
  /** What the sewist gets, in their words. */
  pieces: string[]
  uses: BodyMeasurementKey[]
  draft: (m: BodyMeasurements, o: BlockOptions) => PatternPiece[]
  /** Details the sewist can choose (pockets, zip, fly…). */
  extras: ExtraOption[]
}

const SKIRT_KEYS: BodyMeasurementKey[] = ['waist', 'hip', 'waistToHip', 'skirtLength']
const BODICE_KEYS: BodyMeasurementKey[] = ['bust', 'highBust', 'waist', 'neck', 'napeToWaist', 'shoulder']
const SLEEVE_KEYS: BodyMeasurementKey[] = ['upperArm', 'wrist', 'armLength']
const TEE_KEYS: BodyMeasurementKey[] = ['bust', 'hip', 'neck', 'shoulder', 'napeToWaist', 'waistToHip']
const TROUSER_KEYS: BodyMeasurementKey[] = ['waist', 'hip', 'waistToHip', 'crotchDepth', 'outseam']

function withLength(m: BodyMeasurements, o: BlockOptions): BodyMeasurements {
  return o.skirtLengthMm && o.skirtLengthMm > 0 ? { ...m, skirtLength: o.skirtLengthMm } : m
}

/** Stacks a second row of pieces under the first, with a gap for seam allowance. */
function stackRows(top: PatternPiece[], bottom: PatternPiece[], gapMm = 80): PatternPiece[] {
  if (!top.length) return bottom
  const maxY = Math.max(...top.map((p) => boundsOf(p).maxY))
  return [...top, ...bottom.map((p) => translatePiece(p, 0, maxY + gapMm))]
}

export const BLOCKS: BlockDefinition[] = ([
  {
    id: 'skirt-straight',
    category: 'Skirts',
    name: 'Straight skirt',
    description: tr('A classic fitted pencil-style skirt with waist darts, a back zip and a waistband.'),
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: SKIRT_KEYS,
    draft: (m, o) => draftSkirt(withLength(m, o), { seamMm: o.seamMm, hemMm: o.hemMm }),
  },
  {
    id: 'skirt-aline',
    category: 'Skirts',
    name: 'A-line skirt',
    description: tr('Fitted at the waist and hip, gently flared to the hem. A great first project.'),
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: SKIRT_KEYS,
    draft: (m, o) => {
      const mm = withLength(m, o)
      return draftSkirt(mm, {
        seamMm: o.seamMm,
        hemMm: Math.min(o.hemMm, 25),
        flareMm: Math.max(50, mm.skirtLength * 0.12),
      })
    },
  },
  {
    id: 'skirt-gathered',
    category: 'Skirts',
    name: 'Gathered skirt',
    description: tr('Two rectangles gathered into a waistband, with a back zip. Easy to fit and to sew.'),
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: ['waist', 'hip', 'skirtLength'],
    draft: (m, o) =>
      arrangeWithBand(
        draftGatheredSkirt(withLength(m, o), {
          seamMm: o.seamMm,
          hemMm: o.hemMm,
        })
      ),
  },
  {
    id: 'skirt-circle',
    category: 'Skirts',
    name: 'Half-circle skirt',
    description: tr('Smooth over the hips, swinging out to a full hem. No darts; a narrow hem.'),
    pieces: ['Front (on fold)', 'Back ×2', 'Waistband'],
    uses: ['waist', 'skirtLength'],
    draft: (m, o) => arrangeWithBand(draftCircleSkirt(withLength(m, o), { seamMm: o.seamMm, hemMm: o.hemMm })),
  },
  {
    id: 'skirt-circle-full',
    category: 'Skirts',
    name: 'Full circle skirt',
    description: tr('A whole circle that twirls and drapes in soft folds all round. Cut in eight panels so it fits on 150 cm fabric.'),
    pieces: ['Front (on fold)', 'Side panel ×4', 'Back ×2', 'Waistband'],
    uses: ['waist', 'skirtLength'],
    draft: (m, o) =>
      arrangeWithBand(
        draftCircleSkirt(withLength(m, o), {
          seamMm: o.seamMm,
          hemMm: o.hemMm,
          full: true,
        })
      ),
  },
  {
    id: 'skirt-elastic',
    category: 'Skirts',
    name: 'Pull-on skirt',
    description: tr('An elastic waist and no zip: the easiest skirt there is. Two rectangles on the fold.'),
    pieces: ['Front (on fold)', 'Back (on fold)'],
    uses: ['waist', 'hip', 'skirtLength'],
    draft: (m, o) =>
      arrangeInRow(
        draftElasticSkirt(withLength(m, o), {
          seamMm: o.seamMm,
          hemMm: o.hemMm,
        })
      ),
  },
  {
    id: 'skirt-gored',
    category: 'Skirts',
    name: 'Six-gore skirt',
    description: tr('Six panels shaped by their seams, smooth over the hip and flaring to the hem. No darts.'),
    pieces: ['Gore ×6', 'Waistband'],
    uses: ['waist', 'hip', 'waistToHip', 'skirtLength'],
    draft: (m, o) => {
      const [gore, band] = draftGoredSkirt(withLength(m, o), {
        seamMm: o.seamMm,
        hemMm: o.hemMm,
      })
      return stackRows(arrangeInRow([gore]), arrangeInRow([band]))
    },
  },
  {
    id: 'skirt-wrap',
    category: 'Skirts',
    name: 'Wrap skirt',
    description: tr('An A-line skirt whose fronts cross over, tied at the waist. No zip.'),
    pieces: ['Front ×2', 'Back (on fold)', 'Waistband', 'Tie ×2'],
    uses: SKIRT_KEYS,
    draft: (m, o) => {
      const [front, back, band, tie] = draftWrapSkirt(withLength(m, o), { seamMm: o.seamMm, hemMm: Math.min(o.hemMm, 25) })
      return stackRows(arrangeInRow([front, back]), arrangeInRow([band, tie]))
    },
  },
  {
    id: 'tee',
    category: 'Tops & bodices',
    name: 'T-shirt',
    description: tr('A knit T-shirt with short sleeves and a rib neckband. No darts, no opening.'),
    pieces: ['Front (on fold)', 'Back (on fold)', 'Sleeve ×2', 'Neckband'],
    uses: [...TEE_KEYS, 'upperArm', 'armLength'],
    draft: (m, o) =>
      arrangeTee(
        draftTee(m, {
          seamMm: Math.min(o.seamMm, 10),
          hemMm: Math.min(o.hemMm, 25),
        })
      ),
  },
  {
    id: 'tee-long',
    category: 'Tops & bodices',
    name: 'Long-sleeve T-shirt',
    description: tr('The T-shirt with long sleeves, narrowing to the wrist.'),
    pieces: ['Front (on fold)', 'Back (on fold)', 'Sleeve ×2', 'Neckband'],
    uses: [...TEE_KEYS, ...SLEEVE_KEYS],
    draft: (m, o) =>
      arrangeTee(
        draftTee(m, {
          seamMm: Math.min(o.seamMm, 10),
          hemMm: Math.min(o.hemMm, 25),
          sleeve: 'long',
        })
      ),
  },
  {
    id: 'tank',
    category: 'Tops & bodices',
    name: 'Tank top',
    description: tr('A knit tank with narrow straps and a scooped neck. Finish the edges with binding.'),
    pieces: ['Front (on fold)', 'Back (on fold)'],
    uses: TEE_KEYS,
    draft: (m, o) =>
      arrangeInRow(
        draftTee(m, {
          seamMm: Math.min(o.seamMm, 10),
          hemMm: Math.min(o.hemMm, 25),
          sleeve: 'none',
          tank: true,
          name: 'Tank',
        })
      ),
  },
  {
    id: 'kimono-top',
    category: 'Tops & bodices',
    name: 'Kimono top',
    description: tr('A boxy woven top with the sleeves cut in one with the body. Two pieces, quick to sew.'),
    pieces: ['Front (on fold)', 'Back (on fold)'],
    uses: ['bust', 'hip', 'neck', 'shoulder', 'napeToWaist', 'waistToHip', 'upperArm'],
    draft: (m, o) => arrangeInRow(draftKimonoTop(m, { seamMm: o.seamMm, hemMm: Math.min(o.hemMm, 25) })),
  },
  {
    id: 'shirt',
    category: 'Tops & bodices',
    name: 'Button-up shirt',
    description: tr('A woven shirt with a button stand, a one-piece collar and long sleeves with buttoned cuffs.'),
    pieces: ['Front ×2', 'Back (on fold)', 'Sleeve ×2', 'Cuff ×2', 'Collar'],
    uses: [...BODICE_KEYS, 'hip', 'waistToHip', ...SLEEVE_KEYS],
    draft: (m, o) => {
      const [back, front, sleeve, cuff, collar] = draftShirt(m, { seamMm: o.seamMm, hemMm: Math.min(o.hemMm, 15) })
      return stackRows(arrangeInRow([back, front, sleeve]), arrangeInRow([collar, cuff]))
    },
  },
  {
    id: 'sweatshirt',
    category: 'Tops & bodices',
    name: 'Sweatshirt',
    description: tr('A roomy knit sweatshirt with rib cuffs, a rib hem band and a neckband.'),
    pieces: ['Front (on fold)', 'Back (on fold)', 'Sleeve ×2', 'Cuff ×2', 'Hem band ×2', 'Neckband'],
    uses: [...TEE_KEYS, ...SLEEVE_KEYS],
    draft: (m, o) => arrangeTee(draftTee(m, { seamMm: Math.min(o.seamMm, 10), hemMm: 10, sleeve: 'long', easeMm: 140, ribbed: true, name: 'Sweatshirt' })),
  },
  {
    id: 'hoodie',
    category: 'Tops & bodices',
    name: 'Hoodie',
    description: tr('The sweatshirt with a two-piece hood instead of a neckband.'),
    pieces: ['Front (on fold)', 'Back (on fold)', 'Sleeve ×2', 'Cuff ×2', 'Hem band ×2', 'Hood ×2'],
    uses: [...TEE_KEYS, ...SLEEVE_KEYS],
    draft: (m, o) =>
      arrangeTee(draftTee(m, { seamMm: Math.min(o.seamMm, 10), hemMm: 10, sleeve: 'long', easeMm: 140, ribbed: true, hood: true, name: 'Hoodie' })),
  },
  {
    id: 'raglan-tee',
    category: 'Tops & bodices',
    name: 'Raglan T-shirt',
    description: tr('A knit T-shirt whose long sleeves run up to the neckline in a slanted seam. No shoulder seam, no cap to ease.'),
    pieces: ['Front (on fold)', 'Back (on fold)', 'Raglan sleeve ×2', 'Neckband'],
    uses: [...TEE_KEYS, ...SLEEVE_KEYS],
    draft: (m, o) => arrangeTee(draftRaglan(m, { seamMm: Math.min(o.seamMm, 10), hemMm: Math.min(o.hemMm, 25), name: 'Raglan' })),
  },
  {
    id: 'raglan-sweatshirt',
    category: 'Tops & bodices',
    name: 'Raglan sweatshirt',
    description: tr('A roomy raglan sweatshirt with rib cuffs, a rib hem band and a neckband.'),
    pieces: ['Front (on fold)', 'Back (on fold)', 'Raglan sleeve ×2', 'Cuff ×2', 'Hem band ×2', 'Neckband'],
    uses: [...TEE_KEYS, ...SLEEVE_KEYS],
    draft: (m, o) =>
      arrangeTee(draftRaglan(m, { seamMm: Math.min(o.seamMm, 10), hemMm: 10, easeMm: 140, ribbed: true, name: 'Raglan sweatshirt' })),
  },
  {
    id: 'top',
    category: 'Tops & bodices',
    name: 'Shell top',
    description: tr('A sleeveless top that skims the body, with a bust dart and a back opening. Ends just below the hip.'),
    pieces: ['Front (on fold)', 'Back ×2'],
    uses: [...BODICE_KEYS, 'hip', 'waistToHip'],
    draft: (m, o) => {
      const t = draftShellTop(m, {
        seamMm: o.seamMm,
        hemMm: Math.min(o.hemMm, 25),
      })
      return arrangeInRow([t.back, t.front])
    },
  },
  {
    id: 'top-sleeve',
    category: 'Tops & bodices',
    name: 'Top with sleeves',
    description: tr('The shell top with set-in sleeves drafted to fit its armhole.'),
    pieces: ['Front (on fold)', 'Back ×2', 'Sleeve ×2'],
    uses: [...BODICE_KEYS, 'hip', 'waistToHip', ...SLEEVE_KEYS],
    draft: (m, o) => {
      const t = draftShellTop(m, {
        seamMm: o.seamMm,
        hemMm: Math.min(o.hemMm, 25),
      })
      const s = draftSleeve(m, t.armholeMm, { seamMm: o.seamMm })
      return arrangeInRow([t.back, t.front, s.piece])
    },
  },
  {
    id: 'bodice',
    category: 'Tops & bodices',
    name: 'Fitted bodice',
    description: tr('A close-fitting bodice block with bust and waist darts — the base for tops and dresses.'),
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
    description: tr('The fitted bodice plus a set-in sleeve whose cap is drafted to fit its armhole.'),
    pieces: ['Front (on fold)', 'Back ×2', 'Sleeve ×2'],
    uses: [...BODICE_KEYS, ...SLEEVE_KEYS],
    draft: (m, o) => {
      const b = draftBodice(m, { seamMm: o.seamMm })
      const s = draftSleeve(m, b.frontArmholeMm + b.backArmholeMm, {
        seamMm: o.seamMm,
      })
      return arrangeInRow([b.back, b.front, s.piece])
    },
  },
  {
    id: 'dress',
    category: 'Dresses',
    name: 'Darted dress',
    description: tr('Bodice, sleeve and skirt drafted together so the waist seams match.'),
    pieces: ['Bodice front & back', 'Sleeve ×2', 'Skirt front & back'],
    uses: [...BODICE_KEYS, ...SLEEVE_KEYS, 'hip', 'waistToHip', 'skirtLength'],
    draft: (m, o) => {
      const b = draftBodice(m, { seamMm: o.seamMm })
      const s = draftSleeve(m, b.frontArmholeMm + b.backArmholeMm, {
        seamMm: o.seamMm,
      })
      // The skirt's waist must sew to the bodice's: find the skirt waist ease that makes the
      // sewn lengths (darts closed) equal. Two corrections get it within a fraction of a mm.
      const waistOf = (pieces: PatternPiece[], side: 'a' | 'b') =>
        pieces.reduce((sum, p) => {
          for (const e of p.namedEdges ?? []) if (e.kind === 'seam' && e.seam === 'Waist seam' && e.side === side) sum += sewnEdgeLength(p, e) ?? 0
          return sum
        }, 0)
      const bodiceWaist = waistOf([b.front, b.back], 'a')
      const skirtOpts = {
        seamMm: o.seamMm,
        hemMm: o.hemMm,
        includeWaistband: false,
        flareMm: 30,
      }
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
    description: tr('The fitted bodice and sleeve over a gathered skirt: the skirt is gathered into the bodice waist.'),
    pieces: ['Bodice front & back', 'Sleeve ×2', 'Skirt front & back'],
    uses: [...BODICE_KEYS, ...SLEEVE_KEYS, 'hip', 'skirtLength'],
    draft: (m, o) => {
      const b = draftBodice(m, { seamMm: o.seamMm })
      const s = draftSleeve(m, b.frontArmholeMm + b.backArmholeMm, {
        seamMm: o.seamMm,
      })
      const skirt = draftGatheredSkirt(withLength(m, o), {
        seamMm: o.seamMm,
        hemMm: o.hemMm,
        includeWaistband: false,
      })
      return stackRows(arrangeInRow([b.back, b.front, s.piece]), arrangeInRow(skirt))
    },
  },
  {
    id: 'dress-shift',
    category: 'Dresses',
    name: 'Shift dress',
    description: tr('A sleeveless dress that skims the body from the bust, with a bust dart and a back zip.'),
    pieces: ['Front (on fold)', 'Back ×2'],
    uses: [...BODICE_KEYS, 'hip', 'waistToHip', 'skirtLength'],
    draft: (m, o) => {
      const mm = withLength(m, o)
      const t = draftShellTop(mm, {
        seamMm: o.seamMm,
        hemMm: o.hemMm,
        belowWaistMm: mm.skirtLength,
        hemFlareMm: 40,
        name: 'Dress',
      })
      return arrangeInRow([t.back, t.front])
    },
  },
  {
    id: 'dress-tee',
    category: 'Dresses',
    name: 'T-shirt dress',
    description: tr('The knit T-shirt lengthened into an easy dress, flaring a little to the hem.'),
    pieces: ['Front (on fold)', 'Back (on fold)', 'Sleeve ×2', 'Neckband'],
    uses: [...TEE_KEYS, 'upperArm', 'armLength', 'skirtLength'],
    draft: (m, o) => {
      const mm = withLength(m, o)
      return arrangeTee(
        draftTee(mm, {
          seamMm: Math.min(o.seamMm, 10),
          hemMm: Math.min(o.hemMm, 25),
          belowWaistMm: mm.skirtLength,
          hemFlareMm: 60,
          name: 'Dress',
        })
      )
    },
  },
  {
    id: 'dress-swing',
    category: 'Dresses',
    name: 'Circle-skirt dress',
    description: tr('The fitted bodice and sleeve over a half-circle skirt cut to fit the bodice waist exactly.'),
    pieces: ['Bodice front & back', 'Sleeve ×2', 'Skirt front & back'],
    uses: [...BODICE_KEYS, ...SLEEVE_KEYS, 'skirtLength'],
    draft: (m, o) => {
      const b = draftBodice(m, { seamMm: o.seamMm })
      const s = draftSleeve(m, b.frontArmholeMm + b.backArmholeMm, {
        seamMm: o.seamMm,
      })
      const bodiceWaist = [b.front, b.back].reduce((sum, p) => {
        for (const e of p.namedEdges ?? []) if (e.kind === 'seam' && e.seam === 'Waist seam') sum += sewnEdgeLength(p, e) ?? 0
        return sum
      }, 0)
      const skirt = draftCircleSkirt(withLength(m, o), {
        seamMm: o.seamMm,
        hemMm: o.hemMm,
        includeWaistband: false,
        waistSeamMm: bodiceWaist * 2,
      })
      return stackRows(arrangeInRow([b.back, b.front, s.piece]), arrangeInRow(skirt))
    },
  },
  {
    id: 'trousers',
    category: 'Trousers',
    name: 'Trousers',
    description: tr('Straight-leg trousers with waist darts, a waistband, a fly-front zip, side pockets and belt loops.'),
    pieces: ['Front ×2', 'Back ×2', 'Waistband'],
    uses: TROUSER_KEYS,
    draft: (m, o) => arrangeWithBand(draftTrousers(m, { seamMm: o.seamMm, hemMm: o.hemMm })),
  },
  {
    id: 'trousers-pull-on',
    category: 'Trousers',
    name: 'Pull-on trousers',
    description: tr('Relaxed straight-leg trousers with an elastic waist: no zip, no waistband.'),
    pieces: ['Front ×2', 'Back ×2'],
    uses: TROUSER_KEYS,
    draft: (m, o) => arrangeInRow(draftTrousers(m, { seamMm: o.seamMm, hemMm: o.hemMm, style: 'pull-on' })),
  },
  {
    id: 'shorts',
    category: 'Trousers',
    name: 'Shorts',
    description: tr('Pull-on shorts with an elastic waist, ending at mid-thigh.'),
    pieces: ['Front ×2', 'Back ×2'],
    uses: ['waist', 'hip', 'waistToHip', 'crotchDepth'],
    draft: (m, o) =>
      arrangeInRow(
        draftTrousers(m, {
          seamMm: o.seamMm,
          hemMm: Math.min(o.hemMm, 30),
          style: 'pull-on',
          shortsInseamMm: 130,
        })
      ),
  },
  {
    id: 'leggings',
    category: 'Trousers',
    name: 'Leggings',
    description: tr('Close-fitting leggings in stretch knit, with an elastic waist.'),
    pieces: ['Front ×2', 'Back ×2'],
    uses: TROUSER_KEYS,
    draft: (m, o) => arrangeInRow(draftTrousers(m, { seamMm: Math.min(o.seamMm, 10), hemMm: 20, style: 'pull-on', leggings: true })),
  },
] as Omit<BlockDefinition, 'extras'>[]).map((b) => ({ ...b, extras: [] }))

/** Front, back, sleeve (and hood) side by side; the rib bands (long and thin) underneath. */
function arrangeTee(pieces: PatternPiece[]): PatternPiece[] {
  const isBand = (p: PatternPiece) => /^(Neckband|Cuff|Hem band)$/.test(p.name)
  const bands = pieces.filter(isBand)
  const row = arrangeInRow(pieces.filter((p) => !isBand(p)))
  return bands.length ? stackRows(row, arrangeInRow(bands)) : row
}

/** Panels side by side, the waistband (long and thin) underneath them. */
function arrangeWithBand(pieces: PatternPiece[]): PatternPiece[] {
  const band = pieces.find((p) => p.name === 'Waistband')
  const row = arrangeInRow(pieces.filter((p) => p !== band))
  if (!band) return row
  const b = boundsOf(band)
  return stackRows(row, [translatePiece(band, -b.minX, -b.minY)])
}

// Every garment drafts with its details (pockets, zips…), in every size alike.
for (const b of BLOCKS) {
  const plain = b.draft
  b.extras = extrasFor(b.id)
  if (b.extras.length) b.draft = (m, o) => applyExtras(b.id, plain(m, o), m, o.extras)
  b.pieces = [...b.pieces, ...b.extras.filter((e) => e.defaultOn && e.adds).map((e) => e.adds!)]
  // Shown to people only, so in their language (ids and categories stay English).
  b.name = tName(b.name)
  b.pieces = b.pieces.map((x) => tName(x))
}

export function getBlock(id: BlockId): BlockDefinition {
  return BLOCKS.find((b) => b.id === id) ?? BLOCKS[0]
}
