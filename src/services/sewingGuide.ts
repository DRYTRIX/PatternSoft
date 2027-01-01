/**
 * "How to sew it" for a pattern drafted from measurements: what to buy (fabric for the common
 * widths, lining, rib, interfacing and notions), suggested fabrics, and the sewing steps in
 * order. The steps follow the garment and the details chosen (zip, pockets, lining, fly…), the
 * way the instruction sheet of a bought pattern does.
 */
import type { DraftSource, PatternPiece } from '../types/visual'
import { resolvedExtras, type ExtraId } from './blocks/accessories'
import { commonFabricWidths, estimateFabricLengthMm, estimateInterfacingMm, formatFabricLength } from './layout/cutting'
import { getBounds } from './visualEngine'
import { decimal, t } from '../i18n'

export type GuideUnits = 'mm' | 'cm' | 'in'

export interface GuideStep {
  title: string
  text: string
}

export interface GuideFabric {
  /** "Main fabric", "Lining", "Rib knit". */
  label: string
  /** Length to buy per common width; null = a piece is wider than that folded fabric. */
  lengths: { widthLabel: string; lengthMm: number | null }[]
}

export interface SewingGuide {
  suggestedFabrics: string
  fabrics: GuideFabric[]
  /** Fusible interfacing to buy (90 cm wide), or null when nothing is interfaced. */
  interfacingMm: number | null
  /** Everything else to buy, one line each, already worded. */
  notions: string[]
  steps: GuideStep[]
}

type Family =
  | 'skirt'
  | 'skirt-elastic'
  | 'skirt-wrap'
  | 'knit-top'
  | 'sweatshirt'
  | 'tank'
  | 'kimono'
  | 'shirt'
  | 'woven-top'
  | 'dress'
  | 'trousers'
  | 'pull-on'
  | 'leggings'

const FAMILY: Record<string, Family> = {
  'skirt-straight': 'skirt',
  'skirt-aline': 'skirt',
  'skirt-gathered': 'skirt',
  'skirt-circle': 'skirt',
  'skirt-circle-full': 'skirt',
  'skirt-gored': 'skirt',
  'skirt-elastic': 'skirt-elastic',
  'skirt-wrap': 'skirt-wrap',
  tee: 'knit-top',
  'tee-long': 'knit-top',
  'raglan-tee': 'knit-top',
  'dress-tee': 'knit-top',
  sweatshirt: 'sweatshirt',
  hoodie: 'sweatshirt',
  'raglan-sweatshirt': 'sweatshirt',
  tank: 'tank',
  'kimono-top': 'kimono',
  shirt: 'shirt',
  top: 'woven-top',
  'top-sleeve': 'woven-top',
  bodice: 'woven-top',
  'bodice-sleeve': 'woven-top',
  'dress-shift': 'woven-top',
  dress: 'dress',
  'dress-gathered': 'dress',
  'dress-swing': 'dress',
  trousers: 'trousers',
  'trousers-pull-on': 'pull-on',
  shorts: 'pull-on',
  leggings: 'leggings',
}

/** True when there is a guide for this garment. */
export function hasSewingGuide(blockId: string | undefined): boolean {
  return Boolean(blockId && FAMILY[blockId])
}

const ZIP_LENGTHS_CM = [18, 20, 22, 25, 30, 35, 40, 45, 50, 55, 60]

function zipLabel(mm: number, units: GuideUnits): string {
  return units === 'in' ? `${Math.round(mm / 25.4)} in` : `${Math.round(mm / 10)} cm`
}

/** The longest standard zip that still fits in `mm`. */
function standardZipMm(mm: number): number {
  const fits = ZIP_LENGTHS_CM.filter((c) => c * 10 <= mm)
  return (fits.length ? fits[fits.length - 1] : ZIP_LENGTHS_CM[0]) * 10
}

function widthLabel(mm: number, units: GuideUnits): string {
  if (units === 'in') return mm >= 25 ? '1 in' : mm >= 19 ? '¾ in' : '½ in'
  return `${decimal(mm / 10)} cm`
}

/** Bias binding and elastic are sold by the half metre (or half yard): rounded up. */
function shopLength(mm: number, units: GuideUnits): string {
  const step = units === 'in' ? 457.2 : 500
  return formatFabricLength(Math.ceil((mm * 1.1) / step) * step, units)
}

