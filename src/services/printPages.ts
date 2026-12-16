/**
 * Extra printed pages that help at home:
 *
 * - "Putting the pages together": a large map of the printed pages with the order to tape them
 *   in and the edges to trim, a drawing of one join, and which pages each piece is on (so a
 *   single piece can be reprinted, or taped up on its own).
 * - "Laying out the fabric": the pieces laid on folded fabric, for each common fabric width,
 *   the way the instruction sheet of a bought pattern shows it.
 */
import type { PatternPiece } from '../types/visual'
import { flattenPoints, getBounds } from './visualEngine'
import { pageName, tileOrigin, tilesWithContent, type TileGrid } from './printTiling'
import { applyPlacement, centerOf } from './layout/placement'
import { formatFabricLength, layoutCopies, layoutWidthMm, nestForCutting } from './layout/cutting'
import { t as tr, tn } from '../i18n'

type XY = { x: number; y: number }

const FONT = 'font-family="Helvetica, Arial, sans-serif"'
const ACCENT = '#0c7f75'

function fmt(n: number): string {
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '0'
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function page(paper: { w: number; h: number }, body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(paper.w)}mm" height="${fmt(paper.h)}mm" viewBox="0 0 ${fmt(paper.w)} ${fmt(paper.h)}">\n<rect width="100%" height="100%" fill="#fff"/>\n${body}\n</svg>`
}

/** Words wrapped to lines of at most `chars` characters. */
function wrap(text: string, chars: number): string[] {
  const out: string[] = []
  let line = ''
  for (const w of text.split(/\s+/)) {
    if (line && (line + ' ' + w).length > chars) {
      out.push(line)
      line = w
    } else line = line ? `${line} ${w}` : w
  }
  if (line) out.push(line)
  return out
}

/** For each piece, the names of the printed pages it is on. */
export function pagesForPieces(grid: TileGrid, outlines: { name: string; poly: XY[] }[], printed: (r: number, c: number) => boolean): { name: string; pages: string[] }[] {
  return outlines.map((o) => {
    const hit = tilesWithContent(grid, [o.poly], [])
    const pages: string[] = []
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) if (hit[r * grid.cols + c] && printed(r, c)) pages.push(pageName(r, c))
    }
    return { name: o.name, pages }
  })
}

