import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import svgpath from 'svgpath'
import type { GradingTable, PatternPiece } from '../../types/visual'
import { formatPieceLabel } from '../../utils/pieceLabel'
import { applyGradingToPiece, getBoundsForPieces, pieceToPathD, pieceToSeamAllowancePathD } from '../visualEngine'
import { expandBoundsForSeamAllowance, notchLine, notchPath, dartWedge } from '../pieceRendering'

const MM_TO_PT = 72 / 25.4

export type PaperSize = 'A4' | 'A1' | 'A0' | 'Letter'

function paperSizeMm(size: PaperSize): { w: number; h: number } {
  switch (size) {
    case 'Letter':
      return { w: 215.9, h: 279.4 }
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
      const totalTiledW = baseW * scale + margin * 2
      const totalTiledH = baseH * scale + margin * 2
      cols = Math.max(1, Math.ceil(totalTiledW / paper.w))
      rows = Math.max(1, Math.ceil(totalTiledH / paper.h))
      tileWmm = paper.w
      tileHmm = paper.h
    }
  }

  const pdf = await PDFDocument.create()
  pdf.setTitle(opts.title || 'PatternSoft export')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const notes = (opts.notes ?? '').trim()
  const techPack = opts.techPack
  const hasCover = notes || (techPack && ((techPack.materials ?? '').trim() || (techPack.cutList ?? '').trim()))

  if (hasCover) {
    const coverPage = pdf.addPage([mmToPt(210), mmToPt(297)])
    let y = 277
    coverPage.drawText(opts.title || 'Pattern', { x: mmToPt(20), y: mmToPt(y), font, size: 16, color: rgb(0.1, 0.1, 0.1) })
    y -= 10
    if (notes) {
      coverPage.drawText('Instructions / Notes', { x: mmToPt(20), y: mmToPt(y), font, size: 11, color: rgb(0.15, 0.15, 0.15) })
      y -= 6
      const noteLines = notes.split(/\r?\n/).slice(0, 25)
      for (const line of noteLines) {
        if (y < 40) break
        coverPage.drawText(line.slice(0, 120), { x: mmToPt(20), y: mmToPt(y), font, size: 10, color: rgb(0.2, 0.2, 0.2) })
        y -= 5
      }
      y -= 4
    }
    if (techPack?.materials?.trim()) {
      coverPage.drawText('Materials', { x: mmToPt(20), y: mmToPt(y), font, size: 11, color: rgb(0.15, 0.15, 0.15) })
      y -= 6
      const matLines = techPack.materials.trim().split(/\r?\n/).slice(0, 15)
      for (const line of matLines) {
        if (y < 40) break
        coverPage.drawText(line.slice(0, 120), { x: mmToPt(20), y: mmToPt(y), font, size: 10, color: rgb(0.2, 0.2, 0.2) })
        y -= 5
      }
      y -= 4
    }
    if (techPack?.cutList?.trim()) {
      coverPage.drawText('Cut list', { x: mmToPt(20), y: mmToPt(y), font, size: 11, color: rgb(0.15, 0.15, 0.15) })
      y -= 6
      const cutLines = techPack.cutList.trim().split(/\r?\n/).slice(0, 15)
      for (const line of cutLines) {
        if (y < 40) break
        coverPage.drawText(line.slice(0, 120), { x: mmToPt(20), y: mmToPt(y), font, size: 10, color: rgb(0.2, 0.2, 0.2) })
        y -= 5
      }
    }
  }

  const strokeMm = 0.6
  const seamStrokeMm = 0.4

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const pageWmm = tiled && paper ? paper.w : totalW
      const pageHmm = tiled && paper ? paper.h : totalH
      const page = pdf.addPage([mmToPt(pageWmm), mmToPt(pageHmm)])

      const tileX = c * tileWmm
      const tileY = r * tileHmm
      const overlap = tiled ? overlapMm : 0

      const transformPathMm = (d: string): string => {
        return svgpath(d)
          .translate(-bounds.minX, -bounds.minY)
          .scale(scaleX, scaleY)
          .translate(margin + overlap - tileX, margin + overlap - tileY)
          .scale(1, -1)
          .translate(0, pageHmm)
          .toString()
      }

      for (const piece of pieces) {
        if (!piece.points?.length) continue
        if (drawSeamLines) {
          const d = transformPathMm(pieceToPathD(piece))
          page.drawSvgPath(d, {
            x: 0,
            y: 0,
            scale: MM_TO_PT,
            borderColor: rgb(0, 0, 0),
            borderWidth: mmToPt(strokeMm),
          })
        }
        if (drawCutLines) {
          const saD0 = pieceToSeamAllowancePathD(piece)
          if (saD0) {
            const saD = transformPathMm(saD0)
            page.drawSvgPath(saD, {
              x: 0,
              y: 0,
              scale: MM_TO_PT,
              borderColor: rgb(0.86, 0.15, 0.15),
              borderWidth: mmToPt(seamStrokeMm),
              borderDashArray: [mmToPt(2.4), mmToPt(1.6)],
            })
          }
        }

        if (includeGrainlines && piece.grainLine) {
          const gl = piece.grainLine
          const glD0 = `M ${gl.from.x} ${gl.from.y} L ${gl.to.x} ${gl.to.y}`
          const glD = transformPathMm(glD0)
          page.drawSvgPath(glD, {
            x: 0,
            y: 0,
            scale: MM_TO_PT,
            borderColor: rgb(0.05, 0.65, 0.64),
            borderWidth: mmToPt(0.5),
            borderDashArray: [mmToPt(2), mmToPt(1.5)],
          })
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
              y: 0,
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
            const dartD = transformPathMm(`M ${w.apex.x} ${w.apex.y} L ${w.leg1.x} ${w.leg1.y} L ${w.dartPoint.x} ${w.dartPoint.y} L ${w.leg2.x} ${w.leg2.y} Z`)
            page.drawSvgPath(dartD, {
              x: 0,
              y: 0,
              scale: MM_TO_PT,
              borderColor: rgb(0, 0, 0),
              borderWidth: mmToPt(0.5),
            })
          }
        }

        if (includePieceLabels) {
          const label = formatPieceLabel(piece)
          if (label) {
            const pb = getBoundsForPieces([piece])
            const cx = (pb.minX + pb.maxX) / 2
            const cy = (pb.minY + pb.maxY) / 2
            const xDown = (cx - bounds.minX) * scaleX + (margin + overlap - tileX)
            const yDown = (cy - bounds.minY) * scaleY + (margin + overlap - tileY)
            const xPt = mmToPt(xDown)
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
            start: { x: mmToPt(x), y: 0 },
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
        page.drawText(`Grid: ${gridMm} mm`, {
          x: mmToPt(4),
          y: mmToPt(pageHmm - 6),
          font,
          size: 7,
          color: rgb(0.5, 0.5, 0.5),
        })
      }

      if (tiled && paper) {
        if (includePageNumbers) {
          const pageNum = r * cols + c + 1
          const totalPages = rows * cols
          const pageLabel = `Page ${pageNum} of ${totalPages}`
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
        if (includeTestSquare && r === 0 && c === 0) {
          const sq = testSquareSizeMm
          const left = pageWmm - margin - sq
          const bottomEdgeFromTop = pageHmm - margin
          const topEdgeFromTop = pageHmm - margin - sq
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
          const label = sq >= 10 ? `${sq / 10} cm` : `${sq} mm`
          page.drawText(label, {
            x: mmToPt(left),
            y: mmToPt(margin - 6),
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
        .scale(1, -1)
        .translate(0, pageHmm)
        .toString()
    }

    for (const piece of sizedPieces) {
      if (!piece.points?.length) continue
      const d = transformPathMm(pieceToPathD(piece))
      page.drawSvgPath(d, {
        x: 0,
        y: 0,
        scale: MM_TO_PT,
        borderColor: rgb(0, 0, 0),
        borderWidth: mmToPt(strokeMm),
      })
      if (includeSeamAllowance) {
        const saD0 = pieceToSeamAllowancePathD(piece)
        if (saD0) {
          const saD = transformPathMm(saD0)
          page.drawSvgPath(saD, {
            x: 0,
            y: 0,
            scale: MM_TO_PT,
            borderColor: rgb(0.86, 0.15, 0.15),
            borderWidth: mmToPt(seamStrokeMm),
            borderDashArray: [mmToPt(2.4), mmToPt(1.6)],
          })
        }
      }
      if (includeGrainlines && piece.grainLine) {
        const gl = piece.grainLine
        const glD = transformPathMm(`M ${gl.from.x} ${gl.from.y} L ${gl.to.x} ${gl.to.y}`)
        page.drawSvgPath(glD, {
          x: 0,
          y: 0,
          scale: MM_TO_PT,
          borderColor: rgb(0.05, 0.65, 0.64),
          borderWidth: mmToPt(0.5),
          borderDashArray: [mmToPt(2), mmToPt(1.5)],
        })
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
            y: 0,
            scale: MM_TO_PT,
            borderColor: rgb(0, 0, 0),
            borderWidth: mmToPt(0.5),
          })
        }
      }
      if (includePieceLabels) {
        const label = formatPieceLabel(piece)
        if (label) {
          const pb = getBoundsForPieces([piece])
          const cx = (pb.minX + pb.maxX) / 2
          const cy = (pb.minY + pb.maxY) / 2
          const xDown = (cx - bounds.minX) * effectiveScale + margin
          const yDown = (cy - bounds.minY) * effectiveScale + margin
          page.drawText(label, {
            x: mmToPt(xDown),
            y: mmToPt(pageHmm - yDown),
            font,
            size: 8,
            color: rgb(0.2, 0.23, 0.28),
          })
        }
      }
    }

    page.drawText(`Size ${sizeName}`, {
      x: mmToPt(8),
      y: mmToPt(pageHmm - 8),
      font,
      size: 12,
      color: rgb(0.2, 0.2, 0.2),
    })
  }

  return await pdf.save()
}

