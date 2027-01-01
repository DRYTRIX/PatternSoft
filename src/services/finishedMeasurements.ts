/**
 * The finished garment's measurements, measured on the drafted pieces (sewing lines, all the
 * pieces that go around the body, each as often as it is cut): how big the garment comes out,
 * and the ease against the body. The numbers a sewist checks before cutting, and compares with a
 * garment they like.
 */
import type { PatternPiece } from '../types/visual'
import { flattenPoints, getBounds } from './visualEngine'
import { foldEdgeOf } from './layout/cutting'
import { t } from '../i18n'

type XY = { x: number; y: number }

export type FinishedKey = 'bust' | 'hip' | 'length' | 'sleeve' | 'outseam'

export interface FinishedMeasurement {
  key: FinishedKey
  label: string
  finishedMm: number
  /** The body measurement it compares with; ease = finished − body. */
  bodyMm?: number
}

const TOPS = new Set([
  'tee', 'tee-long', 'tank', 'shirt', 'sweatshirt', 'hoodie', 'raglan-tee', 'raglan-sweatshirt', 'top', 'top-sleeve',
  'bodice', 'bodice-sleeve', 'dress', 'dress-gathered', 'dress-swing', 'dress-shift', 'dress-tee',
])
/** Garments whose hip is fitted (not gathered or flared from the waist, and not wrapped over). */
const FITTED_HIP = new Set(['skirt-straight', 'skirt-aline', 'skirt-gored', 'dress', 'dress-shift', 'dress-tee', 'trousers', 'trousers-pull-on', 'shorts', 'leggings'])
const BOTTOMS = new Set(['trousers', 'trousers-pull-on', 'shorts', 'leggings'])

const name = (p: PatternPiece) => (p.name ?? '').trim()
const isLiningOrDetail = (p: PatternPiece) => /\b(lining|pocket|band|cuff|collar|hood|tie|loops?|fly|placket|welt|facing)\b/i.test(name(p))
const isBodyPiece = (p: PatternPiece) => /(front|back|gore|side panel)$/i.test(name(p)) && !isLiningOrDetail(p)
const isBodice = (p: PatternPiece) => /^bodice /i.test(name(p))
const isSkirt = (p: PatternPiece) => /^skirt /i.test(name(p))
const isSleeve = (p: PatternPiece) => /^sleeve$/i.test(name(p))

/** How many times the piece goes around the body: a fold piece is cut double. */
function copies(p: PatternPiece): number {
  const cut = Math.max(1, Math.round(p.cutCount ?? 1))
  return p.cutOnFold ? cut * 2 : cut
}

/** Width of the outline at height y (the outermost crossings). */
function widthAt(poly: XY[], y: number): number {
  const xs: number[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
  }
  return xs.length >= 2 ? Math.max(...xs) - Math.min(...xs) : 0
}

function outline(p: PatternPiece): XY[] {
  return flattenPoints(p.points, true, 24)
}

/** The widest the pieces get (all of them together) between two depths below their tops. */
function girthBetween(pieces: PatternPiece[], fromMm: number, toMm: number): number {
  let total = 0
  for (const p of pieces) {
    const poly = outline(p)
    const top = getBounds(p).minY
    let widest = 0
    for (let d = fromMm; d <= toMm; d += 2) widest = Math.max(widest, widthAt(poly, top + d))
    total += widest * copies(p)
  }
  return total
}

/** The pieces together, at one depth below their tops. */
function girthAt(pieces: PatternPiece[], depthMm: number): number {
  return pieces.reduce((sum, p) => sum + widthAt(outline(p), getBounds(p).minY + depthMm) * copies(p), 0)
}

/**
 * Centre-front or centre-back length: the fold edge when there is one, else the longest straight
 * up-and-down edge (a centre seam), else the piece's height.
 */
function centreLength(p: PatternPiece): number {
  const fold = foldEdgeOf(p)
  if (fold) return Math.abs(fold.b.y - fold.a.y)
  let best = 0
  const pts = p.points
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const dy = Math.abs(b.y - a.y)
    if (Math.abs(b.x - a.x) < dy * 0.05) best = Math.max(best, dy)
  }
  const bounds = getBounds(p)
  return best > (bounds.maxY - bounds.minY) * 0.6 ? best : bounds.maxY - bounds.minY
}

export function finishedMeasurements(blockId: string, m: Record<string, number>, pieces: PatternPiece[]): FinishedMeasurement[] {
  const closed = pieces.filter((p) => p.closed && p.points.length >= 3)
  const body = closed.filter(isBodyPiece)
  const out: FinishedMeasurement[] = []
  if (!body.length) return out

  if (TOPS.has(blockId)) {
    // The chest is measured at the underarm, the widest the body gets below the shoulders.
    const upper = body.filter((p) => !isSkirt(p))
    const nape = m.napeToWaist ?? 410
    const chest = girthBetween(upper, 100, nape * 0.7)
    if (chest > 0) out.push({ key: 'bust', label: t('Bust'), finishedMm: chest, bodyMm: m.bust })
  }

  if (FITTED_HIP.has(blockId)) {
    const hipDepth = m.waistToHip ?? 200
    if (BOTTOMS.has(blockId) || blockId.startsWith('skirt')) {
      out.push({ key: 'hip', label: t('Hip'), finishedMm: girthAt(body, hipDepth), bodyMm: m.hip })
    } else if (blockId === 'dress') {
      out.push({ key: 'hip', label: t('Hip'), finishedMm: girthAt(body.filter(isSkirt), hipDepth), bodyMm: m.hip })
    } else {
      // One-piece dresses: the hip is a back waist length plus waist-to-hip below the top.
      out.push({ key: 'hip', label: t('Hip'), finishedMm: girthAt(body, (m.napeToWaist ?? 410) + hipDepth), bodyMm: m.hip })
    }
  }

  if (BOTTOMS.has(blockId)) {
    const front = body.find((p) => /front$/i.test(name(p)))
    if (front) {
      const b = getBounds(front)
      out.push({ key: 'outseam', label: t('Outside leg'), finishedMm: b.maxY - b.minY })
    }
  } else if (blockId.startsWith('skirt')) {
    const front = body.find((p) => /front$|gore$/i.test(name(p)))
    if (front) out.push({ key: 'length', label: t('Skirt length'), finishedMm: centreLength(front) })
  } else {
    const backs = body.filter((p) => /back$/i.test(name(p)))
    const bodiceBack = backs.find(isBodice)
    const skirtBack = backs.find(isSkirt)
    const length = bodiceBack && skirtBack ? centreLength(bodiceBack) + centreLength(skirtBack) : backs[0] ? centreLength(backs[0]) : 0
    if (length > 0) out.push({ key: 'length', label: t('Back length'), finishedMm: length })
  }

  const sleeve = closed.find(isSleeve)
  if (sleeve && !blockId.startsWith('raglan')) {
    const b = getBounds(sleeve)
    out.push({ key: 'sleeve', label: t('Sleeve length'), finishedMm: b.maxY - b.minY })
  }
  return out
}
