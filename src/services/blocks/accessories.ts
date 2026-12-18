/**
 * What turns a basic garment into one you would buy: pockets, zips, a fly front, belt loops.
 * Each is an option of the garment ("Details" when drafting) applied after the garment is
 * drafted, found by the names of its edges, so it works on every size the same way (grading
 * needs the same points in every size).
 *
 * - In-seam pockets: notches on the side seams (front and back) where the hand goes in, and
 *   four pocket bags whose opening matches them.
 * - Invisible zip: in the centre back seam, its stop notched (across the waist seam of a dress:
 *   the zip runs from the neckline through the bodice into the skirt).
 * - Fly-front zip: a cut-on fly extension on the trouser fronts, the topstitching line, and a
 *   fly shield.
 * - Belt loops, a shirt's chest pocket, a hoodie's kangaroo pocket — with placement lines on the
 *   piece they are sewn onto.
 */
import type { PathPoint, PatternPiece, PieceAnnotation } from '../../types/visual'
import { createPointId } from '../../types/visual'
import type { BodyMeasurements } from './bodyMeasurements'
import { boundsOf, label, notchAt, segmentLength, tAtDistance, translatePiece } from './draftKit'
import { splitSegment } from '../facingDarts'
import { dartInwardSide } from '../darts'
import { dartWedge } from '../pieceRendering'
import { generateInSeamPocketBag, generatePatchPocket } from '../generators/pocket'
import {
  generateBeltLoops,
  generateCollarStand,
  generateFlyShield,
  generateKangarooPocket,
  generateShirtCollar,
  generateSleevePlacket,
  generateWelt,
  generateWeltPocketBag,
} from '../generators/details'
import { clonePieceWithNewIds } from '../pieceClone'
import { t as tr } from '../../i18n'

export type ExtraId =
  | 'pockets'
  | 'zip'
  | 'fly'
  | 'beltLoops'
  | 'chestPocket'
  | 'kangaroo'
  | 'collarStand'
  | 'placket'
  | 'lining'
  | 'weltPockets'
  | 'patchPockets'

export interface ExtraOption {
  id: ExtraId
  label: string
  hint: string
  defaultOn: boolean
  /** The piece it adds, as listed on the garment's card ("Pocket bag ×4"). */
  adds?: string
}

export type ExtrasChoice = Partial<Record<ExtraId, boolean>>

const POCKETS = (on: boolean): ExtraOption => ({
  id: 'pockets',
  label: tr('In-seam pockets'),
  hint: tr('Hidden in the side seams: notches mark the opening, plus 4 pocket bags.'),
  defaultOn: on,
  adds: 'Pocket bag ×4',
})
const ZIP = (where: string): ExtraOption => ({ id: 'zip', label: tr('Invisible zip'), hint: tr('In the centre back seam{0}; the zip stop is notched.', where), defaultOn: true })
const LINING: ExtraOption = {
  id: 'lining',
  label: tr('Lining'),
  hint: tr('The body pieces again in lining fabric, 2.5 cm shorter, with a narrow hem.'),
  defaultOn: false,
  adds: 'Lining',
}
const PATCH_POCKETS: ExtraOption = {
  id: 'patchPockets',
  label: tr('Patch pockets'),
  hint: tr('Two pockets sewn onto the front, their place marked.'),
  defaultOn: false,
  adds: 'Patch pocket ×2',
}
const WELT_POCKETS: ExtraOption = {
  id: 'weltPockets',
  label: tr('Welt back pockets'),
  hint: tr('A welt pocket on each back, its opening marked, with the welt and the pocket bag.'),
  defaultOn: false,
  adds: 'Welt ×2',
}

