import type { GradingTable, PatternPiece } from '../types/visual'
import {
  applyGradingToPiece,
  flattenPoints,
  getBounds,
  getBoundsForPieces,
  getSeamAllowanceOffsetPolyline,
  pieceToPathD,
  pieceToSeamAllowancePathD,
} from './visualEngine'
import { dartWedge, notchLine, pieceLabelSpot } from './pieceRendering'
import { computeTileGrid, findFreeSpotOnFirstPage, pageName, testSquareSpec, tileOrigin, tilesWithContent } from './printTiling'
import { autoNestBest, type Placement } from './layout/autoNest'
import { cutText, interfacingCountOf, pieceDisplayName, sizeLabelFor, sizeText } from '../utils/pieceLabel'
import { applyPlacement, centerOf, cutOutline } from './layout/placement'
import { commonFabricWidths, estimateFabricLengthMm, estimateInterfacingMm, formatFabricLength } from './layout/cutting'
import { buildAssemblySvg, buildCuttingLayoutSvg, pagesForPieces } from './printPages'
import { decimal, t as tr, tn, tName } from '../i18n'

export function openPrintWindow(html: string, title: string) {
  const win = window.open(
    '',
    '_blank',
    'noopener,noreferrer,width=1024,height=768'
  )
  if (!win) {
    throw new Error(
      tr('Unable to open the print window. Your browser likely blocked the popup — please allow popups for this app and try again.')
    )
  }
  win.document.open()
  win.document.write(html)
  win.document.title = title
  win.document.close()
  win.focus()
}