const isLining = (p: PatternPiece) => p.group === 'Lining' || /\blining$/i.test(p.name ?? '')
const isRib = (p: PatternPiece) => /^(cuff|hem band|neckband)/i.test((p.name ?? '').trim())

function fabricLengths(pieces: PatternPiece[], units: GuideUnits, widths = commonFabricWidths(units), folded = true) {
  return widths.map((w) => ({ widthLabel: w.label, lengthMm: estimateFabricLengthMm(pieces, w.mm, { folded }) }))
}

/** Widths a home sewist compares: the two the printout uses plus 140 cm (55″). */
function guideWidths(units: GuideUnits): { mm: number; label: string }[] {
  const two = commonFabricWidths(units)
  const mid = units === 'in' ? { mm: 1397, label: '55″' } : { mm: 1400, label: t('140 cm') }
  return [two[0], mid, ...two.slice(1)]
}

function suggested(family: Family, blockId: string): string {
  if (blockId === 'skirt-circle' || blockId === 'skirt-circle-full' || blockId === 'dress-swing')
    return t('Fabrics that drape: viscose (rayon), crepe, cotton lawn or lightweight linen.')
  if (blockId === 'skirt-gathered' || blockId === 'dress-gathered')
    return t('Light fabrics that gather softly: cotton lawn, voile, viscose or double gauze.')
  switch (family) {
    case 'skirt':
    case 'skirt-wrap':
      return t('Woven fabrics with some body: cotton twill, linen, chambray, light denim or wool crepe.')
    case 'skirt-elastic':
    case 'pull-on':
      return t('Woven fabrics that are soft at the waist: linen, viscose, chambray or cotton twill.')
    case 'knit-top':
      return t('Knit with at least 20% stretch across: cotton jersey, cotton-elastane or viscose jersey.')
    case 'sweatshirt':
      return t('Sweatshirt fleece or French terry, with rib knit for the cuffs, hem band and neckband.')
    case 'tank':
      return t('Light knits: cotton jersey, viscose jersey or rib knit.')
    case 'kimono':
      return t('Light wovens: cotton lawn, linen, viscose or double gauze.')
    case 'shirt':
      return t('Shirting: cotton poplin, oxford, chambray, linen or flannel.')
    case 'woven-top':
    case 'dress':
      return t('Woven fabrics with little or no stretch: cotton, linen, crepe or light wool.')
    case 'trousers':
      return t('Medium-weight wovens: cotton twill, gabardine, linen or wool suiting.')
    case 'leggings':
      return t('Four-way stretch knit with at least 50% stretch and good recovery, such as cotton-elastane or sports jersey.')
  }
}

function notionsFor(family: Family, blockId: string, on: Set<ExtraId>, m: Record<string, number>, pieces: PatternPiece[], units: GuideUnits): string[] {
  const out: string[] = []
  const knit = family === 'knit-top' || family === 'sweatshirt' || family === 'tank' || family === 'leggings'
  out.push(knit ? t('Matching thread, and a ballpoint or stretch needle') : t('Matching thread'))

  if (on.has('zip')) {
    const skirt = family === 'skirt'
    const mm = skirt ? 200 : family === 'dress' || blockId === 'dress-shift' ? 550 : standardZipMm((m.napeToWaist ?? 400) - 20)
    out.push(t('Invisible zip, {0}', zipLabel(mm, units)))
  }
  if (on.has('fly')) out.push(t('Trouser zip for the fly, {0}', zipLabel(180, units)))
  if (family === 'skirt' || family === 'trousers' || family === 'skirt-wrap') {
    if (family === 'trousers') out.push(t('A trouser hook or a button for the waistband'))
    else if (family === 'skirt' && on.has('zip')) out.push(t('A hook and eye or a small button for the waistband'))
  }

  const waist = m.waist ?? 700
  if (family === 'skirt-elastic' || family === 'pull-on') {
    out.push(t('Elastic, {0} wide: {1} (cut it to fit your waist snugly)', widthLabel(25, units), shopLength(waist * 0.9, units)))
  }
  if (family === 'leggings') {
    out.push(t('Elastic, {0} wide: {1} (cut it to fit your waist snugly)', widthLabel(25, units), shopLength(waist * 0.85, units)))
  }

  if (family === 'shirt') {
    const front = pieces.find((p) => /^front/i.test((p.name ?? '').trim()))
    const h = front ? getBounds(front).maxY - getBounds(front).minY : 700
    const frontButtons = Math.max(5, Math.round((h - 120) / 95) + 1) + (on.has('collarStand') ? 1 : 0)
    out.push(t('{0} shirt buttons for the front, about {1} across', frontButtons, units === 'in' ? '7/16 in' : '11 mm'))
    out.push(t('2 buttons for the cuffs'))
  }

  const neck = m.neck ?? 370
  const arm = m.upperArm ?? 280
  let bindingMm = 0
  if (family === 'tank') bindingMm = neck * 1.6 + 2 * arm * 1.6
  else if (family === 'kimono') bindingMm = neck * 1.4
  else if (family === 'woven-top') bindingMm = neck * 1.3 + (blockId === 'top' || blockId === 'bodice' || blockId === 'dress-shift' ? 2 * arm * 1.5 : 0)
  else if (family === 'dress') bindingMm = neck * 1.3
  if (bindingMm) out.push(t('Bias binding, {0} wide: {1}', widthLabel(12, units), shopLength(bindingMm, units)))

  if (on.has('pockets')) out.push(t('Pocket bags can be cut from the main fabric or from a lighter cotton'))
  return out
}

