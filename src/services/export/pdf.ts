import { computeTileGrid, findFreeSpotOnFirstPage, tilesWithContent } from '../printTiling'
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import svgpath from 'svgpath'
import type { GradingTable, PatternPiece } from '../../types/visual'
import { formatPieceLabel, sizeText } from '../../utils/pieceLabel'
import { applyGradingToPiece, flattenPoints, getBoundsForPieces, getSeamAllowanceOffsetPolyline, pieceToPathD, pieceToSeamAllowancePathD } from '../visualEngine'
import { expandBoundsForSeamAllowance, notchLine, notchPath, dartWedge, grainlinePathD, pieceLabelSpot, pieceMarkings } from '../pieceRendering'
import { cuttingListFor } from '../printPattern'
import { commonFabricWidths, estimateFabricLengthMm, formatFabricLength } from '../layout/cutting'
import { decimal, t as tr, tn } from '../../i18n'

/** Text the PDF's standard (WinAnsi) font can draw: spell out fractions, inch marks and dashes. */
export function pdfSafeText(s: string): string {
  const fr: Record<string, string> = { '⅛': '1/8', '¼': '1/4', '⅜': '3/8', '½': '1/2', '⅝': '5/8', '¾': '3/4', '⅞': '7/8' }
  return s
    .replace(/(\d)([⅛¼⅜½⅝¾⅞])/g, (_, d, f) => `${d} ${fr[f]}`)
    .replace(/[⅛¼⅜½⅝¾⅞]/g, (f) => fr[f])
    .replace(/″/g, ' in')
    .replace(/[–—]/g, '-')
    .replace(/[“”„]/g, '"')
    .replace(/[‘’‚]/g, "'")
    .replace(/≥/g, '>=')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
}

const MM_TO_PT = 72 / 25.4

export type PaperSize = 'A4' | 'A3' | 'A1' | 'A0' | 'Letter' | 'Tabloid'

function paperSizeMm(size: PaperSize): { w: number; h: number } {
  switch (size) {
    case 'Letter':
      return { w: 215.9, h: 279.4 }
    case 'Tabloid':
      return { w: 279.4, h: 431.8 }
    case 'A3':
      return { w: 297, h: 420 }
    case 'A1':
      return { w: 594, h: 841 }
    case 'A0':
      return { w: 841, h: 1189 }
    default:
      return { w: 210, h: 297 }
  }
}

function mmToPt(mm: number): number {
  return mm * MM_TO_PT
}

const OVERLAP_MM = 15
const REG_MARK_MM = 8