/** The details each garment offers, by block id. */
export const GARMENT_EXTRAS: Record<string, ExtraOption[]> = {
  'skirt-straight': [ZIP(', 20 cm'), POCKETS(false), PATCH_POCKETS, LINING],
  'skirt-aline': [ZIP(', 20 cm'), POCKETS(false), PATCH_POCKETS, LINING],
  'skirt-gored': [LINING],
  'skirt-gathered': [ZIP(', 20 cm'), POCKETS(true)],
  'skirt-circle': [ZIP(', 20 cm'), POCKETS(false)],
  'skirt-circle-full': [ZIP(', 20 cm')],
  'skirt-elastic': [POCKETS(true), PATCH_POCKETS],
  top: [ZIP('')],
  'top-sleeve': [ZIP('')],
  bodice: [ZIP('')],
  'bodice-sleeve': [ZIP('')],
  dress: [ZIP(', 55 cm from the neckline'), POCKETS(false), LINING],
  'dress-gathered': [ZIP(', 55 cm from the neckline'), POCKETS(true)],
  'dress-swing': [ZIP(', 55 cm from the neckline'), POCKETS(true)],
  'dress-shift': [ZIP(', 55 cm from the neckline'), POCKETS(false), LINING],
  'dress-tee': [POCKETS(false)],
  trousers: [
    { id: 'fly', label: tr('Fly-front zip'), hint: tr('A fly extension on both fronts, the topstitching line, and a fly shield.'), defaultOn: true, adds: 'Fly shield' },
    POCKETS(true),
    { id: 'beltLoops', label: tr('Belt loops'), hint: tr('One strip, cut into 5 loops.'), defaultOn: true, adds: 'Belt loops' },
    WELT_POCKETS,
  ],
  'trousers-pull-on': [POCKETS(true)],
  shorts: [POCKETS(true), WELT_POCKETS],
  shirt: [
    { id: 'chestPocket', label: tr('Chest pocket'), hint: tr('A patch pocket on the left front, its place marked.'), defaultOn: true, adds: 'Chest pocket' },
    {
      id: 'collarStand',
      label: tr('Collar with a stand'),
      hint: tr('A two-piece shirt collar: a stand that buttons at the front, and the collar sewn into it.'),
      defaultOn: false,
      adds: 'Collar stand',
    },
    {
      id: 'placket',
      label: tr('Sleeve plackets'),
      hint: tr('The slit at the back of each sleeve, bound with a placket strip.'),
      defaultOn: false,
      adds: 'Sleeve placket ×2',
    },
  ],
  hoodie: [{ id: 'kangaroo', label: tr('Kangaroo pocket'), hint: tr('Across the front above the hem band, its place marked.'), defaultOn: true, adds: 'Kangaroo pocket' }],
  sweatshirt: [{ id: 'kangaroo', label: tr('Kangaroo pocket'), hint: tr('Across the front above the hem band, its place marked.'), defaultOn: false, adds: 'Kangaroo pocket' }],
}

export function extrasFor(blockId: string): ExtraOption[] {
  return GARMENT_EXTRAS[blockId] ?? []
}

/** Which details are on: the choice when given, else the garment's default. */
export function resolvedExtras(blockId: string, choice: ExtrasChoice | undefined): Set<ExtraId> {
  return new Set(extrasFor(blockId).filter((e) => choice?.[e.id] ?? e.defaultOn).map((e) => e.id))
}

type XY = { x: number; y: number }

const edgeOf = (p: PatternPiece, i: number) => p.edgeLabels?.[p.points[i]?.id] ?? ''
const segCount = (p: PatternPiece) => p.points.length

function addAnnotations(p: PatternPiece, notes: PieceAnnotation[]): PatternPiece {
  return { ...p, pieceAnnotations: [...(p.pieceAnnotations ?? []), ...notes] }
}

const r2 = (v: number) => Math.round(v * 100) / 100

/** A line drawn on the piece (fold, topstitching, placement); curve handles are kept. */
function addInternal(p: PatternPiece, line: (XY & { curve?: { in: XY; out: XY } })[]): PatternPiece {
  const path: PathPoint[] = line.map((q) => ({
    id: createPointId(),
    x: r2(q.x),
    y: r2(q.y),
    ...(q.curve ? { curve: { in: { x: r2(q.curve.in.x), y: r2(q.curve.in.y) }, out: { x: r2(q.curve.out.x), y: r2(q.curve.out.y) } } } : {}),
  }))
  return { ...p, internalPaths: [...(p.internalPaths ?? []), path] }
}