export function buildAssemblySvg(o: {
  paper: { w: number; h: number }
  marginMm: number
  grid: TileGrid
  title: string
  printed: (r: number, c: number) => boolean
  /** The faint pattern on the map, in content mm. */
  mapArt: string
  testSquarePage: string | null
  pieces: { name: string; pages: string[] }[]
}): string {
  const { paper, grid } = o
  const x0 = o.marginMm + 4
  const w = paper.w - x0 * 2
  const out: string[] = []
  let y = o.marginMm + 10
  const text = (x: number, yy: number, size: number, body: string, extra = '') =>
    out.push(`<text x="${fmt(x)}" y="${fmt(yy)}" font-size="${size}" ${FONT} ${extra}>${body}</text>`)

  const total = Array.from({ length: grid.rows * grid.cols }, (_, k) => o.printed(Math.floor(k / grid.cols), k % grid.cols)).filter(Boolean).length
  text(x0, y, 8, tr('Putting the pages together'), 'font-weight="bold"')
  y += 6.5
  text(x0, y, 3.6, esc(`${o.title} · ${tn(grid.rows, '{1} pages in {0} row of {2}', '{1} pages in {0} rows of {2}', total, grid.cols)}`), 'fill="#444"')
  y += 8

  const overlap = grid.overlapMm > 0
  const steps = [
    o.testSquarePage
      ? tr('Print at “Actual size” (100%). Measure the test square on page {0} before printing the rest.', o.testSquarePage)
      : tr('Print at “Actual size” (100%), never “Fit to page”.'),
    overlap
      ? tr('Trim every page along its left and top line (shaded on the map). Leave the right and bottom edges.')
      : tr('Trim every page along its left and top line (shaded on the map). The first column keeps its left edge, the top row its top edge.'),
    overlap
      ? tr('Lay each page over its neighbour so its trimmed edge sits on the dashed line, and the pattern lines run on.')
      : tr('Lay each page over its neighbour so its trimmed edge sits on the neighbour’s line, and the pattern lines run on.'),
    tr('Tape each row together first, left to right (follow the arrows). Then tape the rows to each other, top to bottom.'),
    tr('Tape along the whole join on the front; cut the pieces out once all their pages are taped.'),
  ]
  const colW = w * 0.58
  const stepTop = y
  steps.forEach((t, i) => {
    const lines = wrap(t, Math.floor(colW / 1.75))
    out.push(`<circle cx="${fmt(x0 + 2.2)}" cy="${fmt(y - 1.1)}" r="2.4" fill="${ACCENT}"/>`)
    text(x0 + 2.2, y, 3, String(i + 1), `text-anchor="middle" font-weight="bold" fill="#fff"`)
    lines.forEach((ln, j) => text(x0 + 7, y + j * 4.4, 3.2, esc(ln)))
    y += lines.length * 4.4 + 2.2
  })

  // One join, drawn: the left page, the trimmed page laid over it.
  {
    const dx = x0 + colW + 8
    const dw = w - colW - 8
    const ph = Math.min(44, y - stepTop + 6)
    const pw = ph * (paper.w / paper.h)
    const mm = ph * (o.marginMm / paper.h)
    const top = stepTop - 3
    const lx = dx + 2
    const rx = lx + pw - mm + (overlap ? -ph * (grid.overlapMm / paper.h) : 0)
    // Left page.
    out.push(`<rect x="${fmt(lx)}" y="${fmt(top)}" width="${fmt(pw)}" height="${fmt(ph)}" fill="#fff" stroke="#666" stroke-width="0.3"/>`)
    out.push(`<rect x="${fmt(lx + mm)}" y="${fmt(top + mm)}" width="${fmt(pw - mm * 2)}" height="${fmt(ph - mm * 2)}" fill="none" stroke="#999" stroke-width="0.25"/>`)
    text(lx + pw / 2 - mm / 2, top + ph / 2 + 2, 6, 'A1', `text-anchor="middle" font-weight="bold" fill="#000" fill-opacity="0.15"`)
    // The right page, its left margin trimmed off, laid over.
    const rTop = top + 2
    out.push(`<rect x="${fmt(rx)}" y="${fmt(rTop)}" width="${fmt(pw - mm)}" height="${fmt(ph - 4)}" fill="#fff" fill-opacity="0.92" stroke="#333" stroke-width="0.3"/>`)
    out.push(`<rect x="${fmt(rx - mm)}" y="${fmt(rTop)}" width="${fmt(mm)}" height="${fmt(ph - 4)}" fill="#c0392b" fill-opacity="0.18" stroke="#c0392b" stroke-width="0.2" stroke-dasharray="0.8 0.8"/>`)
    text(rx + (pw - mm) / 2, rTop + ph / 2, 6, 'A2', `text-anchor="middle" font-weight="bold" fill="#000" fill-opacity="0.15"`)
    // The pattern line running across the join.
    out.push(`<path d="M ${fmt(lx + mm + 3)} ${fmt(top + ph * 0.7)} C ${fmt(rx - 6)} ${fmt(top + ph * 0.55)} ${fmt(rx + 6)} ${fmt(top + ph * 0.45)} ${fmt(rx + pw * 0.6)} ${fmt(top + ph * 0.38)}" fill="none" stroke="#000" stroke-width="0.4"/>`)
    // Tape.
    out.push(`<rect x="${fmt(rx - 2.5)}" y="${fmt(top + ph * 0.18)}" width="5" height="${fmt(ph * 0.5)}" fill="#f5d76e" fill-opacity="0.55"/>`)
    const capY = top + ph + 5
    const cap = wrap(tr('Cut off the shaded strip, lay the page on its neighbour line to line, then tape.'), Math.floor(dw / 1.6))
    cap.forEach((ln, j) => text(dx + 2, capY + j * 3.8, 2.8, esc(ln), 'fill="#444"'))
    y = Math.max(y, capY + cap.length * 3.8 + 2)
  }

  // The page map, as large as the page allows, leaving room for the list of pieces.
  const listLines = Math.ceil(o.pieces.length / 2)
  const listH = o.pieces.length ? 12 + listLines * 5 : 0
  y += 4
  const mapTop = y
  const mapH = paper.h - o.marginMm - 4 - listH - mapTop
  const ovW = (grid.cols - 1) * grid.stepX + grid.usableW
  const ovH = (grid.rows - 1) * grid.stepY + grid.usableH
  if (mapH > 30) {
    const k = Math.min(w / ovW, mapH / ovH)
    const mw = ovW * k
    const mh = ovH * k
    const mx = x0 + (w - mw) / 2
    const g: string[] = []
    const sw = 0.35 / k
    g.push(`<rect x="0" y="0" width="${fmt(ovW)}" height="${fmt(ovH)}" fill="#fff"/>`)
    g.push(`<g opacity="0.35">${o.mapArt}</g>`)
    let order = 0
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const t = tileOrigin(grid, r, c)
        if (!o.printed(r, c)) {
          g.push(`<rect x="${fmt(t.x)}" y="${fmt(t.y)}" width="${fmt(grid.usableW)}" height="${fmt(grid.usableH)}" fill="#000" fill-opacity="0.05" stroke="#aaa" stroke-width="${fmt(sw * 0.6)}" stroke-dasharray="${fmt(sw * 4)} ${fmt(sw * 3)}"/>`)
          continue
        }
        order++
        g.push(`<rect x="${fmt(t.x)}" y="${fmt(t.y)}" width="${fmt(grid.usableW)}" height="${fmt(grid.usableH)}" fill="none" stroke="${ACCENT}" stroke-width="${fmt(sw)}"/>`)
        // Edges to trim: left (not the first column) and top (not the first row).
        const band = Math.min(grid.usableW, grid.usableH) * 0.045
        if (c > 0) g.push(`<rect x="${fmt(t.x)}" y="${fmt(t.y)}" width="${fmt(band)}" height="${fmt(grid.usableH)}" fill="#c0392b" fill-opacity="0.22"/>`)
        if (r > 0) g.push(`<rect x="${fmt(t.x)}" y="${fmt(t.y)}" width="${fmt(grid.usableW)}" height="${fmt(band)}" fill="#c0392b" fill-opacity="0.22"/>`)
        const fs = Math.min(grid.usableW, grid.usableH) * 0.2
        g.push(`<text x="${fmt(t.x + grid.usableW / 2)}" y="${fmt(t.y + grid.usableH / 2 + fs * 0.35)}" text-anchor="middle" font-size="${fmt(fs)}" font-weight="bold" ${FONT} fill="${ACCENT}">${pageName(r, c)}</text>`)
        const bs = fs * 0.32
        g.push(`<circle cx="${fmt(t.x + bs * 1.6)}" cy="${fmt(t.y + grid.usableH - bs * 1.6)}" r="${fmt(bs)}" fill="#444"/>`)
        g.push(`<text x="${fmt(t.x + bs * 1.6)}" y="${fmt(t.y + grid.usableH - bs * 1.6 + bs * 0.4)}" text-anchor="middle" font-size="${fmt(bs * 1.1)}" font-weight="bold" ${FONT} fill="#fff">${order}</text>`)
        // Join arrows: along the row, and from each row to the next.
        const ah = Math.min(grid.usableW, grid.usableH) * 0.08
        const arrow = (a: XY, b: XY) => {
          const ux = Math.sign(b.x - a.x)
          const uy = Math.sign(b.y - a.y)
          return `<path d="M ${fmt(a.x)} ${fmt(a.y)} L ${fmt(b.x)} ${fmt(b.y)} M ${fmt(b.x - ux * ah - uy * ah * 0.6)} ${fmt(b.y - uy * ah - ux * ah * 0.6)} L ${fmt(b.x)} ${fmt(b.y)} L ${fmt(b.x - ux * ah + uy * ah * 0.6)} ${fmt(b.y - uy * ah + ux * ah * 0.6)}" fill="none" stroke="#c0392b" stroke-width="${fmt(sw * 2.2)}" stroke-linecap="round" stroke-linejoin="round"/>`
        }
        if (c + 1 < grid.cols && o.printed(r, c + 1)) {
          const yy = t.y + grid.usableH * 0.72
          g.push(arrow({ x: t.x + grid.usableW * 0.78, y: yy }, { x: t.x + grid.stepX + grid.usableW * 0.22, y: yy }))
        }
        if (c === 0 && r + 1 < grid.rows) {
          const xx = t.x + grid.usableW * 0.82
          g.push(arrow({ x: xx, y: t.y + grid.usableH * 0.82 }, { x: xx, y: t.y + grid.stepY + grid.usableH * 0.18 }))
        }
      }
    }
    out.push(`<svg x="${fmt(mx)}" y="${fmt(mapTop)}" width="${fmt(mw)}" height="${fmt(mh)}" viewBox="0 0 ${fmt(ovW)} ${fmt(ovH)}">${g.join('')}</svg>`)
    y = mapTop + mh + 6
  }

  if (o.pieces.length) {
    y += 3
    text(x0, y, 4.2, tr('Which pages each piece is on'), 'font-weight="bold"')
    out.push(`<line x1="${fmt(x0)}" y1="${fmt(y + 1.8)}" x2="${fmt(x0 + w)}" y2="${fmt(y + 1.8)}" stroke="#000" stroke-width="0.25"/>`)
    y += 7
    o.pieces.forEach((p, i) => {
      const cx = x0 + (i % 2) * (w / 2)
      const cy = y + Math.floor(i / 2) * 5
      text(cx, cy, 3.2, esc(p.name), 'font-weight="bold"')
      text(cx + w * 0.22, cy, 3.2, esc(p.pages.join(', ')))
    })
  }
  return page(paper, out.join('\n'))
}