export async function exportPdfFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  paperSize?: PaperSize
  tiled?: boolean
  scalePercent?: number
  marginMm?: number
  includeSeamAllowance?: boolean
  /** Draw seam lines (piece boundary). Default true. */
  drawSeamLines?: boolean
  /** Draw cut lines (boundary + seam allowance). Default same as includeSeamAllowance. */
  drawCutLines?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
  includeRegistrationMarks?: boolean
  overlapMm?: number
  /** When true, draw a grid and dimension annotations for paperless transfer to fabric. */
  paperless?: boolean
  paperlessGridMm?: number
  /** Optional sewing notes / instructions to include on a cover page. */
  notes?: string
  /** Optional tech pack: materials and cut list for a structured cover page. */
  techPack?: { materials?: string; cutList?: string }
  /** When set (e.g. from Layout view), tile width in layout mm; each page shows this width. */
  sheetWidthMm?: number
  /** Gap in mm (for reference when exporting from layout). */
  gapMm?: number
  /** When true (default when tiled), draw "Page N of M" on each tile. */
  includePageNumbers?: boolean
  /** When true, draw a measurement test square on the first tile for scale verification. */
  includeTestSquare?: boolean
  /** Side length of test square in mm. Default 100 (10 cm). */
  testSquareSizeMm?: number
  /** Cover page with the cutting list and fabric needed. Default: on for tiled exports. */
  includeCuttingList?: boolean
  /** Display units for the cover page (fabric in m or yd). */
  units?: 'mm' | 'cm' | 'in'
}): Promise<Uint8Array> {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const drawSeamLines = opts.drawSeamLines ?? true
  const drawCutLines = opts.drawCutLines ?? includeSeamAllowance
  const paperless = opts.paperless ?? false
  const gridMm = opts.paperlessGridMm ?? 10
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false
  const includeRegistrationMarks = opts.includeRegistrationMarks ?? true
  const overlapMm = opts.overlapMm ?? OVERLAP_MM
  const tiled = opts.tiled ?? false
  const includePageNumbers = opts.includePageNumbers ?? tiled
  const includeTestSquare = opts.includeTestSquare ?? false
  const testSquareSizeMm = Math.max(10, Math.min(200, opts.testSquareSizeMm ?? 100))
  const scale = Math.max(0.1, Math.min(5, (Number(opts.scalePercent ?? 100) || 100) / 100))
  const pieces = opts.pieces ?? []
  const bounds = includeSeamAllowance ? expandBoundsForSeamAllowance(pieces) : getBoundsForPieces(pieces)
  const baseW = Math.max(1, bounds.maxX - bounds.minX)
  const baseH = Math.max(1, bounds.maxY - bounds.minY)

  /** When !tiled but paperSize set (e.g. A0 copyshop), use that paper and scale-to-fit. */
  const singleSheetPaper = !tiled && opts.paperSize ? paperSizeMm(opts.paperSize) : null
  const paper = tiled ? paperSizeMm(opts.paperSize ?? 'A4') : singleSheetPaper
  const layoutSheetWidthMm = opts.sheetWidthMm

  const totalW = singleSheetPaper ? singleSheetPaper.w : baseW * scale + margin * 2
  const totalH = singleSheetPaper ? singleSheetPaper.h : baseH * scale + margin * 2

  let cols = 1
  let rows = 1
  let tileWmm = totalW
  let tileHmm = totalH
  let testSquareSpot: { x: number; y: number } | null = null
  /** Row-major: whether each grid page is printed (blank pages are left out). Null = print all. */
  let tileUsed: boolean[] | null = null
  // A cover page prints at the same scale, so the test square goes there: it's the first sheet
  // out of the printer, and the scale is checked before printing the rest.
  const includeCuttingListEarly = (opts.includeCuttingList ?? tiled) && !opts.sheetWidthMm
  const squareOnCover = includeTestSquare && tiled && includeCuttingListEarly
  let scaleX = scale
  let scaleY = scale
  if (singleSheetPaper) {
    const scaleToFit = Math.min(
      (singleSheetPaper.w - margin * 2) / baseW,
      (singleSheetPaper.h - margin * 2 - 8) / baseH,
      5
    )
    scaleX = scaleY = Math.max(0.1, Math.min(scaleToFit, scale))
    tileWmm = singleSheetPaper.w
    tileHmm = singleSheetPaper.h
  } else if (tiled && paper) {
    if (layoutSheetWidthMm != null && layoutSheetWidthMm > 0) {
      cols = Math.max(1, Math.ceil(baseW / layoutSheetWidthMm))
      scaleX = paper.w / layoutSheetWidthMm
      scaleY = scaleX
      tileWmm = layoutSheetWidthMm
      tileHmm = paper.h / scaleY
      rows = Math.max(1, Math.ceil(baseH / tileHmm))
    } else {
      // Shared home-print tiling: each page prints its area inside the margin, and
      // neighbouring pages really share `overlapMm` of pattern (see printTiling.ts).
      const grid = computeTileGrid({
        contentWmm: baseW * scale,
        contentHmm: baseH * scale,
        paper,
        marginMm: margin,
        overlapMm,
      })
      cols = grid.cols
      rows = grid.rows
      tileWmm = grid.stepX
      tileHmm = grid.stepY
      const toContent = (pt: { x: number; y: number }) => ({
        x: (pt.x - bounds.minX) * scale,
        y: (pt.y - bounds.minY) * scale,
      })
      const obstacles = pieces.map((p) => {
        const sa = includeSeamAllowance && p.closed ? getSeamAllowanceOffsetPolyline(p) : null
        return (sa && sa.pts.length >= 3 ? sa.pts : flattenPoints(p.points, p.closed)).map(toContent)
      })
      if (includeTestSquare && !squareOnCover) {
        // Put the test square where it doesn't cover a piece (page-1 coordinates inside the margin).
        testSquareSpot = findFreeSpotOnFirstPage({ grid, obstacles, boxW: testSquareSizeMm, boxH: testSquareSizeMm + 8 })
      }
      tileUsed = tilesWithContent(grid, obstacles)
      // Page 1 always prints when it carries the test square.
      if (includeTestSquare && !squareOnCover) tileUsed[0] = true
    }
  }

  const printedTotal = tileUsed ? tileUsed.filter(Boolean).length : rows * cols
  const printedNumber = (r: number, c: number) => {
    if (!tileUsed) return r * cols + c + 1
    let k = 0
    for (let i = 0; i <= r * cols + c; i++) if (tileUsed[i]) k++
    return k
  }

  const pdf = await PDFDocument.create()
  pdf.setTitle(opts.title || 'PatternSoft export')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const notes = (opts.notes ?? '').trim()
  const techPack = opts.techPack
  const includeCuttingList = includeCuttingListEarly
  const hasCover = includeCuttingList || notes || (techPack && ((techPack.materials ?? '').trim() || (techPack.cutList ?? '').trim()))

  if (hasCover) {
    const coverPaper = tiled && paper ? paper : { w: 210, h: 297 }
    const coverPage = pdf.addPage([mmToPt(coverPaper.w), mmToPt(coverPaper.h)])
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
    let y = coverPaper.h - 20
    coverPage.drawText(pdfSafeText(opts.title || 'Pattern'), { x: mmToPt(20), y: mmToPt(y), font: bold, size: 18, color: rgb(0.1, 0.1, 0.1) })
    y -= 12
    if (includeCuttingList) {
      const units = opts.units ?? 'cm'
      const rows = cuttingListFor(opts.pieces)
      coverPage.drawText(pdfSafeText(tr('Cutting list')), { x: mmToPt(20), y: mmToPt(y), font: bold, size: 12, color: rgb(0.1, 0.1, 0.1) })
      y -= 7
      for (const r of rows.slice(0, 20)) {
        coverPage.drawRectangle({ x: mmToPt(20), y: mmToPt(y - 0.5), width: mmToPt(3.5), height: mmToPt(3.5), borderColor: rgb(0, 0, 0), borderWidth: 0.6 })
        coverPage.drawText(pdfSafeText(r.name), { x: mmToPt(26), y: mmToPt(y), font: bold, size: 10 })
        coverPage.drawText(pdfSafeText(r.cut), { x: mmToPt(95), y: mmToPt(y), font, size: 10 })
        y -= 6
      }
      coverPage.drawText(pdfSafeText(tr('Mirrored pairs: fold the fabric right sides together and cut through both layers.')), { x: mmToPt(20), y: mmToPt(y), font, size: 8.5, color: rgb(0.3, 0.3, 0.3) })
      y -= 10
      coverPage.drawText(pdfSafeText(tr('Fabric needed')), { x: mmToPt(20), y: mmToPt(y), font: bold, size: 12, color: rgb(0.1, 0.1, 0.1) })
      y -= 7
      commonFabricWidths(units).forEach((w, i) => {
        const len = estimateFabricLengthMm(opts.pieces, w.mm, { folded: true })
        const text = `${w.label} wide: ${len == null ? 'too narrow' : formatFabricLength(len, units)}`
        coverPage.drawText(pdfSafeText(text), { x: mmToPt(20 + i * 60), y: mmToPt(y), font: bold, size: 11 })
      })
      y -= 6
      coverPage.drawText(pdfSafeText(tr('Fabric folded selvedge to selvedge, every piece on the grain. Buy a little extra for shrinkage or one-way prints.')), {
        x: mmToPt(20),
        y: mmToPt(y),
        font,
        size: 8.5,
        color: rgb(0.3, 0.3, 0.3),
      })
      y -= 6
      const sa = opts.pieces.map((p) => p.seamAllowance?.defaultMm ?? p.seamAllowanceMm ?? 0).find((v) => v > 0)
      const saText =
        includeSeamAllowance && sa
          ? tr('Seam allowance ({0}) is included: cut on the solid line, sew on the dashed line.', units === 'in' ? `${decimal(+(sa / 25.4).toFixed(2))} in` : `${decimal(+(sa / 10).toFixed(1))} cm`)
          : tr('Seam allowance is NOT included: add it around each piece when you cut.')
      coverPage.drawText(pdfSafeText(saText), { x: mmToPt(20), y: mmToPt(y), font, size: 10 })
      y -= 12
    }
    if (notes) {
      coverPage.drawText(pdfSafeText(tr('Instructions / Notes')), { x: mmToPt(20), y: mmToPt(y), font, size: 11, color: rgb(0.15, 0.15, 0.15) })
      y -= 6
      const noteLines = notes.split(/\r?\n/).slice(0, 25)
      for (const line of noteLines) {
        if (y < 40) break
        coverPage.drawText(pdfSafeText(line).slice(0, 120), { x: mmToPt(20), y: mmToPt(y), font, size: 10, color: rgb(0.2, 0.2, 0.2) })
        y -= 5
      }
      y -= 4
    }
    if (techPack?.materials?.trim()) {
      coverPage.drawText(pdfSafeText(tr('Materials')), { x: mmToPt(20), y: mmToPt(y), font, size: 11, color: rgb(0.15, 0.15, 0.15) })
      y -= 6
      const matLines = techPack.materials.trim().split(/\r?\n/).slice(0, 15)
      for (const line of matLines) {
        if (y < 40) break
        coverPage.drawText(pdfSafeText(line).slice(0, 120), { x: mmToPt(20), y: mmToPt(y), font, size: 10, color: rgb(0.2, 0.2, 0.2) })
        y -= 5
      }
      y -= 4
    }
    if (techPack?.cutList?.trim()) {
      coverPage.drawText(pdfSafeText(tr('Cut list')), { x: mmToPt(20), y: mmToPt(y), font, size: 11, color: rgb(0.15, 0.15, 0.15) })
      y -= 6
      const cutLines = techPack.cutList.trim().split(/\r?\n/).slice(0, 15)
      for (const line of cutLines) {
        if (y < 40) break
        coverPage.drawText(pdfSafeText(line).slice(0, 120), { x: mmToPt(20), y: mmToPt(y), font, size: 10, color: rgb(0.2, 0.2, 0.2) })
        y -= 5
      }
    }
    if (tiled && paper && (squareOnCover || rows * cols > 1)) {
      // Left: the test square (printed at the same scale as the pattern pages).
      // Right: a map of the pages, so they are easy to put together.
      const units = opts.units ?? 'cm'
      y -= 4
      coverPage.drawText(pdfSafeText(squareOnCover ? tr('Print this page first') : tr('Putting the pages together')), { x: mmToPt(20), y: mmToPt(y), font: bold, size: 12, color: rgb(0.1, 0.1, 0.1) })
      y -= 6
      const top = y
      let mapLeft = 20
      if (squareOnCover) {
        const sq = Math.min(testSquareSizeMm, Math.max(20, top - 30))
        const sqLabel = units === 'in' ? `${decimal((sq / 25.4).toFixed(2).replace(/\.?0+$/, ''))} in` : `${decimal(+(sq / 10).toFixed(1))} cm`
        coverPage.drawRectangle({ x: mmToPt(20), y: mmToPt(top - sq), width: mmToPt(sq), height: mmToPt(sq), borderColor: rgb(0, 0, 0), borderWidth: mmToPt(0.5) })
        const cap = pdfSafeText(`${sqLabel} x ${sqLabel}`)
        coverPage.drawText(cap, { x: mmToPt(20 + sq / 2) - bold.widthOfTextAtSize(cap, 11) / 2, y: mmToPt(top - sq / 2), font: bold, size: 11 })
        const lines = [
          tr('Measure this square with a ruler.'),
          tr('It must be exactly {0} on each side.', sqLabel),
          tr('Wrong size? In the print dialog choose'),
          tr('"Actual size" or 100% (not "Fit to page"),'),
          tr('then print again. Right size? Print the rest.'),
        ]
        lines.forEach((t, k) => coverPage.drawText(pdfSafeText(t), { x: mmToPt(20), y: mmToPt(top - sq - 6 - k * 4.5), font, size: 9, color: rgb(0.25, 0.25, 0.25) }))
        mapLeft = 20 + Math.max(sq, 75) + 10
      }
      if (rows * cols > 1) {
        const mapW = coverPaper.w - 20 - mapLeft
        const mapHmax = Math.max(30, top - 25)
        const cellW0 = tileWmm
        const cellH0 = tileHmm
        const k = Math.min(mapW / (cols * cellW0), mapHmax / (rows * cellH0))
        const cw = cellW0 * k
        const ch = cellH0 * k
        // Piece outlines.
        for (const piece of pieces) {
          if (!piece.points?.length) continue
          const d = svgpath(pieceToPathD(piece))
            .translate(-bounds.minX, -bounds.minY)
            .scale(scaleX * k, scaleY * k)
            .translate(mapLeft, coverPaper.h - top)
            .toString()
          // pdf-lib draws SVG paths y-down from (x, y): anchor at the top of the page.
          coverPage.drawSvgPath(d, { x: 0, y: mmToPt(coverPaper.h), scale: MM_TO_PT, borderColor: rgb(0.45, 0.45, 0.45), borderWidth: 0.25 })
        }
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const used = !tileUsed || tileUsed[r * cols + c]
            const x = mapLeft + c * cw
            const yTop = top - r * ch
            coverPage.drawRectangle({
              x: mmToPt(x),
              y: mmToPt(yTop - ch),
              width: mmToPt(cw),
              height: mmToPt(ch),
              borderColor: used ? rgb(0.05, 0.61, 0.56) : rgb(0.7, 0.7, 0.7),
              borderWidth: used ? 0.8 : 0.4,
              borderDashArray: used ? undefined : [2, 2],
              color: used ? undefined : rgb(0.93, 0.93, 0.93),
              opacity: used ? 0 : 0.6,
              borderOpacity: 1,
            })
            if (used) {
              const label = String(printedNumber(r, c))
              const fs = Math.max(6, Math.min(14, ch * 0.9))
              coverPage.drawText(label, {
                x: mmToPt(x + cw / 2) - bold.widthOfTextAtSize(label, fs) / 2,
                y: mmToPt(yTop - ch / 2) - fs * 0.35,
                font: bold,
                size: fs,
                color: rgb(0.05, 0.61, 0.56),
                opacity: 0.8,
              })
            }
          }
        }
        const skipped = tileUsed ? tileUsed.filter((u) => !u).length : 0
        const notes = [tr('Tape the pages edge to edge in this order,'), tr('matching the corner marks.')]
        if (skipped) notes.push(tn(skipped, '{0} blank page is left out (grey).', '{0} blank pages are left out (grey).'))
        notes.forEach((t, n) =>
          coverPage.drawText(pdfSafeText(t), { x: mmToPt(mapLeft), y: mmToPt(top - rows * ch - 6 - n * 4.2), font, size: 8.5, color: rgb(0.3, 0.3, 0.3) })
        )
      }
    }
  }

  const strokeMm = 0.6
  const seamStrokeMm = 0.4

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (tileUsed && !tileUsed[r * cols + c]) continue
      const pageWmm = tiled && paper ? paper.w : totalW
      const pageHmm = tiled && paper ? paper.h : totalH
      const page = pdf.addPage([mmToPt(pageWmm), mmToPt(pageHmm)])

      const tileX = c * tileWmm
      const tileY = r * tileHmm
      // Only the layout-sheet mode still offsets by the overlap; the grid mode above already
      // builds the overlap into each page's step.
      const overlap = tiled && layoutSheetWidthMm != null && layoutSheetWidthMm > 0 ? overlapMm : 0

      const transformPathMm = (d: string): string => {
        return svgpath(d)
          .translate(-bounds.minX, -bounds.minY)
          .scale(scaleX, scaleY)
          .translate(margin + overlap - tileX, margin + overlap - tileY)
          .toString()
      }

      for (const piece of pieces) {
        if (!piece.points?.length) continue
        // Home-printing convention (same as Print): cut on the bold solid line, sew on the
        // thin dashed one. Without a cutting line the stitching line is drawn solid.
        const saD0 = drawCutLines ? pieceToSeamAllowancePathD(piece) : ''
        if (saD0) {
          page.drawSvgPath(transformPathMm(saD0), {
            x: 0,
            y: mmToPt(pageHmm),
            scale: MM_TO_PT,
            borderColor: rgb(0, 0, 0),
            borderWidth: mmToPt(strokeMm),
          })
        }
        if (drawSeamLines) {
          page.drawSvgPath(transformPathMm(pieceToPathD(piece)), {
            x: 0,
            y: mmToPt(pageHmm),
            scale: MM_TO_PT,
            borderColor: rgb(0, 0, 0),
            borderWidth: mmToPt(saD0 ? seamStrokeMm * 0.75 : strokeMm),
            borderDashArray: saD0 ? [mmToPt(4), mmToPt(2)] : undefined,
          })
        }
        const marks = pieceMarkings(piece)
        for (const line of marks.lines) {
          page.drawSvgPath(transformPathMm(line), {
            x: 0,
            y: mmToPt(pageHmm),
            scale: MM_TO_PT,
            borderColor: rgb(0.33, 0.33, 0.33),
            borderWidth: mmToPt(0.3),
            borderDashArray: [mmToPt(1.5), mmToPt(1.5)],
          })
        }
        for (const n of marks.notes) {
          const xDown = (n.x - bounds.minX) * scaleX + (margin + overlap - tileX)
          const yDown = (n.y - bounds.minY) * scaleY + (margin + overlap - tileY)
          page.drawText(pdfSafeText(n.text), { x: mmToPt(xDown), y: mmToPt(pageHmm - yDown), font, size: 7, color: rgb(0.2, 0.2, 0.2) })
        }

        if (includeGrainlines && piece.grainLine) {
          const glD0 = grainlinePathD(piece.grainLine, 4 / scaleX)
          if (glD0) {
            page.drawSvgPath(transformPathMm(glD0), {
              x: 0,
              y: mmToPt(pageHmm),
              scale: MM_TO_PT,
              borderColor: rgb(0, 0, 0),
              borderWidth: mmToPt(0.4),
            })
          }
        }

        if (includeNotches && (piece.notches?.length ?? 0) > 0) {
          for (const notch of piece.notches) {
            const d = notchPath(piece, notch)
            const pathStr = d ?? (() => {
              const seg = notchLine(piece, notch)
              return seg ? `M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}` : null
            })()
            if (!pathStr) continue
            const notchD = transformPathMm(pathStr)
            page.drawSvgPath(notchD, {
              x: 0,
              y: mmToPt(pageHmm),
              scale: MM_TO_PT,
              borderColor: rgb(0, 0, 0),
              borderWidth: mmToPt(0.5),
            })
          }
        }

        if ((piece.darts?.length ?? 0) > 0 && piece.darts) {
          for (const dart of piece.darts) {
            const w = dartWedge(piece, dart)
            if (!w) continue
            const dartD = transformPathMm(`M ${w.leg1.x} ${w.leg1.y} L ${w.dartPoint.x} ${w.dartPoint.y} L ${w.leg2.x} ${w.leg2.y}`)
            page.drawSvgPath(dartD, {
              x: 0,
              y: mmToPt(pageHmm),
              scale: MM_TO_PT,
              borderColor: rgb(0, 0, 0),
              borderWidth: mmToPt(0.5),
            })
          }
        }

        if (includePieceLabels) {
          const label = pdfSafeText(formatPieceLabel(piece))
          if (label) {
            const labelWmm = font.widthOfTextAtSize(label, 8) * (25.4 / 72) / scaleX
            const { x: cx, y: cy } = pieceLabelSpot(piece, labelWmm + 4 / scaleX, 5 / scaleY)
            const xDown = (cx - bounds.minX) * scaleX + (margin + overlap - tileX)
            const yDown = (cy - bounds.minY) * scaleY + (margin + overlap - tileY)
            const xPt = mmToPt(xDown) - font.widthOfTextAtSize(label, 8) / 2
            const yPt = mmToPt(pageHmm - yDown)
            page.drawText(label, {
              x: xPt,
              y: yPt,
              font,
              size: 8,
              color: rgb(0.2, 0.23, 0.28),
            })
          }
        }
      }

      if (paperless && gridMm > 0) {
        const gridColor = rgb(0.85, 0.85, 0.88)
        for (let x = 0; x <= pageWmm; x += gridMm) {
          page.drawLine({
            start: { x: mmToPt(x), y: mmToPt(pageHmm) },
            end: { x: mmToPt(x), y: mmToPt(pageHmm) },
            thickness: 0.3,
            color: gridColor,
          })
        }
        for (let y = 0; y <= pageHmm; y += gridMm) {
          page.drawLine({
            start: { x: 0, y: mmToPt(y) },
            end: { x: mmToPt(pageWmm), y: mmToPt(y) },
            thickness: 0.3,
            color: gridColor,
          })
        }
        page.drawText(pdfSafeText(tr('Grid: {0} mm', gridMm)), {
          x: mmToPt(4),
          y: mmToPt(pageHmm - 6),
          font,
          size: 7,
          color: rgb(0.5, 0.5, 0.5),
        })
      }

      if (tiled && paper) {
        if (includePageNumbers) {
          const pageNum = printedNumber(r, c)
          const totalPages = printedTotal
          const pageLabel = pdfSafeText(tr('Page {0} of {1}', pageNum, totalPages))
          const labelWidth = font.widthOfTextAtSize(pageLabel, 7)
          page.drawText(pageLabel, {
            x: mmToPt((pageWmm - labelWidth * (25.4 / 72)) / 2),
            y: mmToPt(8),
            font,
            size: 7,
            color: rgb(0.3, 0.3, 0.3),
          })
        }
        if (includeRegistrationMarks) {
          const reg = REG_MARK_MM
          const drawLine = (x1: number, y1: number, x2: number, y2: number) => {
            page.drawLine({
              start: { x: mmToPt(x1), y: mmToPt(pageHmm - y1) },
              end: { x: mmToPt(x2), y: mmToPt(pageHmm - y2) },
              thickness: mmToPt(0.5),
              color: rgb(0, 0, 0),
            })
          }
          drawLine(0, pageHmm - reg, 0, pageHmm)
          drawLine(0, pageHmm, reg, pageHmm)
          drawLine(pageWmm - reg, pageHmm, pageWmm, pageHmm)
          drawLine(pageWmm, pageHmm, pageWmm, pageHmm - reg)
          drawLine(pageWmm, reg, pageWmm, 0)
          drawLine(pageWmm, 0, pageWmm - reg, 0)
          drawLine(reg, 0, 0, 0)
          drawLine(0, 0, 0, reg)
        }
        if (includeTestSquare && !squareOnCover && r === 0 && c === 0) {
          const sq = testSquareSizeMm
          const left = testSquareSpot ? margin + testSquareSpot.x : pageWmm - margin - sq
          const topEdgeFromTop = testSquareSpot ? margin + testSquareSpot.y : pageHmm - margin - sq
          const bottomEdgeFromTop = topEdgeFromTop + sq
          const drawSqLine = (x1: number, y1FromTop: number, x2: number, y2FromTop: number) => {
            page.drawLine({
              start: { x: mmToPt(x1), y: mmToPt(pageHmm - y1FromTop) },
              end: { x: mmToPt(x2), y: mmToPt(pageHmm - y2FromTop) },
              thickness: mmToPt(0.5),
              color: rgb(0, 0, 0),
            })
          }
          drawSqLine(left, topEdgeFromTop, left + sq, topEdgeFromTop)
          drawSqLine(left + sq, topEdgeFromTop, left + sq, bottomEdgeFromTop)
          drawSqLine(left + sq, bottomEdgeFromTop, left, bottomEdgeFromTop)
          drawSqLine(left, bottomEdgeFromTop, left, topEdgeFromTop)
          const label =
            opts.units === 'in'
              ? `${decimal((sq / 25.4).toFixed(2).replace(/\.?0+$/, ''))} in`
              : sq >= 10
                ? `${sq / 10} cm`
                : `${sq} mm`
          page.drawText(pdfSafeText(tr('{0} — measure to check the print scale', label)), {
            x: mmToPt(left),
            y: mmToPt(pageHmm - bottomEdgeFromTop - 5),
            font,
            size: 6,
            color: rgb(0.35, 0.35, 0.35),
          })
        }
      }
    }
  }

  return await pdf.save()
}

