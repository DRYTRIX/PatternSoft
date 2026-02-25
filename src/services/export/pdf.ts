import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import svgpath from 'svgpath'
import type { PatternPiece } from '../../types/visual'
import { getBoundsForPieces, pieceToPathD, pieceToSeamAllowancePathD } from '../visualEngine'
import { expandBoundsForSeamAllowance, notchLine } from '../pieceRendering'

const MM_TO_PT = 72 / 25.4

export type PaperSize = 'A4' | 'Letter'

function paperSizeMm(size: PaperSize): { w: number; h: number } {
  if (size === 'Letter') return { w: 215.9, h: 279.4 }
  return { w: 210, h: 297 }
}

function mmToPt(mm: number): number {
  return mm * MM_TO_PT
}

export async function exportPdfFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  paperSize?: PaperSize
  tiled?: boolean
  scalePercent?: number
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
}): Promise<Uint8Array> {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false
  const tiled = opts.tiled ?? false
  const paper = tiled ? paperSizeMm(opts.paperSize ?? 'A4') : null

  const scale = Math.max(0.1, Math.min(5, (Number(opts.scalePercent ?? 100) || 100) / 100))
  const pieces = opts.pieces ?? []
  const bounds = includeSeamAllowance ? expandBoundsForSeamAllowance(pieces) : getBoundsForPieces(pieces)
  const baseW = Math.max(1, bounds.maxX - bounds.minX)
  const baseH = Math.max(1, bounds.maxY - bounds.minY)
  const totalW = baseW * scale + margin * 2
  const totalH = baseH * scale + margin * 2

  const cols = tiled && paper ? Math.max(1, Math.ceil(totalW / paper.w)) : 1
  const rows = tiled && paper ? Math.max(1, Math.ceil(totalH / paper.h)) : 1

  const pdf = await PDFDocument.create()
  pdf.setTitle(opts.title || 'PatternSoft export')
  const font = await pdf.embedFont(StandardFonts.Helvetica)

  const strokeMm = 0.6
  const seamStrokeMm = 0.4

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const pageWmm = tiled && paper ? paper.w : totalW
      const pageHmm = tiled && paper ? paper.h : totalH
      const page = pdf.addPage([mmToPt(pageWmm), mmToPt(pageHmm)])

      const tileX = c * pageWmm
      const tileY = r * pageHmm

      const transformPathMm = (d: string): string => {
        // Normalize to bounds, scale, translate into tile, then flip Y into PDF coordinate system.
        return svgpath(d)
          .translate(-bounds.minX, -bounds.minY)
          .scale(scale, scale)
          .translate(margin - tileX, margin - tileY)
          .scale(1, -1)
          .translate(0, pageHmm)
          .toString()
      }

      for (const piece of pieces) {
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
            const seg = notchLine(piece, notch)
            if (!seg) continue
            const notchD = transformPathMm(`M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}`)
            page.drawSvgPath(notchD, {
              x: 0,
              y: 0,
              scale: MM_TO_PT,
              borderColor: rgb(0, 0, 0),
              borderWidth: mmToPt(0.5),
            })
          }
        }

        if (includePieceLabels && piece.name) {
          const pb = getBoundsForPieces([piece])
          const cx = (pb.minX + pb.maxX) / 2
          const cy = (pb.minY + pb.maxY) / 2
          const xDown = (cx - bounds.minX) * scale + (margin - tileX)
          const yDown = (cy - bounds.minY) * scale + (margin - tileY)
          const xPt = mmToPt(xDown)
          const yPt = mmToPt(pageHmm - yDown)
          page.drawText(piece.name, {
            x: xPt,
            y: yPt,
            font,
            size: 8,
            color: rgb(0.2, 0.23, 0.28),
          })
        }
      }

      if (tiled && paper) {
        const label = `${r + 1}/${rows} · ${c + 1}/${cols}`
        page.drawText(label, {
          x: mmToPt(pageWmm - 8),
          y: mmToPt(6),
          font,
          size: 7,
          color: rgb(0.4, 0.4, 0.4),
        })
      }
    }
  }

  return await pdf.save()
}