/** The sewing steps, in order, for the garment and the details that are on. */
function stepsFor(family: Family, blockId: string, on: Set<ExtraId>, interfaced: boolean): GuideStep[] {
  const s: GuideStep[] = []
  const add = (title: string, text: string) => s.push({ title, text })
  const knit = family === 'knit-top' || family === 'sweatshirt' || family === 'tank' || family === 'leggings'
  const darted = ['skirt-straight', 'skirt-aline', 'top', 'top-sleeve', 'bodice', 'bodice-sleeve', 'dress', 'dress-gathered', 'dress-swing', 'dress-shift', 'trousers', 'skirt-wrap'].includes(blockId)

  if (knit) {
    add(
      t('Prepare the fabric'),
      t('Wash and dry the fabric the way you will wash the garment. Cut every piece as the cutting list says, with the most stretch going around the body, and mark the notches. Sew with a ballpoint or stretch needle and a narrow zigzag, or an overlocker.')
    )
  } else {
    add(
      t('Prepare the fabric'),
      t('Wash and dry the fabric the way you will wash the garment, then press it. Cut every piece as the cutting list says and transfer the notches, darts and placement marks.')
    )
  }
  if (interfaced) add(t('Interface'), t('Fuse interfacing to the wrong side of the pieces the cutting list marks for it: waistband, collar, cuffs or button stands.'))
  if (!knit) add(t('Neaten the edges'), t('Zigzag or overlock the raw edges of the seams that will be pressed open, so they do not fray.'))
  if (darted) add(t('Sew the darts'), t('Sew each dart from the wide end to the point, tapering off the fold. Tie the threads at the point. Press waist darts toward the centre and bust darts downward.'))

  switch (family) {
    case 'skirt':
    case 'skirt-wrap': {
      if (blockId === 'skirt-gored' || blockId === 'skirt-circle-full')
        add(t('Join the panels'), t('Sew the panels together in order, matching the notches. Leave the centre back seam open if the skirt has a zip.'))
      if (on.has('patchPockets')) add(t('Sew the patch pockets'), t('Hem the top edge of each pocket, press the other edges under along the seam line, and topstitch the pockets where they are marked.'))
      if (on.has('pockets')) add(t('Sew the in-seam pockets'), t('Sew a pocket bag to each side edge of the front and back between the notches. Press the bags outward. They are sewn closed with the side seams.'))
      if (blockId === 'skirt-wrap') {
        add(t('Sew the side seams'), t('Right sides together, sew the fronts to the back at the sides, matching the notches. Leave a gap in the right side seam at the waist for the tie to pass through. Press the seams open.'))
        add(t('Hem the front edges'), t('Fold the front edge of each front under twice and stitch.'))
        add(t('Make the ties'), t('Fold each tie in half lengthwise, right sides together, sew the long edge and one end, turn and press.'))
        add(t('Attach the waistband and ties'), t('Sew a tie to each end of the waistband. Sew the waistband to the top edge, right sides together, fold it to the inside and stitch it down from the outside.'))
      } else {
        const paneled = blockId === 'skirt-gored' || blockId === 'skirt-circle-full'
        if (!paneled) add(t('Sew the side seams'), on.has('pockets') ? t('Right sides together, sew each side seam from the waist to the hem, pivoting around the pocket bags. Press the seams open and the pockets toward the front.') : t('Right sides together, sew the side seams, matching the notches. Press the seams open.'))
        if (blockId === 'skirt-gathered')
          add(t('Gather the top edge'), t('Sew two rows of long stitches along the top edge, inside the seam allowance. Pull the bobbin threads until the skirt fits the waistband, and spread the gathers evenly.'))
        if (on.has('zip')) add(t('Sew the zip'), t('Sew the invisible zip into the centre back seam, with the zip stop at the notch. Close the rest of the seam below the zip.'))
        else if (blockId !== 'skirt-gored' && blockId !== 'skirt-circle-full') add(t('Sew the centre back seam'), t('Sew the centre back seam and press it open.'))
        if (on.has('lining'))
          add(t('Make the lining'), t('Sew the lining the same way, leaving the seam open above the zip stop. Put it inside the skirt, wrong sides together, baste the top edges together and slipstitch the lining to the zip tape.'))
        add(t('Attach the waistband'), t('Sew the waistband to the top edge, right sides together, matching the centre and side notches. Fold it in half, sew the ends, turn them, and stitch in the ditch from the outside to close it. Add a hook and eye or a button and buttonhole.'))
      }
      if (blockId === 'skirt-circle' || blockId === 'skirt-circle-full')
        add(t('Hem'), t('Let the skirt hang for a day so the bias can drop. Level the hem, then fold it under twice in a narrow hem and stitch.'))
      else add(t('Hem'), t('Press the hem allowance up, fold the raw edge under and stitch, or slipstitch by hand.'))
      break
    }
    case 'skirt-elastic':
      if (on.has('patchPockets')) add(t('Sew the patch pockets'), t('Hem the top edge of each pocket, press the other edges under along the seam line, and topstitch the pockets where they are marked.'))
      if (on.has('pockets')) add(t('Sew the in-seam pockets'), t('Sew a pocket bag to each side edge of the front and back between the notches. Press the bags outward. They are sewn closed with the side seams.'))
      add(t('Sew the side seams'), t('Right sides together, sew the side seams, matching the notches. Press the seams open.'))
      add(t('Make the elastic casing'), t('Fold the top edge down twice to make a casing a little wider than the elastic, and stitch it, leaving a gap of 5 cm. Thread the elastic through, try the skirt on, overlap the ends and sew them together, then close the gap.'))
      add(t('Hem'), t('Press the hem allowance up, fold the raw edge under and stitch, or slipstitch by hand.'))
      break
    case 'knit-top':
    case 'sweatshirt':
    case 'tank': {
      const raglan = blockId.startsWith('raglan')
      if (on.has('kangaroo')) add(t('Sew the kangaroo pocket'), t('Fold and stitch the hand openings, press the other edges under, and topstitch the pocket to the front where it is marked.'))
      if (raglan) add(t('Sew the raglan seams'), t('Sew the front edge of each sleeve to the front and the back edge to the back, matching the notches.'))
      else add(t('Sew the shoulder seams'), t('Right sides together, sew the front to the back at the shoulders. On a very stretchy knit, sew clear elastic or tape into the seams so they keep their length.'))
      if (family === 'tank') {
        add(t('Bind the neckline and armholes'), t('Sew binding strips to the neckline and armholes, stretching them slightly around the curves. Fold them to the inside and topstitch.'))
      } else if (blockId === 'hoodie') {
        add(t('Sew the hood'), t('Sew the two hood pieces together along the centre seam. Fold the front edge under and topstitch, then sew the hood to the neckline, matching the centre back and the centre front.'))
      } else {
        add(t('Attach the neckband'), t('Sew the neckband into a loop and fold it in half lengthwise. Pin it to the neckline in quarters and stretch it evenly as you sew. Press the seam toward the body and topstitch if you like.'))
      }
      if (!raglan && family !== 'tank')
        add(t('Sew in the sleeves'), t('With the side seams still open, pin each sleeve into its armhole, the notch at the top of the cap on the shoulder seam, and sew.'))
      if (family === 'tank') add(t('Sew the side seams'), t('Right sides together, sew the side seams, matching the notches. Press the seams open.'))
      else if (on.has('pockets')) add(t('Sew the in-seam pockets'), t('Sew a pocket bag to each side edge of the front and back between the notches. Press the bags outward. They are sewn closed with the side seams.'))
      if (family !== 'tank') add(t('Sew the side and sleeve seams'), t('Sew from the hem up the side and along the underarm to the wrist in one seam, matching the underarm seams.'))
      if (family === 'sweatshirt') {
        add(t('Attach the cuffs'), t('Sew each cuff into a loop, fold it in half and stretch it to fit the sleeve end. Sew it on with the seam at the underarm.'))
        add(t('Attach the hem band'), t('Sew the hem band pieces into a loop, fold it in half and stretch it evenly to fit the hem, matching the side seams.'))
      } else if (family === 'tank') {
        add(t('Hem'), t('Turn the hem up and stitch it with a twin needle or a narrow zigzag, so it can still stretch.'))
      } else {
        add(t('Hem'), t('Turn the hems of the body and sleeves up and stitch them with a twin needle or a narrow zigzag, so they can still stretch.'))
      }
      break
    }
    case 'kimono':
      add(t('Sew the shoulder seams'), t('Right sides together, sew the front to the back along the shoulders and the top of the sleeves. Press the seams open.'))
      add(t('Finish the neckline'), t('Sew bias binding or a bias facing to the neckline, understitch it, turn it to the inside and topstitch.'))
      add(t('Sew the side seams'), t('Sew the side and underarm seams in one go. Clip the seam allowance at the underarm curve so it lies flat.'))
      add(t('Hem'), t('Fold the hems of the body and sleeves under twice and stitch.'))
      break
    case 'shirt':
      if (on.has('chestPocket')) add(t('Sew the chest pocket'), t('Hem the top of the pocket, press the other edges under, and topstitch it to the left front where it is marked.'))
      add(t('Fold the button stands'), t('Fold and press the button stands on both fronts along the marked lines, and stitch them down.'))
      add(t('Sew the shoulder seams'), t('Right sides together, sew the fronts to the back at the shoulders. Press the seams toward the back and topstitch.'))
      if (on.has('collarStand'))
        add(t('Make the collar and stand'), t('Sew the collar layers together along the outer edge, trim, turn and topstitch. Put the collar between the two stand pieces and sew around the top, then turn. Sew one stand layer to the neckline and close the other over it by stitching from the outside.'))
      else
        add(t('Make the collar'), t('Sew the two collar layers together along the outer edges, trim the corners, turn and press. Sew the collar to the neckline between the centre front marks, then fold the inner layer over the seam and stitch it down.'))
      if (on.has('placket')) add(t('Sew the sleeve plackets'), t('Cut the slit at the back of each sleeve, bind it with the placket strip, and stitch across the top.'))
      add(t('Sew in the sleeves'), t('With the side seams still open, pin each sleeve into its armhole, the notch at the top of the cap on the shoulder seam, and sew. Overlock or flat-fell the seam.'))
      add(t('Sew the side and sleeve seams'), t('Sew from the hem up the side and along the underarm to the wrist in one seam, matching the underarm seams.'))
      add(t('Attach the cuffs'), t('Sew the ends of each cuff, turn and press. Sew it to the sleeve end, folding the extra width into a pleat, then fold the inside over the seam and stitch it down.'))
      add(t('Hem'), t('Fold the hem under twice in a narrow hem and stitch.'))
      add(t('Buttons and buttonholes'), t('Mark the buttonholes on the right front (the left front on menswear), sew them, and sew the buttons on to match. Add one to each cuff.'))
      break
    case 'woven-top':
    case 'dress': {
      const sleeved = blockId === 'top-sleeve' || blockId === 'bodice-sleeve' || family === 'dress'
      add(t('Sew the shoulder seams'), t('Right sides together, sew the front to the back at the shoulders. Press the seams open.'))
      if (family === 'dress') {
        add(t('Sew the bodice side seams'), t('Sew the bodice side seams and press them open.'))
        if (on.has('pockets')) add(t('Sew the skirt side seams'), t('Sew a pocket bag to each side edge between the notches, then sew the skirt side seams, pivoting around the bags. Press the seams open and the pockets toward the front.'))
        else add(t('Sew the skirt side seams'), t('Sew the skirt side seams and press them open.'))
        if (blockId === 'dress-gathered') add(t('Gather the skirt'), t('Sew two rows of long stitches along the top edge of the skirt, inside the seam allowance, and pull the bobbin threads until the skirt matches the bodice waist.'))
        add(t('Join the bodice and skirt'), t('Right sides together, sew the skirt to the bodice at the waist, matching the side seams, the centre front and the darts. Press the seam toward the bodice.'))
      } else {
        if (blockId === 'dress-shift' && on.has('pockets')) add(t('Sew the in-seam pockets'), t('Sew a pocket bag to each side edge of the front and back between the notches. Press the bags outward. They are sewn closed with the side seams.'))
        add(t('Sew the side seams'), t('Right sides together, sew the side seams, matching the notches. Press the seams open.'))
      }
      if (on.has('zip')) add(t('Sew the zip'), t('Sew the invisible zip into the centre back seam, with the zip stop at the notch. Close the rest of the seam below the zip.'))
      else add(t('Sew the centre back seam'), t('Sew the centre back seam and press it open.'))
      if (on.has('lining')) add(t('Make the lining'), t('Sew the lining the same way, leaving the seam open above the zip stop. Put it inside, wrong sides together, baste it along the neckline and armholes, and slipstitch it to the zip tape.'))
      add(t('Finish the neckline'), t('Sew bias binding or a bias facing to the neckline, understitch it, turn it to the inside and topstitch.'))
      if (sleeved)
        add(t('Set in the sleeves'), t('Sew two rows of ease stitches across each sleeve cap and sew the underarm seam. Pin the sleeve into the armhole, matching the underarm seams, the notches and the top of the cap to the shoulder seam. Spread the ease, then sew.'))
      else add(t('Finish the armholes'), t('Finish the armholes with bias binding the same way as the neckline.'))
      add(t('Hem'), sleeved ? t('Press the hems of the body and sleeves up, fold the raw edge under and stitch, or slipstitch by hand.') : t('Press the hem allowance up, fold the raw edge under and stitch, or slipstitch by hand.'))
      break
    }
    case 'trousers':
      if (on.has('weltPockets')) add(t('Sew the welt pockets'), t('On each back, place the welt and the pocket bag on the marked opening and sew. Cut the opening into the corners, turn everything through, and stitch across the ends of the opening.'))
      if (on.has('pockets')) add(t('Sew the in-seam pockets'), t('Sew a pocket bag to each side edge of the front and back between the notches. Press the bags outward. They are sewn closed with the side seams.'))
      add(t('Sew the side seams'), t('Right sides together, sew each front to its back at the side, matching the notches. Press the seams open.'))
      add(t('Sew the inside leg seams'), t('Sew each leg from the hem to the crotch, matching the knee notches. Press the seams open.'))
      if (on.has('fly'))
        add(t('Sew the crotch seam and the fly'), t('Turn one leg right side out and put it inside the other. Sew the crotch seam from the fly notch round to the back waist, twice in the curve. Sew the zip to the left fly extension, fold the right one under, topstitch along the marked line, and sew the fly shield behind the zip.'))
      else add(t('Sew the crotch seam'), t('Turn one leg right side out and put it inside the other. Sew the crotch seam from the front waist round to the back waist, twice in the curve.'))
      if (on.has('beltLoops')) add(t('Sew the belt loops'), t('Fold and stitch the loop strip, cut it into five loops, and baste them to the waist: one at the centre back, one at each side and one at each front.'))
      add(t('Attach the waistband'), t('Sew the waistband to the top edge, right sides together, matching the centre and side notches. Fold it in half, sew the ends, turn them, and stitch in the ditch from the outside to close it. Add the hook or a button and buttonhole.'))
      add(t('Hem'), t('Try the trousers on, press the hems up and stitch them by hand or machine.'))
      break
    case 'pull-on':
      if (on.has('weltPockets')) add(t('Sew the welt pockets'), t('On each back, place the welt and the pocket bag on the marked opening and sew. Cut the opening into the corners, turn everything through, and stitch across the ends of the opening.'))
      if (on.has('pockets')) add(t('Sew the in-seam pockets'), t('Sew a pocket bag to each side edge of the front and back between the notches. Press the bags outward. They are sewn closed with the side seams.'))
      add(t('Sew the side seams'), t('Right sides together, sew each front to its back at the side, matching the notches. Press the seams open.'))
      add(t('Sew the inside leg seams'), t('Sew each leg from the hem to the crotch, matching the knee notches. Press the seams open.'))
      add(t('Sew the crotch seam'), t('Turn one leg right side out and put it inside the other. Sew the crotch seam from the front waist round to the back waist, twice in the curve.'))
      add(t('Make the elastic casing'), t('Fold the top edge down twice to make a casing a little wider than the elastic, and stitch it, leaving a gap of 5 cm. Thread the elastic through, try the garment on, overlap the ends and sew them together, then close the gap.'))
      add(t('Hem'), t('Try them on, press the hems up, fold the raw edge under and stitch.'))
      break
    case 'leggings':
      add(t('Sew the side seams'), t('Right sides together, sew each front to its back at the side, matching the notches.'))
      add(t('Sew the inside leg seams'), t('Sew each leg from the hem to the crotch, matching the knee notches.'))
      add(t('Sew the crotch seam'), t('Turn one leg right side out and put it inside the other. Sew the crotch seam from the front waist round to the back waist, twice in the curve.'))
      add(t('Attach the waist elastic'), t('Sew the elastic into a loop that fits your waist snugly. Stretch it evenly as you zigzag it to the inside of the waist edge, then fold it down once and topstitch with a zigzag or twin needle.'))
      add(t('Hem'), t('Turn the hems up and stitch them with a twin needle or a narrow zigzag, so they can still stretch.'))
      break
  }
  add(t('Press'), t('Give the finished garment a final press, with a pressing cloth on delicate fabrics.'))
  return s
}