/** Export one PDF page per size (graded). No tiling; each page shows the full layout for that size. */
export async function exportGradedPdfFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  grading: GradingTable
  paperSize?: PaperSize
  scalePercent?: number
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
  /** When set, only these sizes are exported; otherwise all grading.sizes are used. */
  sizesToExport?: string[]
}): Promise<Uint8Array> {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false
  const scale = Math.max(0.1, Math.min(5, (Number(opts.scalePercent ?? 100) || 100) / 100))
  const paper = paperSizeMm(opts.paperSize ?? 'A4')
  const allSizes = (opts.grading.sizes ?? []).length > 0 ? opts.grading.sizes! : [opts.grading.baseSize ?? 'One']
  const filtered = (opts.sizesToExport?.length ?? 0) > 0
    ? allSizes.filter((s) => opts.sizesToExport!.includes(s))
    : allSizes
  const sizes = filtered.length > 0 ? filtered : allSizes

  const pdf = await PDFDocument.create()
  pdf.setTitle(opts.title || 'PatternSoft graded export')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const strokeMm = 0.6
  const seamStrokeMm = 0.4

  for (const sizeName of sizes) {
    const sizedPieces = opts.pieces.map((p) =>
      sizeName === opts.grading.baseSize ? p : applyGradingToPiece(p, opts.grading, sizeName)
    )
    const bounds = includeSeamAllowance ? expandBoundsForSeamAllowance(sizedPieces) : getBoundsForPieces(sizedPieces)
    const baseW = Math.max(1, bounds.maxX - bounds.minX)
    const baseH = Math.max(1, bounds.maxY - bounds.minY)
    const pageWmm = paper.w
    const pageHmm = paper.h
    const scaleToFit = Math.min(
      (pageWmm - margin * 2) / baseW,
      (pageHmm - margin * 2 - 12) / baseH,
      5
    )
    const effectiveScale = Math.max(0.1, Math.min(scaleToFit, scale))
    const page = pdf.addPage([mmToPt(pageWmm), mmToPt(pageHmm)])

    const transformPathMm = (d: string): string => {
      return svgpath(d)
        .translate(-bounds.minX, -bounds.minY)
        .scale(effectiveScale, effectiveScale)
        .translate(margin, margin)
        .toString()
    }

    for (const piece of sizedPieces) {
      if (!piece.points?.length) continue
      // Cut on the bold solid line, sew on the thin dashed one (same as Print).
      const saD0 = includeSeamAllowance ? pieceToSeamAllowancePathD(piece) : ''
      if (saD0) {
        page.drawSvgPath(transformPathMm(saD0), { x: 0, y: mmToPt(pageHmm), scale: MM_TO_PT, borderColor: rgb(0, 0, 0), borderWidth: mmToPt(strokeMm) })
      }
      page.drawSvgPath(transformPathMm(pieceToPathD(piece)), {
        x: 0,
        y: mmToPt(pageHmm),
        scale: MM_TO_PT,
        borderColor: rgb(0, 0, 0),
        borderWidth: mmToPt(saD0 ? seamStrokeMm * 0.75 : strokeMm),
        borderDashArray: saD0 ? [mmToPt(4), mmToPt(2)] : undefined,
      })
      for (const dart of piece.darts ?? []) {
        const w = dartWedge(piece, dart)
        if (!w) continue
        page.drawSvgPath(transformPathMm(`M ${w.leg1.x} ${w.leg1.y} L ${w.dartPoint.x} ${w.dartPoint.y} L ${w.leg2.x} ${w.leg2.y}`), {
          x: 0,
          y: mmToPt(pageHmm),
          scale: MM_TO_PT,
          borderColor: rgb(0, 0, 0),
          borderWidth: mmToPt(0.5),
        })
      }
      const marks = pieceMarkings(piece)
      for (const line of marks.lines) {
        page.drawSvgPath(transformPathMm(line), {
          x: 0,
          y: mmToPt(pageHmm),
          scale: MM_TO_PT,
          borderColor: rgb(0.33, 0.33, 0.33),
          borderWidth: mmToPt(0.3),
          borderDashArray: [mmToPt(1.5), mmToPt(1.5)],
        })
      }
      for (const n of marks.notes) {
        const xDown = (n.x - bounds.minX) * effectiveScale + margin
        const yDown = (n.y - bounds.minY) * effectiveScale + margin
        page.drawText(pdfSafeText(n.text), { x: mmToPt(xDown), y: mmToPt(pageHmm - yDown), font, size: 7, color: rgb(0.2, 0.2, 0.2) })
      }
      if (includeGrainlines && piece.grainLine) {
        const glD0 = grainlinePathD(piece.grainLine, 4 / effectiveScale)
        if (glD0) {
          page.drawSvgPath(transformPathMm(glD0), { x: 0, y: mmToPt(pageHmm), scale: MM_TO_PT, borderColor: rgb(0, 0, 0), borderWidth: mmToPt(0.4) })
        }
      }
      if (includeNotches && (piece.notches?.length ?? 0) > 0) {
        for (const notch of piece.notches) {
          const d = notchPath(piece, notch)
          const pathStr = d ?? (() => {
            const seg = notchLine(piece, notch)
            return seg ? `M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}` : null
          })()
          if (!pathStr) continue
          const notchD = transformPathMm(pathStr)
          page.drawSvgPath(notchD, {
            x: 0,
            y: mmToPt(pageHmm),
            scale: MM_TO_PT,
            borderColor: rgb(0, 0, 0),
            borderWidth: mmToPt(0.5),
          })
        }
      }
      if (includePieceLabels) {
        const label = pdfSafeText(formatPieceLabel(piece))
        if (label) {
          const labelWmm = font.widthOfTextAtSize(label, 8) * (25.4 / 72) / effectiveScale
          const { x: cx, y: cy } = pieceLabelSpot(piece, labelWmm + 4 / effectiveScale, 5 / effectiveScale)
          const xDown = (cx - bounds.minX) * effectiveScale + margin
          const yDown = (cy - bounds.minY) * effectiveScale + margin
          page.drawText(label, {
            x: mmToPt(xDown) - font.widthOfTextAtSize(label, 8) / 2,
            y: mmToPt(pageHmm - yDown),
            font,
            size: 8,
            color: rgb(0.2, 0.23, 0.28),
          })
        }
      }
    }

    page.drawText(pdfSafeText(sizeText(sizeName)), {
      x: mmToPt(8),
      y: mmToPt(pageHmm - 8),
      font,
      size: 12,
      color: rgb(0.2, 0.2, 0.2),
    })
  }

  return await pdf.save()
}