export function buildPrintSvgFromPieces(opts: {
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
}): string {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false

  const sizedPieces = opts.pieces.map((p) =>
    opts.sizeName === opts.grading.baseSize
      ? p
      : applyGradingToPiece(p, opts.grading, opts.sizeName)
  )
  const b = getBoundsForPieces(sizedPieces)
  const width = Math.max(1, b.maxX - b.minX + margin * 2)
  const height = Math.max(1, b.maxY - b.minY + margin * 2)
  const minX = b.minX - margin
  const minY = b.minY - margin

  const elements: string[] = []
  for (const p of sizedPieces) {
    elements.push(
      `<path d="${pieceToPathD(p)}" fill="none" stroke="#000" stroke-width="0.6" />`
    )
    if (includeSeamAllowance) {
      const sa = pieceToSeamAllowancePathD(p)
      if (sa)
        elements.push(
          `<path d="${sa}" fill="none" stroke="#DC2626" stroke-width="0.4" stroke-dasharray="6 4" />`
        )
    }
    if (includeGrainlines && p.grainLine) {
      const gl = p.grainLine
      elements.push(
        `<path d="M ${gl.from.x} ${gl.from.y} L ${gl.to.x} ${gl.to.y}" fill="none" stroke="#0C9C90" stroke-width="0.5" stroke-dasharray="4 3" />`
      )
    }
    if (includeNotches && (p.notches?.length ?? 0) > 0) {
      for (const n of p.notches) {
        const seg = notchLine(p, n)
        if (!seg) continue
        elements.push(
          `<path d="M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}" fill="none" stroke="#000" stroke-width="0.5" />`
        )
      }
    }
    if (includePieceLabels && (p.name ?? '').trim()) {
      const pb = getBoundsForPieces([p])
      const cx = (pb.minX + pb.maxX) / 2
      const cy = (pb.minY + pb.maxY) / 2
      elements.push(
        `<text x="${cx}" y="${cy}" font-size="6" text-anchor="middle" fill="#334155">${escapeHtml(pieceDisplayName(p.name))}</text>`
      )
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="${minX} ${minY} ${width} ${height}">\n${elements.join('\n')}\n</svg>`
}

export function printPatternFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
}) {
  const svg = buildPrintSvgFromPieces(opts)

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(opts.title)}</title>
    <style>
      html, body { margin: 0; padding: 0; background: #fff; }
      svg { display: block; }
      @media print {
        html, body { margin: 0; padding: 0; }
      }
    </style>
  </head>
  <body>
    ${svg}
    <script>
      window.addEventListener('load', () => {
        window.focus();
        window.print();
      });
      window.addEventListener('afterprint', () => window.close());
    </script>
  </body>
</html>`

  openPrintWindow(html, opts.title)
}

function paperSizeMm(size: PrintPaperSize): {
  w: number
  h: number
  css: string
} {
  switch (size) {
    case 'Letter':
      return { w: 215.9, h: 279.4, css: 'letter' }
    case 'Tabloid':
      return { w: 279.4, h: 431.8, css: '11in 17in' }
    case 'A3':
      return { w: 297, h: 420, css: 'A3' }
    case 'A1':
      return { w: 594, h: 841, css: 'A1' }
    case 'A0':
      return { w: 841, h: 1189, css: 'A0' }
    default:
      return { w: 210, h: 297, css: 'A4' }
  }
}

export type PrintPaperSize = 'A4' | 'A3' | 'A1' | 'A0' | 'Letter' | 'Tabloid'

export interface TiledPrintOptions {
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  paperSize: PrintPaperSize
  scalePercent: number
  /** Unprintable border on every page (home printers can't reach the edge). */
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
  /** Thin border round each page's printable area: the line to trim along. */
  includeCutLines?: boolean
  /** Corner marks at the printable area's corners. */
  includeRegistrationMarks?: boolean
  /** Content shared by neighbouring pages. 0 = trim and butt pages edge to edge. */
  overlapMm?: number
  /** Page names, neighbour hints and header text. */
  includeTilePieceLabels?: boolean
  /** Measured test square on the first free spot of page A1. */
  includeTestSquare?: boolean
  /** Rearrange (and turn) pieces to use the fewest pages. Default true. */
  packPieces?: boolean
  units?: 'mm' | 'cm' | 'in'
  title?: string
  /** Extra first page: cutting list, fabric needed and the page map. Default true. */
  includeCoverPage?: boolean
  /** Several sizes printed nested on the same pages, each with its own line. */
  sizeNames?: string[]
  /** Extra page: how the pages tape together, and which pages each piece is on. Default true. */
  includeAssemblyPage?: boolean
  /** Extra page: how to lay the pieces on the fabric. Default true. */
  includeCuttingLayoutPage?: boolean
}

export interface CuttingListRow {
  name: string
  /** "Cut 2 (a mirrored pair)", "Cut 1 on the fold"… */
  cut: string
}

export interface TiledPrintResult {
  rows: number
  cols: number
  paper: { w: number; h: number; css: string }
  svgs: string[]
  /** Small whole-pattern map with the page grid, for previews. */
  overviewSvg: string
  pageNames: string[]
  /** Where the test square went (page name), or null if it was off / found no room. */
  testSquarePage: string | null
  /** Cover page (printed before page A1), or null when turned off. */
  coverSvg: string | null
  cuttingList: CuttingListRow[]
  /** Fabric needed per common width; lengthMm null = a piece is wider than the folded fabric. */
  fabric: { widthLabel: string; lengthMm: number | null }[]
  /** Interfacing to buy at 90 cm wide, or null when no piece is interfaced. */
  interfacingMm: number | null
  /** The sizes printed (several = nested). */
  sizes: string[]
  /** Fabric needed for each printed size. */
  fabricBySize: { size: string; fabric: { widthLabel: string; lengthMm: number | null }[] }[]
  /** "How to put the pages together" page, or null (one page, copy-shop paper, or turned off). */
  assemblySvg: string | null
  /** "Laying out the fabric" page, or null when turned off. */
  cuttingLayoutSvg: string | null
}

type XY = { x: number; y: number }

function fmt(n: number): string {
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '0'
}

/** Pattern-space piece outline used for "where is the paper covered" (cut line if any). */
function cutPolygon(p: PatternPiece, includeSa: boolean): XY[] {
  if (includeSa && p.closed) {
    const sa = getSeamAllowanceOffsetPolyline(p)
    if (sa && sa.pts.length >= 3) return sa.pts
  }
  return flattenPoints(p.points, p.closed)
}

/** All drawing for the pattern pieces, in pattern mm (caller applies the transform). */
export function piecesSvg(pieces: PatternPiece[], o: {
  includeSeamAllowance: boolean
  includeGrainlines: boolean
  includeNotches: boolean
  includePieceLabels: boolean
  sizeLabel: string
  baseSize: string
  /** 1 / scale, so line widths and text stay a constant size on paper. */
  k: number
  /** Nested sizes: this size's own line (colour and dash), and which drawing to do. */
  sizeStyle?: SizeLineStyle
  /** 'lines' = outlines, darts, notches; 'marks' = grainlines, notes, labels. Default both. */
  only?: 'lines' | 'marks'
}): string {
  const k = o.k
  const out: string[] = []
  const lines = o.only !== 'marks'
  const marks = o.only !== 'lines'
  const st = o.sizeStyle
  const ink = st?.color ?? '#000'
  const dashOf = (d: number[] | undefined) => (d && d.length ? ` stroke-dasharray="${d.map((v) => fmt(v * k)).join(' ')}"` : '')
  for (const p of pieces) {
    if (!p.points?.length) continue
    const sa = lines && o.includeSeamAllowance ? pieceToSeamAllowancePathD(p) : ''
    if (lines && st) {
      // Nested sizes: one line per size (its cutting line when allowance is included), no sewing
      // line — the dashes tell the sizes apart.
      out.push(`<path d="${sa || pieceToPathD(p)}" fill="none" stroke="${ink}" stroke-width="${fmt(0.45 * k)}" stroke-linejoin="round"${dashOf(st.dash)}/>`)
    } else if (!lines) {
      // marks only
    } else if (sa) {
      // Home convention: cut on the bold solid line, sew on the dashed line.
      out.push(`<path d="${sa}" fill="none" stroke="#000" stroke-width="${fmt(0.6 * k)}" stroke-linejoin="round"/>`)
      out.push(`<path d="${pieceToPathD(p)}" fill="none" stroke="#000" stroke-width="${fmt(0.3 * k)}" stroke-dasharray="${fmt(4 * k)} ${fmt(2 * k)}"/>`)
    } else {
      out.push(`<path d="${pieceToPathD(p)}" fill="none" stroke="#000" stroke-width="${fmt(0.6 * k)}" stroke-linejoin="round"/>`)
    }
    for (const path of lines ? (p.internalPaths ?? []) : []) {
      if (path.length < 2) continue
      out.push(`<path d="${pieceToPathD({ ...p, points: path, closed: false })}" fill="none" stroke="#555" stroke-width="${fmt(0.3 * k)}" stroke-dasharray="${fmt(1.5 * k)} ${fmt(1.5 * k)}"/>`)
    }
    for (const dart of lines ? (p.darts ?? []) : []) {
      const w = dartWedge(p, dart)
      if (!w) continue
      out.push(`<path d="M ${fmt(w.leg1.x)} ${fmt(w.leg1.y)} L ${fmt(w.dartPoint.x)} ${fmt(w.dartPoint.y)} L ${fmt(w.leg2.x)} ${fmt(w.leg2.y)}" fill="none" stroke="${ink}" stroke-width="${fmt(0.4 * k)}" stroke-linejoin="round"/>`)
    }
    if (lines && o.includeNotches) {
      for (const n of p.notches ?? []) {
        const seg = notchLine(p, n)
        if (!seg) continue
        out.push(`<path d="M ${fmt(seg.a.x)} ${fmt(seg.a.y)} L ${fmt(seg.b.x)} ${fmt(seg.b.y)}" stroke="${ink}" stroke-width="${fmt(0.5 * k)}"/>`)
      }
    }
    if (!marks) continue
    if (o.includeGrainlines && p.grainLine) {
      const { from, to } = p.grainLine
      const len = Math.hypot(to.x - from.x, to.y - from.y)
      if (len > 1e-6) {
        const ux = (to.x - from.x) / len
        const uy = (to.y - from.y) / len
        const ah = 4 * k
        const head = (tip: XY, dir: 1 | -1) => {
          const bx = tip.x - ux * ah * dir
          const by = tip.y - uy * ah * dir
          return `M ${fmt(bx - uy * ah * 0.5)} ${fmt(by + ux * ah * 0.5)} L ${fmt(tip.x)} ${fmt(tip.y)} L ${fmt(bx + uy * ah * 0.5)} ${fmt(by - ux * ah * 0.5)}`
        }
        out.push(`<path d="M ${fmt(from.x)} ${fmt(from.y)} L ${fmt(to.x)} ${fmt(to.y)} ${head(to, 1)} ${head(from, -1)}" fill="none" stroke="#000" stroke-width="${fmt(0.4 * k)}" stroke-linecap="round" stroke-linejoin="round"/>`)
      }
    }
    for (const a of p.pieceAnnotations ?? []) {
      if (!a.text?.trim()) continue
      out.push(`<text x="${fmt(a.x)}" y="${fmt(a.y)}" font-size="${fmt(2.6 * k)}" fill="#333" font-family="Helvetica, Arial, sans-serif">${escapeHtml(tName(a.text))}</text>`)
    }
    if (o.includePieceLabels) {
      const b = getBoundsForPieces([p])
      const w = b.maxX - b.minX
      const h = b.maxY - b.minY
      const fs = Math.max(3.5 * k, Math.min(8 * k, w * 0.07, h * 0.1))
      const name = pieceDisplayName(p.name)
      const bits: string[] = []
      const size = o.sizeLabel ? sizeLabelFor(p, o.baseSize, o.sizeLabel) : (p.labelSize ?? '').trim()
      if (size) bits.push(/,/.test(size) ? tr('Sizes {0}', size) : sizeText(size))
      bits.push(cutText(p))
      // Text box (Helvetica ≈ 0.55 em a character): name line plus the smaller line under it.
      const boxW = Math.max(name.length * fs * 0.6, bits.join(' · ').length * fs * 0.62 * 0.55) + fs * 0.6
      const boxH = fs * 2.2
      const spot = pieceLabelSpot(p, boxW, boxH)
      // The spot is the box centre; the name's baseline sits a little above it.
      const cx = spot.x
      const cy = spot.y - fs * 0.3
      out.push(
        `<text x="${fmt(cx)}" y="${fmt(cy)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" fill="#000">` +
          `<tspan x="${fmt(cx)}" font-size="${fmt(fs)}" font-weight="bold">${escapeHtml(name)}</tspan>` +
          `<tspan x="${fmt(cx)}" dy="${fmt(fs * 1.15)}" font-size="${fmt(fs * 0.62)}">${escapeHtml(bits.join(' · '))}</tspan>` +
          `</text>`
      )
    }
  }
  return out.join('\n')
}

const SQUARE_ID = '__ps_test_square__'

/** How one size's line is drawn when several sizes are printed nested. */
export interface SizeLineStyle {
  color: string
  /** Dash pattern on paper, mm (empty = solid). Tells sizes apart on a black-and-white printer. */
  dash: number[]
}

const SIZE_STYLES: SizeLineStyle[] = [
  { color: '#000000', dash: [] },
  { color: '#c0392b', dash: [5, 1.6] },
  { color: '#1f5fbf', dash: [1.2, 1.2] },
  { color: '#2e8b57', dash: [5, 1.4, 1.2, 1.4] },
  { color: '#8e44ad', dash: [2.6, 1.4] },
  { color: '#d35400', dash: [5, 1.4, 1.2, 1.4, 1.2, 1.4] },
  { color: '#16838f', dash: [8, 2] },
  { color: '#7f6000', dash: [0.6, 1.6] },
]

export function sizeLineStyle(index: number): SizeLineStyle {
  return SIZE_STYLES[index % SIZE_STYLES.length]
}

/** A small key of the sizes' lines, `width` mm wide at most, anchored at its right end. */
function sizeLegendSvg(sizes: string[], xRight: number, y: number, fs: number): string {
  const sample = 7
  const items = sizes.map((s, i) => ({ s, st: sizeLineStyle(i), w: sample + 1.5 + s.length * fs * 0.6 + 4 }))
  let x = xRight - items.reduce((a, it) => a + it.w, 0)
  return items
    .map((it) => {
      const dash = it.st.dash.length ? ` stroke-dasharray="${it.st.dash.map(fmt).join(' ')}"` : ''
      const g =
        `<line x1="${fmt(x)}" y1="${fmt(y - fs * 0.35)}" x2="${fmt(x + sample)}" y2="${fmt(y - fs * 0.35)}" stroke="${it.st.color}" stroke-width="0.45"${dash}/>` +
        `<text x="${fmt(x + sample + 1.5)}" y="${fmt(y)}" font-size="${fmt(fs)}" font-weight="bold" font-family="Helvetica, Arial, sans-serif" fill="${it.st.color}">${escapeHtml(it.s)}</text>`
      x += it.w
      return g
    })
    .join('')
}

/** Bounds of what actually gets printed: the cutting outlines when seam allowance is shown. */
function printBounds(pieces: PatternPiece[], includeSeamAllowance: boolean) {
  return getBoundsForPieces(includeSeamAllowance ? pieces.map(cutOutline) : pieces)
}

/**
 * Re-arranges pieces (pattern mm) so the printed pattern needs as few pages as possible: tries
 * each plausible number of page columns, nests the cut outlines into that strip width, and keeps
 * the arrangement with the fewest pages (ties: fewer columns). Turning pieces is fine on paper —
 * the grainline is printed with them.
 */
function packForPages(
  pieces: PatternPiece[],
  o: {
    paper: { w: number; h: number }
    marginMm: number
    overlapMm: number
    scale: number
    pad: number
    includeSeamAllowance: boolean
    squareMm: { w: number; h: number } | null
  }
): {
  pieces: PatternPiece[]
  square: { x: number; y: number; w: number; h: number } | null
  pages: number
  /** Places another version of piece i (another size) exactly where piece i went. */
  place: (i: number, p: PatternPiece) => PatternPiece
} | null {
  const cuts = pieces.map((p) => (o.includeSeamAllowance ? cutOutline(p) : p))
  const all = o.squareMm
    ? [
        ...cuts,
        {
          id: SQUARE_ID,
          name: '',
          closed: true,
          // Keep it upright: its caption needs the space below the square.
          grainLineLocked: true,
          notches: [],
          points: [
            { id: 'sq0', x: 0, y: 0 },
            { id: 'sq1', x: o.squareMm.w, y: 0 },
            { id: 'sq2', x: o.squareMm.w, y: o.squareMm.h },
            { id: 'sq3', x: 0, y: o.squareMm.h },
          ],
        } as PatternPiece,
      ]
    : cuts
  const probe = computeTileGrid({ contentWmm: 1, contentHmm: 1, paper: o.paper, marginMm: o.marginMm, overlapMm: o.overlapMm })
  const gap = 6 / o.scale
  const minDim = Math.max(
    ...all.map((p) => {
      const bb = getBounds(p)
      return Math.min(bb.maxX - bb.minX, bb.maxY - bb.minY)
    })
  )
  let best: { pages: number; cols: number; placements: Placement[] } | null = null
  for (let cols = 1; cols <= 8; cols++) {
    const stripContent = cols * probe.usableW - (cols - 1) * probe.overlapMm
    const sheetW = (stripContent - 2 * o.pad) / o.scale
    if (sheetW < minDim + 2 * gap) continue
    const placements = autoNestBest({ pieces: all, sheetWidthMm: sheetW, gapMm: gap, rotationAllowed: true })
    let maxX = 0
    let maxY = 0
    for (const p of all) {
      const pl = placements.find((q) => q.pieceId === p.id)
      if (!pl) continue
      const bb = getBounds(applyPlacement(p, pl))
      maxX = Math.max(maxX, bb.maxX)
      maxY = Math.max(maxY, bb.maxY)
    }
    if (maxX > sheetW + 0.5) continue // a piece didn't fit this strip
    const grid = computeTileGrid({
      contentWmm: maxX * o.scale + 2 * o.pad,
      contentHmm: maxY * o.scale + 2 * o.pad,
      paper: o.paper,
      marginMm: o.marginMm,
      overlapMm: o.overlapMm,
    })
    const pages = grid.rows * grid.cols
    if (!best || pages < best.pages) best = { pages, cols, placements }
  }
  if (!best) return null
  const byId = new Map(best.placements.map((p) => [p.pieceId, p]))
  const out: PatternPiece[] = []
  pieces.forEach((p, i) => {
    const pl = byId.get(p.id)
    out.push(pl ? applyPlacement(p, pl, centerOf(cuts[i])) : p)
  })
  let square: { x: number; y: number; w: number; h: number } | null = null
  if (o.squareMm) {
    const sqPiece = all[all.length - 1]
    const pl = byId.get(SQUARE_ID)
    if (pl) {
      const bb = getBounds(applyPlacement(sqPiece, pl))
      square = { x: bb.minX, y: bb.minY, w: bb.maxX - bb.minX, h: bb.maxY - bb.minY }
    }
  }
  const place = (i: number, p: PatternPiece) => {
    const pl = byId.get(pieces[i]?.id)
    return pl ? applyPlacement(p, pl, centerOf(cuts[i])) : p
  }
  return { pieces: out, square, pages: best.pages, place }
}

export function buildTiledPrintSvgsFromPieces(opts: TiledPrintOptions): TiledPrintResult {
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeTilePieceLabels = opts.includeTilePieceLabels ?? true
  const includeCutLines = opts.includeCutLines ?? true
  const includeRegistrationMarks = opts.includeRegistrationMarks ?? true
  const scale = Math.max(0.1, Math.min(5, (Number(opts.scalePercent) || 100) / 100))
  const paper = paperSizeMm(opts.paperSize)
  const pad = 3 // mm of air around the pattern so nothing touches page A1's border

  const source = opts.pieces.filter((p) => p.points.length > 0)
  const gradeTo = (size: string) => source.map((p) => (size === opts.grading.baseSize ? p : applyGradingToPiece(p, opts.grading, size)))
  // Nested sizes in the grading table's order, smallest first.
  const order = opts.grading.sizes.includes(opts.grading.baseSize) ? opts.grading.sizes : [opts.grading.baseSize, ...opts.grading.sizes]
  const wanted = (opts.sizeNames ?? []).filter((sz, i, a) => a.indexOf(sz) === i)
  const sizes =
    wanted.length > 1 ? [...wanted].sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999)) : [opts.sizeName]
  const multi = sizes.length > 1
  const sets = sizes.map(gradeTo)
  // Pack (and print labels and grainlines on) the biggest version of each piece.
  const area = (p: PatternPiece) => {
    const bb = getBoundsForPieces([includeSeamAllowance ? cutOutline(p) : p])
    return (bb.maxX - bb.minX) * (bb.maxY - bb.minY)
  }
  const graded = multi ? source.map((_, i) => sets.reduce((best, set) => (area(set[i]) > area(best) ? set[i] : best), sets[0][i])) : sets[0]
  const totalArea = (set: PatternPiece[]) => set.reduce((t, p) => t + area(p), 0)
  const primaryIndex = multi ? sets.reduce((bi, set, i) => (totalArea(set) > totalArea(sets[bi]) ? i : bi), 0) : 0
  const primary = sets[primaryIndex]
  const sq = testSquareSpec(opts.units ?? 'cm')
  const wantSquare = opts.includeTestSquare ?? true
  const packed = (opts.packPieces ?? true) && graded.length > 0
    ? packForPages(graded, {
        paper,
        marginMm: opts.marginMm ?? 10,
        overlapMm: opts.overlapMm ?? 0,
        scale,
        pad,
        includeSeamAllowance,
        // The square (plus its caption) is nested like a piece, so it always gets a spot.
        squareMm: wantSquare ? { w: sq.sizeMm + 4, h: sq.sizeMm + 12 } : null,
      })
    : null
  // Keep the canvas arrangement when packing doesn't actually save paper.
  const asDrawnPages = (() => {
    const bb = printBounds(graded, includeSeamAllowance)
    const g = computeTileGrid({
      contentWmm: Math.max(1, bb.maxX - bb.minX) * scale + pad * 2,
      contentHmm: Math.max(1, bb.maxY - bb.minY) * scale + pad * 2,
      paper,
      marginMm: opts.marginMm ?? 10,
      overlapMm: opts.overlapMm ?? 0,
    })
    return g.rows * g.cols
  })()
  const usePacked = packed != null && packed.pages <= asDrawnPages
  const sizedPieces = usePacked ? packed.pieces : graded
  const sizedSets = multi ? sets.map((set) => (usePacked ? set.map((p, i) => packed.place(i, p)) : set)) : [sizedPieces]
  const everything = sizedSets.flat()
  const b = printBounds(everything, includeSeamAllowance)
  if (usePacked && packed.square) {
    b.minX = Math.min(b.minX, packed.square.x)
    b.minY = Math.min(b.minY, packed.square.y)
    b.maxX = Math.max(b.maxX, packed.square.x + packed.square.w)
    b.maxY = Math.max(b.maxY, packed.square.y + packed.square.h)
  }
  const contentW = Math.max(1, b.maxX - b.minX) * scale + pad * 2
  const contentH = Math.max(1, b.maxY - b.minY) * scale + pad * 2
  const grid = computeTileGrid({
    contentWmm: contentW,
    contentHmm: contentH,
    paper,
    marginMm: opts.marginMm ?? 10,
    overlapMm: opts.overlapMm ?? 0,
  })
  const toContent = (pt: XY): XY => ({ x: (pt.x - b.minX) * scale + pad, y: (pt.y - b.minY) * scale + pad })
  /** Pattern mm → content mm, as an SVG transform. */
  const contentTransform = `translate(${fmt(pad)} ${fmt(pad)}) scale(${fmt(scale)}) translate(${fmt(-b.minX)} ${fmt(-b.minY)})`

  const drawOpts = {
    includeSeamAllowance,
    includeGrainlines: opts.includeGrainlines ?? true,
    includeNotches: opts.includeNotches ?? true,
    includePieceLabels: opts.includePieceLabels ?? true,
    sizeLabel: multi ? sizes.join(', ') : opts.sizeName,
    baseSize: opts.grading.baseSize,
    k: 1 / scale,
  }
  // Nested: the biggest size underneath, so the smaller lines are drawn on top of it.
  const art = multi
    ? [...sizedSets.map((set, i) => ({ set, i }))]
        .reverse()
        .map(({ set, i }) => piecesSvg(set, { ...drawOpts, sizeStyle: sizeLineStyle(i), only: 'lines' }))
        .join('\n') + piecesSvg(sizedPieces, { ...drawOpts, only: 'marks' })
    : piecesSvg(sizedPieces, drawOpts)
  const outlines = everything.map((p) => cutPolygon(p, includeSeamAllowance).map(toContent))

  // Test square: first free spot on A1, else on any page.
  let square: { x: number; y: number; page: string } | null = null
  const sqSize = sq.sizeMm * scale
  if (wantSquare) {
    const obstacles = outlines
    outer: for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const o = tileOrigin(grid, r, c)
        const local = obstacles.map((poly) => poly.map((pt) => ({ x: pt.x - o.x, y: pt.y - o.y })))
        const spot = findFreeSpotOnFirstPage({ grid, obstacles: local, boxW: sqSize, boxH: sqSize + 9 })
        if (spot) {
          square = { x: spot.x + o.x, y: spot.y + o.y, page: pageName(r, c) }
          break outer
        }
        // Page A1 is where people look first; failing that, use the spot packing reserved.
        if (r === 0 && c === 0 && usePacked && packed.square) {
          const at = toContent({ x: packed.square.x + 2, y: packed.square.y + 2 })
          const pr = Math.min(grid.rows - 1, Math.max(0, Math.floor(at.y / grid.stepY)))
          const pc = Math.min(grid.cols - 1, Math.max(0, Math.floor(at.x / grid.stepX)))
          square = { ...at, page: pageName(pr, pc) }
          break outer
        }
      }
    }
  }
  const squareSvg = square
    ? `<g>` +
      `<rect x="${fmt(square.x)}" y="${fmt(square.y)}" width="${fmt(sqSize)}" height="${fmt(sqSize)}" fill="none" stroke="#000" stroke-width="0.5"/>` +
      `<text x="${fmt(square.x + sqSize / 2)}" y="${fmt(square.y + sqSize / 2 - 1)}" text-anchor="middle" font-size="3.4" font-weight="bold" font-family="Helvetica, Arial, sans-serif">${sq.caption}</text>` +
      `<text x="${fmt(square.x + sqSize / 2)}" y="${fmt(square.y + sqSize / 2 + 4)}" text-anchor="middle" font-size="2.4" font-family="Helvetica, Arial, sans-serif" fill="#333">${scale === 1 ? 'measure me first' : `at ${Math.round(scale * 100)}% scale`}</text>` +
      `<text x="${fmt(square.x)}" y="${fmt(square.y + sqSize + 4.5)}" font-size="2.4" font-family="Helvetica, Arial, sans-serif" fill="#333">If this square is the wrong size, print at “Actual size” / 100%.</text>` +
      `</g>`
    : ''

  // Blank pages (nothing of the pattern on them) are not printed.
  const hasContent = tilesWithContent(
    grid,
    outlines,
    square ? [{ x: square.x, y: square.y, w: sqSize, h: sqSize + 9 }] : []
  )
  const printed = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < grid.rows && c < grid.cols && hasContent[r * grid.cols + c]
  const printedIndex: number[] = []
  {
    let k = 0
    for (const used of hasContent) printedIndex.push(used ? k++ : -1)
  }
  const total = hasContent.filter(Boolean).length
  const skipped = grid.rows * grid.cols - total
  const pageNames: string[] = []
  const svgs: string[] = []
  const m = grid.marginMm
  const title = (opts.title ?? '').trim()
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (!printed(r, c)) continue
      const name = pageName(r, c)
      pageNames.push(name)
      const o = tileOrigin(grid, r, c)
      const clipId = `ps-clip-${r}-${c}`
      const parts: string[] = []
      parts.push(`<defs><clipPath id="${clipId}"><rect x="${fmt(m)}" y="${fmt(m)}" width="${fmt(grid.usableW)}" height="${fmt(grid.usableH)}"/></clipPath></defs>`)
      if (includeTilePieceLabels) {
        // Big faint page name behind the drawing, so loose pages are easy to sort.
        const fs = Math.min(grid.usableW, grid.usableH) * 0.22
        parts.push(`<text x="${fmt(paper.w / 2)}" y="${fmt(paper.h / 2 + fs * 0.35)}" text-anchor="middle" font-size="${fmt(fs)}" font-weight="bold" font-family="Helvetica, Arial, sans-serif" fill="#000" fill-opacity="0.07">${name}</text>`)
      }
      parts.push(
        `<g clip-path="url(#${clipId})"><g transform="translate(${fmt(m - o.x)} ${fmt(m - o.y)})">` +
          `<g transform="${contentTransform}">${art}</g>${squareSvg}</g></g>`
      )
      if (includeCutLines) {
        parts.push(`<rect x="${fmt(m)}" y="${fmt(m)}" width="${fmt(grid.usableW)}" height="${fmt(grid.usableH)}" fill="none" stroke="#888" stroke-width="0.25"/>`)
      }
      if (grid.overlapMm > 0) {
        if (c < grid.cols - 1) {
          const x = m + grid.stepX
          parts.push(`<path d="M ${fmt(x)} ${fmt(m)} V ${fmt(m + grid.usableH)}" stroke="#888" stroke-width="0.25" stroke-dasharray="2 1.5"/>`)
        }
        if (r < grid.rows - 1) {
          const y = m + grid.stepY
          parts.push(`<path d="M ${fmt(m)} ${fmt(y)} H ${fmt(m + grid.usableW)}" stroke="#888" stroke-width="0.25" stroke-dasharray="2 1.5"/>`)
        }
      }
      if (includeRegistrationMarks) {
        const s = Math.min(6, m * 0.8)
        if (s > 1) {
          const x0 = m
          const y0 = m
          const x1 = m + grid.usableW
          const y1 = m + grid.usableH
          parts.push(
            `<path d="M ${fmt(x0 - s)} ${fmt(y0)} H ${fmt(x0)} V ${fmt(y0 - s)} M ${fmt(x1 + s)} ${fmt(y0)} H ${fmt(x1)} V ${fmt(y0 - s)} M ${fmt(x1 + s)} ${fmt(y1)} H ${fmt(x1)} V ${fmt(y1 + s)} M ${fmt(x0 - s)} ${fmt(y1)} H ${fmt(x0)} V ${fmt(y1 + s)}" fill="none" stroke="#000" stroke-width="0.3"/>`
          )
        }
      }
      if (includeTilePieceLabels && m >= 5) {
        const fs = Math.min(3, m * 0.4)
        const header = [title, multi ? tr('Sizes {0}', sizes.join(', ')) : opts.sizeName ? sizeText(opts.sizeName) : '', tr('Page {0} ({1} of {2})', name, printedIndex[r * grid.cols + c] + 1, total)]
          .filter(Boolean)
          .join(' · ')
        parts.push(`<text x="${fmt(m)}" y="${fmt(m - fs * 0.6)}" font-size="${fmt(fs)}" font-family="Helvetica, Arial, sans-serif" fill="#444">${escapeHtml(header)}</text>`)
        if (multi) parts.push(sizeLegendSvg(sizes, paper.w - m, m - fs * 0.6, fs))
        const hint = (txt: string, x: number, y: number, rot = 0) =>
          `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="middle" font-size="${fmt(fs)}" font-weight="bold" font-family="Helvetica, Arial, sans-serif" fill="#444"${rot ? ` transform="rotate(${rot} ${fmt(x)} ${fmt(y)})"` : ''}>${txt}</text>`
        if (printed(r, c + 1)) parts.push(hint(`${pageName(r, c + 1)} →`, paper.w - m / 2, paper.h / 2, 90))
        if (printed(r, c - 1)) parts.push(hint(`← ${pageName(r, c - 1)}`, m / 2, paper.h / 2, -90))
        if (printed(r + 1, c)) parts.push(hint(`↓ ${pageName(r + 1, c)}`, paper.w / 2, paper.h - m / 2 + fs * 0.35))
      }
      svgs.push(
        `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(paper.w)}mm" height="${fmt(paper.h)}mm" viewBox="0 0 ${fmt(paper.w)} ${fmt(paper.h)}">\n${parts.join('\n')}\n</svg>`
      )
    }
  }

  // Overview: the whole pattern with the page grid on top.
  const ovW = (grid.cols - 1) * grid.stepX + grid.usableW
  const ovH = (grid.rows - 1) * grid.stepY + grid.usableH
  const cells: string[] = []
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const o = tileOrigin(grid, r, c)
      const fs = Math.min(grid.usableW, grid.usableH) * 0.16
      if (!printed(r, c)) {
        // Not printed: a faint dashed outline so the grid still reads, no page name.
        cells.push(
          `<rect x="${fmt(o.x)}" y="${fmt(o.y)}" width="${fmt(grid.usableW)}" height="${fmt(grid.usableH)}" fill="#000" fill-opacity="0.04" stroke="#999" stroke-dasharray="${fmt(Math.max(ovW, ovH) / 120)}" stroke-width="${fmt(Math.max(ovW, ovH) / 800)}"/>`
        )
        continue
      }
      cells.push(
        `<g data-page="${printedIndex[r * grid.cols + c]}" class="ps-ov-page">` +
          `<rect x="${fmt(o.x)}" y="${fmt(o.y)}" width="${fmt(grid.usableW)}" height="${fmt(grid.usableH)}" fill="#0c9c90" fill-opacity="0" stroke="#0c9c90" stroke-width="${fmt(Math.max(ovW, ovH) / 400)}"/>` +
          `<text x="${fmt(o.x + grid.usableW / 2)}" y="${fmt(o.y + grid.usableH / 2 + fs * 0.35)}" text-anchor="middle" font-size="${fmt(fs)}" font-weight="bold" font-family="Helvetica, Arial, sans-serif" fill="#0c9c90" fill-opacity="0.55">${pageName(r, c)}</text>` +
          `</g>`
      )
    }
  }
  const ovArt = piecesSvg(sizedPieces, {
    includeSeamAllowance,
    includeGrainlines: false,
    includeNotches: false,
    includePieceLabels: false,
    sizeLabel: '',
    baseSize: opts.grading.baseSize,
    k: 3 / scale,
  })
  const overviewSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(-2)} ${fmt(-2)} ${fmt(ovW + 4)} ${fmt(ovH + 4)}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block">` +
    `<rect x="0" y="0" width="${fmt(ovW)}" height="${fmt(ovH)}" fill="#fff"/>` +
    `<g transform="${contentTransform}">${ovArt}</g>` +
    (square ? `<rect x="${fmt(square.x)}" y="${fmt(square.y)}" width="${fmt(sqSize)}" height="${fmt(sqSize)}" fill="#000" fill-opacity="0.15" stroke="#000" stroke-width="${fmt(ovW / 500)}"/>` : '') +
    cells.join('') +
    `</svg>`

  const units = opts.units ?? 'cm'
  const cuttingList = cuttingListFor(primary)
  const fabricFor = (set: PatternPiece[]) =>
    commonFabricWidths(units).map((w) => ({
      widthLabel: w.label,
      lengthMm: estimateFabricLengthMm(set, w.mm, { folded: true }),
    }))
  const fabricBySize = sets.map((set, i) => ({ size: sizes[i], fabric: fabricFor(set) }))
  const fabric = fabricBySize[primaryIndex].fabric
  const interfacingMm = estimateInterfacingMm(primary)
  const homePaper = opts.paperSize !== 'A0' && opts.paperSize !== 'A1'
  const assemblySvg =
    (opts.includeAssemblyPage ?? true) && total > 1 && homePaper
      ? buildAssemblySvg({
          paper,
          marginMm: m,
          grid,
          title: title || tr('Pattern'),
          printed,
          mapArt: `<g transform="${contentTransform}">${ovArt}</g>`,
          testSquarePage: square?.page ?? null,
          pieces: pagesForPieces(
            grid,
            sizedPieces.filter((p) => p.closed && p.points.length >= 3).map((p) => ({ name: (p.name ?? '').trim() || 'Piece', poly: cutPolygon(p, includeSeamAllowance).map(toContent) })),
            printed
          ),
        })
      : null
  const cuttingLayoutSvg =
    (opts.includeCuttingLayoutPage ?? true) && homePaper && primary.some((p) => p.closed && p.points.length >= 3)
      ? buildCuttingLayoutSvg({
          paper,
          marginMm: m,
          title: title || tr('Pattern'),
          sizeLine: multi ? tr('{0} (the largest printed)', sizeText(sizes[primaryIndex])) : sizeText(opts.sizeName),
          pieces: primary,
          widths: commonFabricWidths(units),
          units,
        })
      : null
  const coverSvg =
    opts.includeCoverPage ?? true
      ? buildCoverSvg({
          paper,
          marginMm: m,
          title: title || tr('Pattern'),
          sizeName: opts.sizeName,
          sizes: opts.grading.sizes,
          pageCount: total,
          skippedPages: skipped,
          rows: grid.rows,
          cols: grid.cols,
          scale,
          cuttingList,
          fabric,
          fabricBySize: multi ? fabricBySize : undefined,
          nestedSizes: multi ? sizes : undefined,
          extraPages: [assemblySvg ? tr('how to tape the pages') : '', cuttingLayoutSvg ? tr('how to lay out the fabric') : ''].filter(Boolean),
          interfacingMm,
          units,
          seamAllowanceMm: includeSeamAllowance ? commonSeamAllowanceMm(primary) : null,
          testSquarePage: square?.page ?? null,
          // The assembly page has the big map; without it, the cover carries a small one.
          mapSvg: assemblySvg
            ? ''
            : `<rect x="0" y="0" width="${fmt(ovW)}" height="${fmt(ovH)}" fill="#fff"/>` + `<g transform="${contentTransform}">${ovArt}</g>` + cells.join(''),
          mapW: ovW,
          mapH: ovH,
        })
      : null

  return {
    rows: grid.rows,
    cols: grid.cols,
    paper,
    svgs,
    overviewSvg,
    pageNames,
    testSquarePage: square?.page ?? null,
    coverSvg,
    cuttingList,
    fabric,
    interfacingMm,
    sizes,
    fabricBySize,
    assemblySvg,
    cuttingLayoutSvg,
  }
}