/**
 * The guide for a pattern drafted from measurements, or null when the pattern was not drafted
 * (or the garment has no guide). `pieces` are the pattern's pieces as they are now, so fabric
 * amounts follow lengthened hems and added pieces.
 */
export function sewingGuide(source: DraftSource | undefined, baseSize: string, pieces: PatternPiece[], units: GuideUnits): SewingGuide | null {
  if (!source || !hasSewingGuide(source.blockId)) return null
  const family = FAMILY[source.blockId]
  const on = resolvedExtras(source.blockId, source.options.extras as Partial<Record<ExtraId, boolean>>)
  const m = source.measurementsBySize[baseSize] ?? Object.values(source.measurementsBySize)[0] ?? {}
  const closed = pieces.filter((p) => p.closed && p.points.length >= 3)
  const rib = family === 'sweatshirt' ? closed.filter(isRib) : []
  const lining = closed.filter(isLining)
  const main = closed.filter((p) => !rib.includes(p) && !lining.includes(p))
  const widths = guideWidths(units)
  const fabrics: GuideFabric[] = [{ label: t('Main fabric'), lengths: fabricLengths(main, units, widths) }]
  if (lining.length) fabrics.push({ label: t('Lining'), lengths: fabricLengths(lining, units, commonFabricWidths(units)) })
  if (rib.length) {
    const ribWidth = units === 'in' ? { mm: 1016, label: t('40″ rib (a tube opened out)') } : { mm: 1000, label: t('100 cm rib (a tube opened out)') }
    fabrics.push({ label: t('Rib knit'), lengths: fabricLengths(rib, units, [ribWidth], false) })
  }
  const interfacingMm = estimateInterfacingMm(main)
  return {
    suggestedFabrics: suggested(family, source.blockId),
    fabrics,
    interfacingMm,
    notions: notionsFor(family, source.blockId, on, m, closed, units),
    steps: stepsFor(family, source.blockId, on, interfacingMm != null),
  }
}

