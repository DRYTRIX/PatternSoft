/**
 * Page tiling for printing a full-size pattern on a home printer.
 *
 * Coordinates here are "content mm": the pattern already scaled for print, with its top-left
 * at (0, 0). Each page prints only its *usable area* (paper minus `marginMm` on every side,
 * which home printers can't reach). Neighbouring pages share `overlapMm` of content, so
 * page (r, c) shows content x ∈ [c·stepX, c·stepX + usableW] where stepX = usableW − overlap.
 *
 * Assembly: trim each page along its border line (left/top edges), then lay it over its
 * neighbour so the border lines meet (overlap 0) or so the border meets the dashed "lay here"
 * line (overlap > 0).
 */

export interface PaperMm {
  w: number
  h: number
}

export interface TileGrid {
  rows: number
  cols: number
  paper: PaperMm
  marginMm: number
  overlapMm: number
  usableW: number
  usableH: number
  stepX: number
  stepY: number
}

export function computeTileGrid(opts: {
  contentWmm: number
  contentHmm: number
  paper: PaperMm
  marginMm: number
  overlapMm: number
}): TileGrid {
  const marginMm = Math.max(0, Math.min(opts.marginMm, Math.min(opts.paper.w, opts.paper.h) / 4))
  const usableW = Math.max(10, opts.paper.w - marginMm * 2)
  const usableH = Math.max(10, opts.paper.h - marginMm * 2)
  // Overlap can't eat more than half a page, or pages would stop advancing sensibly.
  const overlapMm = Math.max(0, Math.min(opts.overlapMm, usableW / 2, usableH / 2))
  const stepX = usableW - overlapMm
  const stepY = usableH - overlapMm
  const need = (content: number, usable: number, step: number) =>
    content <= usable ? 1 : 1 + Math.ceil((content - usable) / step - 1e-9)
  return {
    rows: need(Math.max(1, opts.contentHmm), usableH, stepY),
    cols: need(Math.max(1, opts.contentWmm), usableW, stepX),
    paper: opts.paper,
    marginMm,
    overlapMm,
    usableW,
    usableH,
    stepX,
    stepY,
  }
}

/** Content-space top-left of the region shown on page (r, c). */
export function tileOrigin(grid: TileGrid, r: number, c: number): { x: number; y: number } {
  return { x: c * grid.stepX, y: r * grid.stepY }
}

/** Spreadsheet-style page name: rows are letters, columns numbers ("A1", "B3", … "AA2"). */
export function pageName(r: number, c: number): string {
  let n = r
  let letters = ''
  do {
    letters = String.fromCharCode(65 + (n % 26)) + letters
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return `${letters}${c + 1}`
}

type XY = { x: number; y: number }

export function rectOverlapsPolygon(rx: number, ry: number, rw: number, rh: number, poly: XY[]): boolean {
  // Fast reject by bounding box.
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of poly) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  if (maxX < rx || minX > rx + rw || maxY < ry || minY > ry + rh) return false
  // Any polygon vertex inside the rect, or any rect corner inside the polygon, or edges cross.
  for (const p of poly) if (p.x >= rx && p.x <= rx + rw && p.y >= ry && p.y <= ry + rh) return true
  const corners: XY[] = [
    { x: rx, y: ry },
    { x: rx + rw, y: ry },
    { x: rx + rw, y: ry + rh },
    { x: rx, y: ry + rh },
  ]
  const inside = (pt: XY) => {
    let c = false
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]
      const b = poly[j]
      if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c
    }
    return c
  }
  if (corners.some(inside)) return true
  const cross = (p1: XY, p2: XY, p3: XY, p4: XY) => {
    const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x)
    if (Math.abs(d) < 1e-12) return false
    const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d
    const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d
    return t >= 0 && t <= 1 && u >= 0 && u <= 1
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    for (let k = 0; k < 4; k++) if (cross(a, b, corners[k], corners[(k + 1) % 4])) return true
  }
  return false
}

/**
 * Finds a spot for a `boxW × boxH` box (test square + its caption) on page A1's usable area
 * that doesn't touch any piece outline (with `clearanceMm` around it). Content coordinates.
 * Returns null when page A1 has no free spot.
 */
export function findFreeSpotOnFirstPage(opts: {
  grid: TileGrid
  obstacles: XY[][]
  boxW: number
  boxH: number
  clearanceMm?: number
}): { x: number; y: number } | null {
  const clr = opts.clearanceMm ?? 6
  const { usableW, usableH } = opts.grid
  const w = opts.boxW + clr * 2
  const h = opts.boxH + clr * 2
  if (w > usableW || h > usableH) return null
  const step = 5
  // Prefer the top-right of page A1 (that's where people look for it), then scan.
  for (let y = 0; y + h <= usableH; y += step) {
    for (let x = usableW - w; x >= 0; x -= step) {
      if (!opts.obstacles.some((poly) => poly.length >= 3 && rectOverlapsPolygon(x, y, w, h, poly))) {
        return { x: x + clr, y: y + clr }
      }
    }
  }
  return null
}

/** Test-square size and caption for the user's units: 2″ for imperial, 5 cm otherwise. */
export function testSquareSpec(units: 'mm' | 'cm' | 'in'): { sizeMm: number; caption: string } {
  return units === 'in'
    ? { sizeMm: 50.8, caption: '2″ × 2″' }
    : { sizeMm: 50, caption: '5 cm × 5 cm' }
}

/**
 * Which pages (row-major) have something on them. A page whose printable area touches no piece
 * (and no extra box, e.g. the test square) is left out of the print, so nobody wastes paper on
 * blank sheets. Content coordinates, as in `tileOrigin`.
 */
export function tilesWithContent(grid: TileGrid, polygons: XY[][], boxes: { x: number; y: number; w: number; h: number }[] = []): boolean[] {
  const out: boolean[] = []
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const o = tileOrigin(grid, r, c)
      // The strip shared with the page to the left / above is printed there already: only what
      // falls outside it makes this page worth printing.
      const ox = c > 0 ? Math.max(0, grid.usableW - grid.stepX) : 0
      const oy = r > 0 ? Math.max(0, grid.usableH - grid.stepY) : 0
      const x = o.x + ox
      const y = o.y + oy
      const w = grid.usableW - ox
      const h = grid.usableH - oy
      const used =
        polygons.some((poly) => poly.length >= 3 && rectOverlapsPolygon(x, y, w, h, poly)) ||
        boxes.some((b) => b.x < x + w && b.x + b.w > x && b.y < y + h && b.y + b.h > y)
      out.push(used)
    }
  }
  // Never return an empty print.
  if (!out.some(Boolean) && out.length) out[0] = true
  return out
}

/**
 * The print scale that makes up for a printer that prints a little big or small: the test
 * square should measure `nominalMm`, and measured `measuredMm` printed at `currentPercent`.
 * Rounded to 0.1%. Null when the measurement is off by more than a quarter, which is a typo or
 * "fit to page", not a printer that needs correcting.
 */
export function correctedScalePercent(currentPercent: number, nominalMm: number, measuredMm: number): number | null {
  if (!(measuredMm > 0) || !(nominalMm > 0) || !(currentPercent > 0)) return null
  const ratio = nominalMm / measuredMm
  if (ratio < 0.75 || ratio > 1.25) return null
  return Math.round(currentPercent * ratio * 10) / 10
}