/** One line per piece: how many to cut and how. */
export function cuttingListFor(pieces: PatternPiece[]): CuttingListRow[] {
  return pieces
    .filter((p) => p.closed && p.points.length >= 3)
    .map((p) => {
      const n = Math.max(1, Math.round(p.cutCount ?? 1))
      let cut: string
      if (p.cutOnFold) cut = tr('Cut {0} on the fold', n)
      else if (n === 2) cut = tr('Cut 2 (a mirrored pair)')
      else if (n % 2 === 0) cut = tr('Cut {0} ({1} mirrored pairs)', n, n / 2)
      else cut = tr('Cut {0}', n)
      const i = interfacingCountOf(p)
      if (i) cut += ` · interfacing: ${i}${p.cutOnFold ? ' on the fold' : ''}`
      return { name: p.name?.trim() || 'Piece', cut }
    })
}

function commonSeamAllowanceMm(pieces: PatternPiece[]): number | null {
  const counts = new Map<number, number>()
  for (const p of pieces) {
    const v = p.seamAllowance?.defaultMm ?? p.seamAllowanceMm
    if (v != null && v > 0) counts.set(v, (counts.get(v) ?? 0) + 1)
  }
  let best: number | null = null
  let bestN = 0
  for (const [v, n] of counts) if (n > bestN) [best, bestN] = [v, n]
  return best
}

