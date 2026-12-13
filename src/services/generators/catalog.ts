/**
 * Shapes worked out from a few numbers (circle skirt, flounce, waistband, binding, pockets…):
 * used by "Make a shape" (a pattern of its own) and by "Add a piece" in the editor.
 */
import type { PatternPiece } from '../../types/visual'
import { generateFlounce } from './flounce'
import { generateCircleSkirt, type CircleSkirtFullness } from './circleSkirt'
import { generateBiasStrip } from './biasStrip'
import { generateWaistband } from './waistband'
import { generateSleeve } from './sleeve'
import { generateInSeamPocketBag, generatePatchPocket } from './pocket'
import { interiorLabelPoint, getBounds } from '../visualEngine'
import { generateBeltLoops, generateCuff, generateGusset, generateHood, generateKangarooPocket, generatePeterPanCollar, generatePlacket } from './details'

export type GeneratorKind =
  | 'flounce'
  | 'circleSkirt'
  | 'biasStrip'
  | 'waistband'
  | 'sleeve'
  | 'pocket'
  | 'patchPocket'
  | 'cuff'
  | 'placket'
  | 'collar'
  | 'gusset'
  | 'beltLoops'
  | 'kangarooPocket'
  | 'hood'

export type Values = Record<string, number | string>

export interface Field {
  key: string
  label: string
  hint?: string
  kind: 'length' | 'angle' | 'count' | 'choice'
  minMm?: number
  options?: { value: string; label: string }[]
}

export interface ShapeSpec {
  kind: GeneratorKind
  label: string
  description: string
  fields: Field[]
  defaults: Values
  /** How many to cut by default; 0 = the shape decides (e.g. circle skirt panels). */
  cut: number
  /** Values for the small picture when the real proportions are too thin to see. */
  thumb?: Values
  build: (v: Values, name: string) => PatternPiece
}

export const num = (v: Values, k: string) => Number(v[k]) || 0
const SEAM: Field = { key: 'seam', label: 'Seam allowance', kind: 'length', hint: 'Added around the outline; 0 for none.' }