/**
 * "Laying out the fabric": each common width side by side, the fabric folded with the fold on
 * the left, every piece where it goes (twice for a pair). Lengths match the cover's estimate.
 */
export function buildCuttingLayoutSvg(o: {
  paper: { w: number; h: number }
  marginMm: number
  title: string
  sizeLine: string
  pieces: PatternPiece[]
  widths: { mm: number; label: string }[]
  units: 'mm' | 'cm' | 'in'
}): string {
  const { paper } = o
  const x0 = o.marginMm + 4
  const w = paper.w - x0 * 2
  const out: string[] = []
  let y = o.marginMm + 10
  const text = (x: number, yy: number, size: number, body: string, extra = '') =>
    out.push(`<text x="${fmt(x)}" y="${fmt(yy)}" font-size="${size}" ${FONT} ${extra}>${body}</text>`)
  text(x0, y, 8, tr('Laying out the fabric'), 'font-weight="bold"')
  y += 6.5
  text(x0, y, 3.6, esc(`${o.title} · ${o.sizeLine}`), 'fill="#444"')
  y += 7
  const notes = [
    tr('Fold the fabric in half lengthwise, right sides together, selvedges matching. The fold is on the left.'),
    tr('Pieces cut “on the fold” go right against the fold. Every grainline runs along the length, parallel to the selvedge.'),
    tr('Pin everything before cutting, then cut through both layers. Mark notches and dart points before unpinning.'),
  ]
  for (const n of notes) {
    for (const ln of wrap(n, Math.floor(w / 1.75))) {
      text(x0, y, 3.2, esc(ln))
      y += 4.4
    }
    y += 1
  }
  y += 4

  const cols = o.widths.length
  const gapX = 10
  const colW = (w - gapX * (cols - 1)) / cols
  const top = y + 10
  const availH = paper.h - o.marginMm - 10 - top
  const gap = 10
  type Laid = { width: number; length: number | null; parts: { cut: PatternPiece; piece: PatternPiece; name: string; fold: boolean }[] }
  const layouts: Laid[] = o.widths.map((fw) => {
    const width = layoutWidthMm(fw.mm, true)
    const copies = layoutCopies(o.pieces, true)
    const pls = nestForCutting(copies, { widthMm: width, gapMm: gap })
    const parts: Laid['parts'] = []
    let maxX = 0
    let maxY = 0
    for (const c of copies) {
      const pl = pls.find((p) => p.pieceId === c.id)
      if (!pl) continue
      const centre = centerOf(c.cut)
      const cut = applyPlacement(c.cut, pl, centre)
      const bb = getBounds(cut)
      maxX = Math.max(maxX, bb.maxX)
      maxY = Math.max(maxY, bb.maxY)
      parts.push({ cut, piece: applyPlacement(c.piece, pl, centre), name: c.piece.name ?? '', fold: !!c.fold })
    }
    return { width, length: maxX > width + 0.5 ? null : maxY + gap, parts }
  })
  // One scale for every layout, so the lengths compare at a glance.
  const longest = Math.max(1, ...layouts.map((l) => l.length ?? 0))
  const widest = Math.max(1, ...layouts.map((l) => l.width))
  const k = Math.min((colW - 14) / widest, availH / longest)

  layouts.forEach((l, i) => {
    const cx = x0 + i * (colW + gapX)
    const fw = o.widths[i]
    text(cx, y, 4, esc(tr('{0} wide', fw.label)), 'font-weight="bold"')
    text(cx, y + 5, 3.4, esc(l.length == null ? tr('Too narrow: a piece is wider than the folded fabric.') : tr('{0} of fabric', formatFabricLength(l.length, o.units))), `fill="${ACCENT}" font-weight="bold"`)
    if (l.length == null) return
    const fx = cx + 6
    const fwPx = l.width * k
    const fhPx = l.length * k
    const g: string[] = []
    g.push(`<rect x="0" y="0" width="${fmt(l.width)}" height="${fmt(l.length)}" fill="#f4efe6" stroke="#888" stroke-width="${fmt(0.3 / k)}"/>`)
    g.push(`<line x1="0" y1="0" x2="0" y2="${fmt(l.length)}" stroke="#000" stroke-width="${fmt(0.5 / k)}" stroke-dasharray="${fmt(3 / k)} ${fmt(1.5 / k)}"/>`)
    for (const p of l.parts) {
      const poly = flattenPoints(p.cut.points, true)
      g.push(`<path d="M ${poly.map((q) => `${fmt(q.x)} ${fmt(q.y)}`).join(' L ')} Z" fill="#fff" stroke="#000" stroke-width="${fmt(0.35 / k)}" stroke-linejoin="round"/>`)
      const gl = p.piece.grainLine
      if (gl) {
        g.push(`<line x1="${fmt(gl.from.x)}" y1="${fmt(gl.from.y)}" x2="${fmt(gl.to.x)}" y2="${fmt(gl.to.y)}" stroke="#666" stroke-width="${fmt(0.25 / k)}"/>`)
      }
      const bb = getBounds(p.cut)
      const fs = Math.max(1.8, Math.min(2.6, ((bb.maxX - bb.minX) * k) / Math.max(4, p.name.length * 0.62)))
      g.push(`<text x="${fmt((bb.minX + bb.maxX) / 2)}" y="${fmt((bb.minY + bb.maxY) / 2)}" text-anchor="middle" font-size="${fmt(fs / k)}" ${FONT} fill="#222">${esc(p.name)}</text>`)
    }
    out.push(`<svg x="${fmt(fx)}" y="${fmt(top)}" width="${fmt(fwPx)}" height="${fmt(fhPx)}" viewBox="0 0 ${fmt(l.width)} ${fmt(l.length)}" overflow="visible">${g.join('')}</svg>`)
    text(fx - 1.5, top + fhPx / 2, 2.8, 'FOLD', `text-anchor="middle" font-weight="bold" transform="rotate(-90 ${fmt(fx - 1.5)} ${fmt(top + fhPx / 2)})"`)
    text(fx + fwPx + 3, top + fhPx / 2, 2.8, 'SELVEDGES', `text-anchor="middle" fill="#666" transform="rotate(90 ${fmt(fx + fwPx + 3)} ${fmt(top + fhPx / 2)})"`)
  })
  return page(paper, out.join('\n'))
}