/** Point `dist` along the outline from the start of segment `seg` (walking forward). */
function pointAlong(p: PatternPiece, seg: number, dist: number): XY {
  let s = seg
  let d = dist
  for (let g = 0; g < segCount(p); g++) {
    const len = segmentLength(p.points, s)
    if (d <= len) break
    d -= len
    s = (s + 1) % segCount(p)
  }
  const t = tAtDistance(p.points, s, d)
  const a = p.points[s]
  const b = p.points[(s + 1) % segCount(p)]
  if (a.curve && b.curve && !a.arc) {
    const u = 1 - t
    return {
      x: u * u * u * a.x + 3 * u * u * t * a.curve.out.x + 3 * u * t * t * b.curve.in.x + t * t * t * b.x,
      y: u * u * u * a.y + 3 * u * u * t * a.curve.out.y + 3 * u * t * t * b.curve.in.y + t * t * t * b.y,
    }
  }
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

// ── In-seam pockets ─────────────────────────────────────────────────────────

const OPENING = 160

/** Where the pocket opening starts on a piece's side seam: segment and distance, or null. */
function pocketStart(p: PatternPiece): { seg: number; dist: number } | null {
  const n = segCount(p)
  for (let i = 0; i < n; i++) {
    if (edgeOf(p, i) !== 'Side seam') continue
    const prev = edgeOf(p, (i - 1 + n) % n)
    if (prev === 'Side seam') continue // not the start of the run
    // Skirts and trousers: the side seam starts at the waist (below a casing, start lower).
    if (prev === 'Waist') return { seg: i, dist: 30 }
    if (prev === 'Casing') return { seg: i, dist: 95 }
    // A one-piece dress: the waist is where its two side seam segments meet.
    if (prev === 'Armhole' && edgeOf(p, (i + 1) % n) === 'Side seam') return { seg: (i + 1) % n, dist: 60 }
    return null
  }
  return null
}

function applyPockets(pieces: PatternPiece[]): { pieces: PatternPiece[]; added: PatternPiece[] } {
  let any = false
  const out = pieces.map((p) => {
    const at = pocketStart(p)
    if (!at) return p
    const run = segmentLength(p.points, at.seg) + (edgeOf(p, (at.seg + 1) % segCount(p)) === 'Side seam' ? segmentLength(p.points, (at.seg + 1) % segCount(p)) : 0)
    if (run < at.dist + OPENING + 40) return p
    any = true
    const top = pointAlong(p, at.seg, at.dist)
    const b = boundsOf(p)
    const inward = top.x > (b.minX + b.maxX) / 2 ? -1 : 1
    return addAnnotations(
      { ...p, notches: [...p.notches, notchAt(p.points, at.seg, at.dist), notchAt(p.points, at.seg, at.dist + OPENING)] },
      [label(top.x + inward * 45 - (inward < 0 ? 30 : 0), top.y + OPENING / 2, 'Pocket')]
    )
  })
  if (!any) return { pieces, added: [] }
  const bag = generateInSeamPocketBag({ widthMm: 180, heightMm: 270, openingMm: OPENING, openingFromTopMm: 30, seamAllowanceMm: 10, name: 'Pocket bag' })
  return { pieces: out, added: [{ ...bag, cutCount: 4 }] }
}

// ── Invisible zip in the centre back ───────────────────────────────────────

function applyZip(pieces: PatternPiece[], lengthMm: number | 'auto'): PatternPiece[] {
  // Pieces with a centre back seam (not cut on the fold), top to bottom as drafted.
  const backs = pieces
    .map((p, idx) => ({ p, idx, seg: p.cutOnFold ? -1 : p.points.findIndex((_, i) => edgeOf(p, i) === 'Centre back') }))
    .filter((b) => b.seg >= 0)
  if (!backs.length) return pieces
  const out = [...pieces]
  const first = backs[0]
  const L0 = segmentLength(first.p.points, first.seg)
  // A top or bodice on its own: the zip runs most of the centre back.
  let remaining = lengthMm === 'auto' ? Math.max(100, Math.round((L0 - 30) / 10) * 10) : lengthMm
  const total = remaining
  for (const b of backs) {
    const p = out[b.idx]
    const L = segmentLength(p.points, b.seg)
    // The centre back runs up to the top: its last point is the top of the seam.
    const topAt = pointAlong(p, b.seg, L)
    const sa = p.seamAllowance
    // An invisible zip wants a 1.5 cm allowance at least.
    const per = sa && (sa.perSegment?.[b.seg] ?? sa.defaultMm) < 15 ? { ...sa, perSegment: { ...sa.perSegment, [b.seg]: 15 } } : sa
    const bb = boundsOf(p)
    const inward = topAt.x > (bb.minX + bb.maxX) / 2 ? -1 : 1
    const textX = topAt.x + inward * 12 - (inward < 0 ? 52 : 0)
    if (remaining <= L - 10) {
      const stop = pointAlong(p, b.seg, L - remaining)
      out[b.idx] = addAnnotations(
        { ...p, seamAllowance: per, notches: [...p.notches, { ...notchAt(p.points, b.seg, L - remaining), type: 'u' }] },
        [label(textX, stop.y - 4, 'Zip stop'), ...(b === first ? [label(textX, topAt.y + 22, `Invisible zip ${Math.round(total / 10)} cm`)] : [])]
      )
      break
    }
    out[b.idx] = addAnnotations({ ...p, seamAllowance: per }, [label(textX, topAt.y + 22, b === first ? `Invisible zip ${Math.round(total / 10)} cm` : 'Zip continues')])
    remaining -= L
  }
  return out
}

// ── Fly-front zip ──────────────────────────────────────────────────────────

const FLY_W = 40

function applyFly(pieces: PatternPiece[]): { pieces: PatternPiece[]; added: PatternPiece[] } {
  let flyLen = 0
  const out = pieces.map((p0) => {
    const seg = p0.points.findIndex((_, i) => edgeOf(p0, i) === 'Centre front seam')
    // The centre front seam must run up to the waist (the last point closes to point 0).
    if (seg < 0 || seg !== segCount(p0) - 1) return p0
    const L = segmentLength(p0.points, seg)
    const fly = Math.min(190, L - 25)
    if (fly < 100) return p0
    flyLen = fly
    // Split the centre front where the fly ends: F; the waist corner is W (point 0).
    let p = splitSegment(p0, seg, tAtDistance(p0.points, seg, L - fly))
    const fIdx = seg + 1
    const F = p.points[fIdx]
    const W = p.points[0]
    // A straight centre front between F and W from here on.
    const pts = p.points.map((q, i) => (i === fIdx ? { ...q, curve: undefined } : q))
    if (W.curve) pts[0] = { ...W, curve: { in: { x: W.x, y: W.y }, out: W.curve.out } }
    p = { ...p, points: pts }
    const side = dartInwardSide(p, fIdx, 0.5)
    const u = { x: (W.x - F.x) / Math.hypot(W.x - F.x, W.y - F.y), y: (W.y - F.y) / Math.hypot(W.x - F.x, W.y - F.y) }
    const left = { x: -u.y, y: u.x }
    const outward = side === 'left' ? { x: -left.x, y: -left.y } : left
    const Fp: PathPoint = { id: createPointId(), x: F.x + outward.x * FLY_W + u.x * 35, y: F.y + outward.y * FLY_W + u.y * 35 }
    const Wp: PathPoint = { id: createPointId(), x: W.x + outward.x * FLY_W, y: W.y + outward.y * FLY_W }
    const edgeLabels = { ...(p.edgeLabels ?? {}), [F.id]: 'Fly extension', [Fp.id]: 'Fly extension', [Wp.id]: 'Waist' }
    p = {
      ...p,
      points: [...p.points, Fp, Wp],
      edgeLabels,
      seamAllowance: p.seamAllowance ? { ...p.seamAllowance, perSegment: { ...p.seamAllowance.perSegment, [fIdx]: 10, [fIdx + 1]: 10 } } : p.seamAllowance,
    }
    // The centre front line on the extension, and the fly topstitching (the "J").
    const inward = { x: -outward.x, y: -outward.y }
    p = addInternal(p, [F, W])
    p = addInternal(p, [
      { x: W.x + inward.x * 35, y: W.y + inward.y * 35 },
      { x: F.x + inward.x * 35 + u.x * 35, y: F.y + inward.y * 35 + u.y * 35 },
      { x: F.x + u.x * 5, y: F.y + u.y * 5 },
    ])
    return addAnnotations(p, [label(W.x + inward.x * 42 + (inward.x < 0 ? -40 : 0), W.y + u.y * -fly * 0.45 + 30, `Fly zip ${Math.round(fly / 10) - 1} cm`)])
  })
  if (!flyLen) return { pieces, added: [] }
  return { pieces: out, added: [generateFlyShield({ lengthMm: flyLen + 15, finishedWidthMm: FLY_W, seamMm: 10 })] }
}

// ── Patch pockets with placement ───────────────────────────────────────────

function applyChestPocket(pieces: PatternPiece[]): { pieces: PatternPiece[]; added: PatternPiece[] } {
  const idx = pieces.findIndex((p) => /front/i.test(p.name) && p.points.some((_, i) => edgeOf(p, i) === 'Front opening'))
  if (idx < 0) return { pieces, added: [] }
  const p = pieces[idx]
  const n = segCount(p)
  const sideSeg = p.points.findIndex((_, i) => edgeOf(p, i) === 'Side seam')
  const openSeg = p.points.findIndex((_, i) => edgeOf(p, i) === 'Front opening')
  if (sideSeg < 0 || openSeg < 0) return { pieces, added: [] }
  const under = p.points[sideSeg]
  const open = p.points[(openSeg + 1) % n]
  const W = 115
  const D = 135
  const cx = (under.x + open.x) / 2 + (open.x > under.x ? 10 : -10)
  let top = under.y - 45
  // Clear of a bust dart: the pocket sits above it.
  for (const d of p.darts ?? []) {
    const w = dartWedge(p, d)
    if (!w) continue
    const xs = [w.leg1.x, w.leg2.x, w.dartPoint.x]
    if (Math.max(...xs) < cx - W / 2 || Math.min(...xs) > cx + W / 2) continue
    const dartTop = Math.min(w.leg1.y, w.leg2.y, w.dartPoint.y)
    if (top + D > dartTop - 15) top = dartTop - 15 - D
  }
  const rect = [
    { x: cx - W / 2, y: top },
    { x: cx + W / 2, y: top },
    { x: cx + W / 2, y: top + D - 15 },
    { x: cx, y: top + D },
    { x: cx - W / 2, y: top + D - 15 },
    { x: cx - W / 2, y: top },
  ]
  const out = [...pieces]
  out[idx] = addAnnotations(addInternal(p, rect), [label(cx - W / 2, top - 4, 'Chest pocket (left front only)')])
  const pocket = generatePatchPocket({ widthMm: W, depthMm: D, cornerMm: 0, hemMm: 30, seamAllowanceMm: 10, name: 'Chest pocket' })
  return { pieces: out, added: [{ ...pocket, cutCount: 1 }] }
}

function applyKangaroo(pieces: PatternPiece[]): { pieces: PatternPiece[]; added: PatternPiece[] } {
  const idx = pieces.findIndex((p) => /front/i.test(p.name) && p.cutOnFold)
  if (idx < 0) return { pieces, added: [] }
  const p = pieces[idx]
  const n = segCount(p)
  const cfSeg = p.points.findIndex((_, i) => edgeOf(p, i) === 'Centre front')
  const bandSeg = p.points.findIndex((_, i) => edgeOf(p, i) === 'Band seam' || edgeOf(p, i) === 'Hem')
  if (cfSeg < 0 || bandSeg < 0) return { pieces, added: [] }
  const cfBottom = p.points[cfSeg]
  const sideBottom = p.points[bandSeg]
  void n
  const half = Math.abs(sideBottom.x - cfBottom.x) * 0.68
  const H = 210
  const pocket = generateKangarooPocket({ halfWidthMm: half, heightMm: H, seamMm: 10 })
  // Its finished outline (without allowance), from the centre front, sitting on the band seam.
  const dir = Math.sign(sideBottom.x - cfBottom.x) || 1
  const at = (q: XY): XY => ({ x: cfBottom.x + dir * q.x, y: cfBottom.y - H + q.y })
  const flat = pocket.points.map((q) => ({ ...at(q), ...(q.curve ? { curve: { in: at(q.curve.in), out: at(q.curve.out) } } : {}) }))
  const out = [...pieces]
  out[idx] = addAnnotations(addInternal(p, [...flat, { ...flat[0], curve: undefined }]), [label(cfBottom.x + dir * 12 - (dir < 0 ? 60 : 0), cfBottom.y - H - 5, 'Kangaroo pocket')])
  return { pieces: out, added: [pocket] }
}

// ── Shirt collar with a stand ─────────────────────────────────────────────

/** The one-piece collar becomes a stand and a collar sewn into it. */
function applyCollarStand(pieces: PatternPiece[]): { pieces: PatternPiece[]; added: PatternPiece[] } {
  const idx = pieces.findIndex((p) => p.name === 'Collar')
  const back = pieces.find((p) => /back/i.test(p.name) && p.points.some((_, i) => edgeOf(p, i) === 'Neckline'))
  if (idx < 0 || !back) return { pieces, added: [] }
  const neckline = segmentLength(pieces[idx].points, 0)
  const backNeck = segmentLength(back.points, back.points.findIndex((_, i) => edgeOf(back, i) === 'Neckline'))
  const stand = generateCollarStand({ necklineMm: neckline, backNeckMm: backNeck, heightMm: 32, extensionMm: 15, seamMm: 10 })
  const collar = generateShirtCollar({ neckEdgeMm: neckline - 10, backNeckMm: backNeck, depthMm: 45, pointMm: 70, seamMm: 10 })
  const b = boundsOf(pieces[idx])
  const cb = boundsOf(collar)
  const out = [...pieces]
  // The collar takes the old one's place; the stand joins the added row.
  out[idx] = translatePiece(collar, b.minX - cb.minX, b.minY - cb.minY)
  return { pieces: out, added: [stand] }
}

// ── Sleeve plackets ────────────────────────────────────────────────────────

const SLIT = 80

function applyPlacket(pieces: PatternPiece[]): { pieces: PatternPiece[]; added: PatternPiece[] } {
  const idx = pieces.findIndex((p) => p.points.some((_, i) => edgeOf(p, i) === 'Sleeve cap'))
  if (idx < 0) return { pieces, added: [] }
  const p = pieces[idx]
  const hem = p.points.findIndex((_, i) => edgeOf(p, i) === 'Cuff seam' || edgeOf(p, i) === 'Hem')
  if (hem < 0) return { pieces, added: [] }
  // The hem runs front to back: the slit is a quarter of the way in from the back.
  const at = pointAlong(p, hem, segmentLength(p.points, hem) * 0.75)
  const out = [...pieces]
  out[idx] = addAnnotations(addInternal(p, [at, { x: at.x, y: at.y - SLIT }]), [label(at.x + 4, at.y - SLIT - 4, 'Slit')])
  return { pieces: out, added: [generateSleevePlacket({ slitMm: SLIT, finishedWidthMm: 10 })] }
}

// ── Lining ─────────────────────────────────────────────────────────────────

const LINING_SHORTER = 25

/**
 * The body pieces again, in lining: the same outline less 2.5 cm at the hem, a narrow hem, and
 * no seam pairs of their own. Made from the plain pieces, before any other detail is added.
 */
function liningFor(plain: PatternPiece[], zip: boolean): PatternPiece[] {
  return plain
    .filter((p) => p.closed && p.points.some((_, i) => edgeOf(p, i) === 'Side seam' || edgeOf(p, i) === 'Gore seam') && !/waistband|pocket|facing|tie/i.test(p.name))
    .map((p0) => {
      const p = clonePieceWithNewIds(p0, { name: `${p0.name} lining` })
      const n = segCount(p)
      const onHem = (i: number) => edgeOf(p, i) === 'Hem' || edgeOf(p, (i - 1 + n) % n) === 'Hem'
      const up = (q: XY) => ({ x: q.x, y: q.y - LINING_SHORTER })
      const points = p.points.map((q, i) => (onHem(i) ? { ...q, ...up(q), ...(q.curve ? { curve: { in: up(q.curve.in), out: up(q.curve.out) } } : {}) } : q))
      const perSegment = { ...(p.seamAllowance?.perSegment ?? {}) }
      points.forEach((_, i) => {
        if (edgeOf(p, i) === 'Hem') perSegment[i] = 15
      })
      const hemIds = new Set(points.filter((_, i) => onHem(i)).map((q) => q.id))
      return addAnnotations(
        {
          ...p,
          points,
          seamAllowance: p.seamAllowance ? { ...p.seamAllowance, perSegment } : p.seamAllowance,
          // Labels and lines of the outer fabric (fold lines, placement) stay on the outer piece.
          pieceAnnotations: (p.pieceAnnotations ?? []).filter((a) => /fold|^CF|^CB/i.test(a.text)),
          notches: p.notches.filter((nt) => !hemIds.has(nt.pointId)),
          group: 'Lining',
        },
        [label(boundsOf(p).minX + 20, (boundsOf(p).minY + boundsOf(p).maxY) / 2, zip ? 'Lining · 2.5 cm shorter · leave open above the zip stop' : 'Lining · 2.5 cm shorter')],
      )
    })
}

// ── Pockets: patch pockets on the front, welt pockets on the back ───────────

const PATCH_W = 150
const PATCH_D = 170

function applyPatchPockets(pieces: PatternPiece[]): { pieces: PatternPiece[]; added: PatternPiece[] } {
  const idx = pieces.findIndex((p) => /front/i.test(p.name) && p.points.some((_, i) => edgeOf(p, i) === 'Side seam'))
  if (idx < 0) return { pieces, added: [] }
  const p = pieces[idx]
  const b = boundsOf(p)
  const side = pocketSide(p)
  if (!side) return { pieces, added: [] }
  // Centred between the centre front and the side seam, 9 cm below the waist.
  const top = b.minY + 90
  const cx = (side.centreX + side.x) / 2
  const xs = [cx - PATCH_W / 2, cx + PATCH_W / 2]
  const rect = [
    { x: xs[0], y: top },
    { x: xs[1], y: top },
    { x: xs[1], y: top + PATCH_D },
    { x: xs[0], y: top + PATCH_D },
    { x: xs[0], y: top },
  ]
  const out = [...pieces]
  out[idx] = addAnnotations(addInternal(p, rect), [label(xs[0], top - 4, 'Patch pocket')])
  const pocket = generatePatchPocket({ widthMm: PATCH_W, depthMm: PATCH_D, cornerMm: 25, hemMm: 30, seamAllowanceMm: 10, name: 'Patch pocket' })
  return { pieces: out, added: [{ ...pocket, cutCount: 2 }] }
}

/** The piece's centre line and its side seam, at the level of the hips. */
function pocketSide(p: PatternPiece): { centreX: number; x: number } | null {
  const b = boundsOf(p)
  const sideSeg = p.points.findIndex((_, i) => edgeOf(p, i) === 'Side seam')
  if (sideSeg < 0) return null
  const sideX = pointAlong(p, sideSeg, 120).x
  const centreX = Math.abs(sideX - b.minX) > Math.abs(sideX - b.maxX) ? b.minX : b.maxX
  return { centreX, x: sideX }
}

const WELT_OPENING = 130

function applyWeltPockets(pieces: PatternPiece[]): { pieces: PatternPiece[]; added: PatternPiece[] } {
  const idx = pieces.findIndex((p) => /back/i.test(p.name) && p.points.some((_, i) => edgeOf(p, i) === 'Crotch seam'))
  if (idx < 0) return { pieces, added: [] }
  const p = pieces[idx]
  const side = pocketSide(p)
  if (!side) return { pieces, added: [] }
  const waist = p.points.findIndex((_, i) => edgeOf(p, i) === 'Waist')
  // 7 cm below the waist, the middle of the opening halfway across.
  const mid = waist >= 0 ? pointAlong(p, waist, segmentLength(p.points, waist) / 2) : { x: (side.centreX + side.x) / 2, y: boundsOf(p).minY }
  const y = mid.y + 70
  const x0 = mid.x - WELT_OPENING / 2
  const x1 = mid.x + WELT_OPENING / 2
  const box = [
    { x: x0, y },
    { x: x1, y },
    { x: x1, y: y + 12 },
    { x: x0, y: y + 12 },
    { x: x0, y },
  ]
  const out = [...pieces]
  out[idx] = addAnnotations(addInternal(p, box), [label(x0, y - 4, 'Welt pocket opening')])
  return {
    pieces: out,
    added: [generateWelt({ openingMm: WELT_OPENING, finishedWidthMm: 12, seamMm: 10 }), generateWeltPocketBag({ openingMm: WELT_OPENING, depthMm: 150, seamMm: 10 })],
  }
}

/** The garment with its chosen details. Added pieces go in a row under the others. */
export function applyExtras(blockId: string, pieces: PatternPiece[], _m: BodyMeasurements, choice: ExtrasChoice | undefined): PatternPiece[] {
  const on = resolvedExtras(blockId, choice)
  if (!on.size) return pieces
  let out = pieces
  const added: PatternPiece[] = []
  const take = (r: { pieces: PatternPiece[]; added: PatternPiece[] }) => {
    out = r.pieces
    added.push(...r.added)
  }
  if (on.has('zip')) out = applyZip(out, /^dress/.test(blockId) ? 550 : /^skirt/.test(blockId) ? 200 : 'auto')
  if (on.has('fly')) take(applyFly(out))
  if (on.has('pockets')) take(applyPockets(out))
  if (on.has('chestPocket')) take(applyChestPocket(out))
  if (on.has('kangaroo')) take(applyKangaroo(out))
  if (on.has('beltLoops')) added.push(generateBeltLoops({ loops: 5, loopLengthMm: 90, finishedWidthMm: 10 }))
  if (on.has('collarStand')) take(applyCollarStand(out))
  if (on.has('placket')) take(applyPlacket(out))
  if (on.has('patchPockets')) take(applyPatchPockets(out))
  if (on.has('weltPockets')) take(applyWeltPockets(out))
  // The lining copies the plain garment (without the details just added).
  if (on.has('lining')) added.push(...liningFor(pieces, on.has('zip')))
  if (!added.length) return out
  // A new row under the garment.
  const bottom = Math.max(...out.map((p) => boundsOf(p).maxY))
  const left = Math.min(...out.map((p) => boundsOf(p).minX))
  let x = left
  const row = added.map((p) => {
    const b = boundsOf(p)
    const moved = translatePiece(p, x - b.minX, bottom + 80 - b.minY)
    x += b.maxX - b.minX + 60
    return moved
  })
  return [...out, ...row]
}