export const SHAPES: ShapeSpec[] = [
  {
    kind: 'circleSkirt',
    label: 'Circle skirt',
    description: 'A skirt cut from a circle: it hangs in soft folds with no darts. Pick how full you want it.',
    fields: [
      { key: 'waist', label: 'Waist', kind: 'length', minMm: 100, hint: 'Around your natural waist. The waist opening is cut to this.' },
      { key: 'length', label: 'Skirt length', kind: 'length', minMm: 50, hint: 'From the waist down to the hem.' },
      {
        key: 'fullness',
        label: 'Fullness',
        kind: 'choice',
        options: [
          { value: 'quarter', label: '¼ circle' },
          { value: 'half', label: '½ circle' },
          { value: 'three-quarter', label: '¾ circle' },
          { value: 'full', label: 'Full circle' },
        ],
        hint: 'A full circle twirls; a quarter circle is a gentle A-line.',
      },
      SEAM,
    ],
    defaults: { waist: 740, length: 550, fullness: 'half', seam: 15 },
    cut: 0,
    build: (v, name) =>
      generateCircleSkirt({
        waistMm: num(v, 'waist'),
        lengthMm: num(v, 'length'),
        fullness: v.fullness as CircleSkirtFullness,
        seamAllowanceMm: num(v, 'seam'),
        name,
      }),
  },
  {
    kind: 'flounce',
    label: 'Flounce',
    description: 'A curved ruffle that ripples when its inner edge is sewn straight: for hems, sleeves and necklines.',
    fields: [
      { key: 'inner', label: 'Inner radius', kind: 'length', minMm: 5, hint: 'Smaller = more ripples. The inner edge is sewn to the garment.' },
      { key: 'outer', label: 'Outer radius', kind: 'length', minMm: 10, hint: 'Inner radius + the flounce depth.' },
      { key: 'sweep', label: 'Sweep angle', kind: 'angle', hint: '360° is a full ring; 180° a half ring.' },
      SEAM,
    ],
    defaults: { inner: 100, outer: 180, sweep: 180, seam: 10 },
    cut: 2,
    build: (v, name) =>
      generateFlounce({
        innerRadius: num(v, 'inner'),
        outerRadius: Math.max(num(v, 'outer'), num(v, 'inner') + 5),
        sweepAngleDeg: Math.max(1, Math.min(360, num(v, 'sweep'))),
        seamAllowanceMm: num(v, 'seam'),
        name,
      }),
  },
  {
    kind: 'waistband',
    label: 'Waistband',
    description: 'A straight band, folded in half lengthwise. Length = your waist + overlap for the closure.',
    fields: [
      { key: 'length', label: 'Length', kind: 'length', minMm: 50, hint: 'Waist measurement plus 3–4 cm for the button overlap.' },
      { key: 'width', label: 'Width (unfolded)', kind: 'length', minMm: 10, hint: 'Twice the finished width.' },
      SEAM,
    ],
    defaults: { length: 780, width: 80, seam: 15 },
    cut: 1,
    thumb: { length: 240, width: 80 },
    build: (v, name) => generateWaistband({ lengthMm: num(v, 'length'), widthMm: num(v, 'width'), seamAllowanceMm: num(v, 'seam'), name }),
  },
  {
    kind: 'biasStrip',
    label: 'Bias strip',
    description: 'A strip cut at 45° for binding necklines, armholes and curved edges.',
    fields: [
      { key: 'length', label: 'Length', kind: 'length', minMm: 50, hint: 'The edge you are binding, plus 5 cm.' },
      { key: 'width', label: 'Width', kind: 'length', minMm: 10, hint: '4× the finished binding width for double-fold binding.' },
      SEAM,
    ],
    defaults: { length: 600, width: 40, seam: 0 },
    cut: 1,
    thumb: { length: 200, width: 70 },
    build: (v, name) => generateBiasStrip({ lengthMm: num(v, 'length'), widthMm: num(v, 'width'), seamAllowanceMm: num(v, 'seam'), name }),
  },
  {
    kind: 'sleeve',
    label: 'Simple sleeve',
    description: 'A straight tapered sleeve for loose tops and dropped shoulders. For a fitted sleeve, draft a bodice with sleeve.',
    fields: [
      { key: 'top', label: 'Width at the top', kind: 'length', minMm: 50, hint: 'Around the upper arm plus 5–10 cm ease.' },
      { key: 'bottom', label: 'Width at the cuff', kind: 'length', minMm: 50, hint: 'Around the wrist plus ease, or the cuff length.' },
      { key: 'length', label: 'Length', kind: 'length', minMm: 50, hint: 'Shoulder to wrist (or to where it should end).' },
      SEAM,
    ],
    defaults: { top: 400, bottom: 240, length: 580, seam: 15 },
    cut: 2,
    build: (v, name) =>
      generateSleeve({ topWidthMm: num(v, 'top'), bottomWidthMm: num(v, 'bottom'), lengthMm: num(v, 'length'), seamAllowanceMm: num(v, 'seam'), name }),
  },
  {
    kind: 'patchPocket',
    label: 'Patch pocket',
    description: 'A pocket sewn on the outside, with rounded corners and a fold-over at the top.',
    fields: [
      { key: 'width', label: 'Width', kind: 'length', minMm: 30, hint: 'Finished width. A hand needs about 14–17 cm.' },
      { key: 'depth', label: 'Depth', kind: 'length', minMm: 30, hint: 'Finished depth, from the fold to the bottom.' },
      { key: 'corner', label: 'Corner rounding', kind: 'length', hint: '0 for square corners.' },
      { key: 'hem', label: 'Fold-over at the top', kind: 'length', hint: 'Turned to the inside along the fold line; 2.5–4 cm.' },
      SEAM,
    ],
    defaults: { width: 150, depth: 170, corner: 30, hem: 30, seam: 10 },
    cut: 2,
    build: (v, name) =>
      generatePatchPocket({ widthMm: num(v, 'width'), depthMm: num(v, 'depth'), cornerMm: num(v, 'corner'), hemMm: num(v, 'hem'), seamAllowanceMm: num(v, 'seam'), name }),
  },
  {
    kind: 'pocket',
    label: 'In-seam pocket',
    description: 'A pocket bag hidden in the side seam. Its straight edge is sewn into the seam between the notches: that gap is the hand opening.',
    fields: [
      { key: 'width', label: 'Bag width', kind: 'length', minMm: 60 },
      { key: 'height', label: 'Bag height', kind: 'length', minMm: 80 },
      { key: 'opening', label: 'Hand opening', kind: 'length', minMm: 20, hint: 'Along the side seam; 15–17 cm fits most hands.' },
      { key: 'top', label: 'Opening starts', kind: 'length', hint: 'Below the top of the bag (put the bag top about 2 cm below the waist).' },
      SEAM,
    ],
    defaults: { width: 180, height: 260, opening: 160, top: 30, seam: 10 },
    cut: 4,
    build: (v, name) =>
      generateInSeamPocketBag({
        widthMm: num(v, 'width'),
        heightMm: num(v, 'height'),
        openingMm: num(v, 'opening'),
        openingFromTopMm: num(v, 'top'),
        seamAllowanceMm: num(v, 'seam'),
        name,
      }),
  },
  {
    kind: 'cuff',
    label: 'Cuff',
    description: 'A shirt cuff, folded in half lengthwise and interfaced, with the buttonhole marked.',
    fields: [
      { key: 'wrist', label: 'Around the wrist', kind: 'length', minMm: 100, hint: 'Wrist plus 2–3 cm ease.' },
      { key: 'overlap', label: 'Button overlap', kind: 'length', hint: '2–3 cm.' },
      { key: 'width', label: 'Finished width', kind: 'length', minMm: 15 },
      SEAM,
    ],
    defaults: { wrist: 200, overlap: 25, width: 60, seam: 10 },
    cut: 2,
    build: (v) => generateCuff({ wristMm: num(v, 'wrist'), overlapMm: num(v, 'overlap'), finishedWidthMm: num(v, 'width'), seamMm: num(v, 'seam') }),
  },
  {
    kind: 'placket',
    label: 'Button placket',
    description: 'A separate front band for buttons and buttonholes, folded in half and interfaced, buttonholes marked.',
    fields: [
      { key: 'length', label: 'Length', kind: 'length', minMm: 50, hint: 'The opening it finishes, neckline to hem.' },
      { key: 'width', label: 'Finished width', kind: 'length', minMm: 15, hint: '2.5–3.5 cm.' },
      { key: 'buttons', label: 'Buttons', kind: 'count' },
      SEAM,
    ],
    defaults: { length: 600, width: 30, buttons: 6, seam: 10 },
    cut: 1,
    build: (v) => generatePlacket({ lengthMm: num(v, 'length'), finishedWidthMm: num(v, 'width'), buttons: num(v, 'buttons'), seamMm: num(v, 'seam') }),
  },
  {
    kind: 'collar',
    label: 'Peter Pan collar',
    description: 'A flat, rounded collar. Its sewn edge is as long as half the neckline; cut on the fold at the centre back.',
    fields: [
      { key: 'neck', label: 'Neckline', kind: 'length', minMm: 200, hint: 'The whole neckline of the garment (front + back).' },
      { key: 'width', label: 'Collar width', kind: 'length', minMm: 20, hint: '5–8 cm.' },
      SEAM,
    ],
    defaults: { neck: 420, width: 65, seam: 10 },
    cut: 4,
    build: (v) => generatePeterPanCollar({ neckMm: num(v, 'neck'), widthMm: num(v, 'width'), seamMm: num(v, 'seam') }),
  },
  {
    kind: 'gusset',
    label: 'Underarm gusset',
    description: 'A diamond set into the underarm of a kimono or cut-on sleeve, so the arm can lift.',
    fields: [
      { key: 'length', label: 'Length', kind: 'length', minMm: 40 },
      { key: 'width', label: 'Width', kind: 'length', minMm: 30 },
      SEAM,
    ],
    defaults: { length: 120, width: 80, seam: 10 },
    cut: 2,
    build: (v) => generateGusset({ lengthMm: num(v, 'length'), widthMm: num(v, 'width'), seamMm: num(v, 'seam') }),
  },
  {
    kind: 'beltLoops',
    label: 'Belt loops',
    description: 'One strip, edges folded to the middle and folded again, stitched, then cut into loops.',
    fields: [
      { key: 'loops', label: 'Loops', kind: 'count' },
      { key: 'loop', label: 'Each loop', kind: 'length', minMm: 40, hint: 'Belt width plus 3–4 cm.' },
      { key: 'width', label: 'Finished width', kind: 'length', minMm: 6, hint: '1 cm.' },
    ],
    defaults: { loops: 5, loop: 90, width: 10 },
    cut: 1,
    build: (v) => generateBeltLoops({ loops: num(v, 'loops'), loopLengthMm: num(v, 'loop'), finishedWidthMm: num(v, 'width') }),
  },
  {
    kind: 'kangarooPocket',
    label: 'Kangaroo pocket',
    description: 'The front pocket of a hoodie: cut on the fold, hand openings on both sides.',
    fields: [
      { key: 'width', label: 'Width', kind: 'length', minMm: 160, hint: 'Across the front at the bottom, about two thirds of it.' },
      { key: 'height', label: 'Height', kind: 'length', minMm: 80 },
      SEAM,
    ],
    defaults: { width: 340, height: 200, seam: 10 },
    cut: 1,
    build: (v) => generateKangarooPocket({ halfWidthMm: num(v, 'width') / 2, heightMm: num(v, 'height'), seamMm: num(v, 'seam') }),
  },
  {
    kind: 'hood',
    label: 'Hood',
    description: 'A two-piece hood with a centre seam. Its neck edge is half the neckline it is sewn to.',
    fields: [
      { key: 'neck', label: 'Neckline', kind: 'length', minMm: 300, hint: 'The whole neckline of the garment.' },
      { key: 'height', label: 'Height', kind: 'length', minMm: 200, hint: 'Base of the neck over the head to the crown: 33–37 cm.' },
      { key: 'depth', label: 'Depth', kind: 'length', minMm: 200, hint: 'Face to the back of the head: 24–28 cm.' },
      SEAM,
    ],
    defaults: { neck: 520, height: 350, depth: 260, seam: 10 },
    cut: 2,
    build: (v) => generateHood({ halfNecklineMm: num(v, 'neck') / 2, heightMm: num(v, 'height'), depthMm: num(v, 'depth'), seamMm: num(v, 'seam') }),
  },
]

/** Generators make bare outlines; add what a sewist needs to cut: grainline, cut count, typed allowance. */
export function finish(piece: PatternPiece, cut: number, seamMm: number): PatternPiece {
  const b = getBounds(piece)
  const h = b.maxY - b.minY
  // Centre the grainline on the roomiest part of the piece (not across a waist hole).
  const c = interiorLabelPoint(piece)
  const half = h * 0.2
  return {
    ...piece,
    cutCount: cut,
    seamAllowance: piece.seamAllowance ?? (seamMm > 0 ? { defaultMm: seamMm, perSegment: {} } : undefined),
    grainLine: piece.grainLine ?? { from: { x: c.x, y: c.y - half }, to: { x: c.x, y: c.y + half } },
  }
}