function formatLen(mm: number, units: 'mm' | 'cm' | 'in'): string {
  if (units === 'in') {
    const eighths = Math.round(mm / 25.4 * 8)
    const w = Math.floor(eighths / 8)
    const f = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][eighths % 8]
    return `${w || !f ? w : ''}${f}″`
  }
  return `${decimal(+(mm / 10).toFixed(1))} cm`
}

function buildCoverSvg(o: {
  paper: { w: number; h: number }
  marginMm: number
  title: string
  sizeName: string
  sizes: string[]
  pageCount: number
  /** Blank pages of the grid that are not printed. */
  skippedPages?: number
  rows: number
  cols: number
  scale: number
  cuttingList: CuttingListRow[]
  fabric: { widthLabel: string; lengthMm: number | null }[]
  /** Nested sizes: fabric needed for each. */
  fabricBySize?: { size: string; fabric: { widthLabel: string; lengthMm: number | null }[] }[]
  nestedSizes?: string[]
  /** Other help pages in this print ("how to tape the pages"…). */
  extraPages?: string[]
  interfacingMm?: number | null
  units: 'mm' | 'cm' | 'in'
  seamAllowanceMm: number | null
  testSquarePage: string | null
  mapSvg: string
  mapW: number
  mapH: number
}): string {
  const FONT = 'font-family="Helvetica, Arial, sans-serif"'
  const x0 = o.marginMm + 4
  const w = o.paper.w - x0 * 2
  const out: string[] = []
  let y = o.marginMm + 10
  const text = (x: number, yy: number, size: number, body: string, extra = '') =>
    out.push(`<text x="${fmt(x)}" y="${fmt(yy)}" font-size="${size}" ${FONT} ${extra}>${body}</text>`)
  const heading = (label: string) => {
    y += 9
    text(x0, y, 4.2, escapeHtml(label), 'font-weight="bold"')
    out.push(`<line x1="${fmt(x0)}" y1="${fmt(y + 1.8)}" x2="${fmt(x0 + w)}" y2="${fmt(y + 1.8)}" stroke="#000" stroke-width="0.25"/>`)
    y += 7
  }

  text(x0, y, 8, escapeHtml(o.title), 'font-weight="bold"')
  y += 7
  const sizeLine = o.nestedSizes
    ? tr('Sizes {0}, nested', o.nestedSizes.join(', '))
    : o.sizes.length > 1
      ? tr('Size {0} (of {1})', o.sizeName, o.sizes.join(', '))
      : sizeText(o.sizeName)
  const scaleText = o.scale === 1 ? 'actual size' : `${Math.round(o.scale * 100)}% scale`
  text(
    x0,
    y,
    3.6,
    escapeHtml(`${sizeLine} · ${o.pageCount} ${o.pageCount === 1 ? 'page' : `pages (${o.rows} rows × ${o.cols})`} · ${scaleText}`),
    'fill="#444"'
  )

  heading(tr('Cutting list'))
  for (const row of o.cuttingList) {
    out.push(`<rect x="${fmt(x0)}" y="${fmt(y - 3.2)}" width="3.6" height="3.6" fill="none" stroke="#000" stroke-width="0.3"/>`)
    text(x0 + 6, y, 3.6, escapeHtml(row.name), 'font-weight="bold"')
    text(x0 + w * 0.45, y, 3.6, escapeHtml(row.cut))
    y += 6
  }
  y -= 1
  text(x0, y + 3, 3, tr('Mirrored pairs: fold the fabric right sides together and cut through both layers.'), 'fill="#444"')
  y += 3

  if (o.nestedSizes) {
    heading(tr('Your size’s line'))
    text(x0, y, 3.3, tr('Every size has its own line. Cut on the line of your size; the key is on every page.'), 'fill="#444"')
    y += 6
    out.push(sizeLegendSvg(o.nestedSizes, x0 + Math.min(w, o.nestedSizes.length * 26), y, 3.6))
    y += 3
  }
  heading(tr('Fabric needed'))
  if (o.fabricBySize) {
    // A small table: one row per size, one column per fabric width.
    o.fabricBySize[0].fabric.forEach((f, j) => text(x0 + 30 + j * 40, y, 3.2, escapeHtml(tr('{0} wide', f.widthLabel)), 'fill="#444"'))
    y += 5.5
    for (const row of o.fabricBySize) {
      text(x0, y, 3.6, escapeHtml(sizeText(row.size)), 'font-weight="bold"')
      row.fabric.forEach((f, j) => text(x0 + 30 + j * 40, y, 3.6, escapeHtml(f.lengthMm == null ? tr('too narrow') : formatFabricLength(f.lengthMm, o.units))))
      y += 5
    }
    y += 1
  } else {
    o.fabric.forEach((f, i) => {
      const x = x0 + i * 55
      text(x, y, 3.2, escapeHtml(tr('{0} wide', f.widthLabel)), 'fill="#444"')
      text(x, y + 5.5, 5, escapeHtml(f.lengthMm == null ? tr('too narrow') : formatFabricLength(f.lengthMm, o.units)), 'font-weight="bold"')
    })
    y += 11
  }
  text(x0, y, 3, tr('Fabric folded selvedge to selvedge, every piece on the grain. An estimate: buy a little extra for'), 'fill="#444"')
  y += 4
  text(x0, y, 3, tr('shrinkage, one-way prints or matching stripes.'), 'fill="#444"')
  y += 5
  if (o.interfacingMm != null) {
    const wide = o.units === 'in' ? '36″' : '90 cm'
    text(x0, y, 3.4, escapeHtml(tr('Interfacing, {0} wide, single layer: {1}', wide, formatFabricLength(o.interfacingMm, o.units))), 'font-weight="bold"')
    y += 5
  }
  text(
    x0,
    y,
    3.4,
    escapeHtml(
      o.seamAllowanceMm != null
        ? tr('Seam allowance ({0}) is included: cut on the solid line, sew on the dashed line.', formatLen(o.seamAllowanceMm, o.units))
        : tr('Seam allowance is NOT included: add it around each piece when you cut.')
    )
  )

  if (o.pageCount > 1) {
    heading(tr('Putting the pages together'))
    const steps = [
      o.testSquarePage
        ? tr('Print page {0} first and measure the test square. Wrong size? Print at “Actual size” / 100%.', o.testSquarePage)
        : tr('Print at “Actual size” / 100%, never “Fit to page”.'),
      tr('Trim each page on its left and top line, then match it to its neighbour and tape.'),
      tr('Pages are named like a spreadsheet: A1, A2… across, B1, B2… on the next row.'),
      ...(o.skippedPages
        ? [tn(o.skippedPages, '{0} blank page is left out to save paper (grey on the map).', '{0} blank pages are left out to save paper (grey on the map).')]
        : []),
    ]
    if (o.extraPages?.length) steps.push(tr('The next pages show {0}.', o.extraPages.join(tr(' and '))))
    steps.forEach((t, i) => {
      text(x0, y, 3.3, `${i + 1}.`, 'font-weight="bold"')
      text(x0 + 5, y, 3.3, escapeHtml(t))
      y += 5.2
    })
    y += 1
    const boxH = o.paper.h - o.marginMm - 4 - y
    if (boxH > 30 && o.mapSvg) {
      out.push(
        `<svg x="${fmt(x0)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(boxH)}" viewBox="${fmt(-2)} ${fmt(-2)} ${fmt(o.mapW + 4)} ${fmt(o.mapH + 4)}" preserveAspectRatio="xMidYMin meet">${o.mapSvg}</svg>`
      )
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(o.paper.w)}mm" height="${fmt(o.paper.h)}mm" viewBox="0 0 ${fmt(o.paper.w)} ${fmt(o.paper.h)}">\n<rect width="100%" height="100%" fill="#fff"/>\n${out.join('\n')}\n</svg>`
}

export function printPatternTiledFromPieces(opts: TiledPrintOptions & { title: string }) {
  const { paper, svgs: patternSvgs, coverSvg, assemblySvg, cuttingLayoutSvg } = buildTiledPrintSvgsFromPieces(opts)
  const svgs = [coverSvg, assemblySvg, cuttingLayoutSvg, ...patternSvgs].filter((x): x is string => !!x)
  const pages = svgs.map((svg) => `\n<div class="page">\n${svg.replace(/^<\?xml[^>]*>\s*/, '')}\n</div>\n`)
  const html = `<!doctype html>\n<html>\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title>${escapeHtml(opts.title)}</title>\n    <style>\n      @page { size: ${paper.css}; margin: 0; }\n      html, body { margin: 0; padding: 0; background: #fff; }\n      .page { break-after: page; page-break-after: always; }\n      .page:last-child { break-after: auto; page-break-after: auto; }\n      svg { display: block; }\n    </style>\n  </head>\n  <body>\n    ${pages.join('')}\n    <script>\n      window.addEventListener('load', () => {\n        window.focus();\n        window.print();\n      });\n      window.addEventListener('afterprint', () => window.close());\n    </script>\n  </body>\n</html>`
  openPrintWindow(html, opts.title)
}

export function printSvg1to1(opts: { title: string; svgString: string }) {
  const safeTitle = escapeHtml(opts.title)
  const vbMatch = opts.svgString.match(/viewBox\\s*=\\s*["']([^"']+)["']/i)
  const viewBox = vbMatch?.[1]?.trim() ?? null
  const parts = viewBox ? viewBox.split(/[\\s,]+/).map(Number) : []
  const vbW = parts.length === 4 && Number.isFinite(parts[2]) ? parts[2] : null
  const vbH = parts.length === 4 && Number.isFinite(parts[3]) ? parts[3] : null

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <style>
      html, body { margin: 0; padding: 0; background: #fff; }
      svg { display: block; }
      @media print {
        html, body { margin: 0; padding: 0; }
      }
    </style>
  </head>
  <body>
    ${opts.svgString}
    <script>
      window.addEventListener('load', () => {
        const svg = document.querySelector('svg');
        if (svg) {
          const vbW = ${vbW ?? 'null'};
          const vbH = ${vbH ?? 'null'};
          if (vbW && vbH) {
            svg.setAttribute('width', vbW + 'mm');
            svg.setAttribute('height', vbH + 'mm');
          }
        }
        window.focus();
        window.print();
      });
      window.addEventListener('afterprint', () => window.close());
    </script>
  </body>
</html>`

  openPrintWindow(html, opts.title)
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}
