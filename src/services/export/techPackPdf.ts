/**
 * Renders TechPackData (specSheet.ts) to a multi-page PDF: cover, BOM/cut-list
 * table, POM chart (one column pair per size), and piece thumbnails. Follows the
 * same pdf-lib conventions as `pdf.ts` (A4, mm-to-pt conversion, Helvetica).
 */
import { pdfSafeText } from './pdf'
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib'
import type { PatternPiece } from '../../types/visual'
import { getBounds, pieceToPathD } from '../visualEngine'
import type { TechPackData } from './specSheet'
import { decimal, t } from '../../i18n'
import { pieceDisplayName } from '../../utils/pieceLabel'

const MM_TO_PT = 72 / 25.4
const PAGE_W_MM = 210
const PAGE_H_MM = 297
const MARGIN_MM = 18

function mm(n: number): number {
  return n * MM_TO_PT
}

function newPage(pdf: PDFDocument): PDFPage {
  return pdf.addPage([mm(PAGE_W_MM), mm(PAGE_H_MM)])
}

function drawHeading(page: PDFPage, font: PDFFont, text: string, yMm: number) {
  page.drawText(pdfSafeText(text), { x: mm(MARGIN_MM), y: mm(PAGE_H_MM - yMm), font, size: 14, color: rgb(0.1, 0.1, 0.1) })
}

function drawSmall(page: PDFPage, font: PDFFont, text: string, xMm: number, yMm: number, opts?: { size?: number; color?: [number, number, number] }) {
  const [r, g, b] = opts?.color ?? [0.25, 0.25, 0.28]
  page.drawText(pdfSafeText(text), { x: mm(xMm), y: mm(PAGE_H_MM - yMm), font, size: opts?.size ?? 9, color: rgb(r, g, b) })
}

/**
 * If the current cursor `y` would run off the bottom margin, starts a fresh page
 * (redrawing the table header via `drawHeader`) and returns its new cursor `y`.
 * Otherwise returns `page`/`y` unchanged. Shared by the BOM and POM loops so a
 * table longer than one page paginates instead of silently dropping rows.
 */
function ensureRoomOrNewPage(
  pdf: PDFDocument,
  page: PDFPage,
  y: number,
  drawHeader: (p: PDFPage) => number
): { page: PDFPage; y: number } {
  if (y <= PAGE_H_MM - MARGIN_MM) return { page, y }
  const next = newPage(pdf)
  return { page: next, y: drawHeader(next) }
}

export async function exportTechPackPdf(opts: {
  data: TechPackData
  pieces: PatternPiece[]
  notes?: string
}): Promise<Uint8Array> {
  const { data, pieces, notes } = opts
  const pdf = await PDFDocument.create()
  pdf.setTitle(`${data.styleName || 'Pattern'} — Tech Pack`)
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold)

  // --- Cover page ---
  const cover = newPage(pdf)
  cover.drawText(pdfSafeText(data.styleName || 'Pattern'), { x: mm(MARGIN_MM), y: mm(PAGE_H_MM - 40), font: fontBold, size: 24, color: rgb(0.1, 0.1, 0.1) })
  drawSmall(cover, font, t('Tech Pack'), MARGIN_MM, 50, { size: 12 })
  drawSmall(cover, font, t('Generated {0}', new Date().toISOString().slice(0, 10)), MARGIN_MM, 60)
  drawSmall(cover, font, `Sizes: ${data.sizes.join(', ') || '—'}`, MARGIN_MM, 68)
  drawSmall(cover, font, `Pieces: ${data.bom.length}`, MARGIN_MM, 76)
  if (notes?.trim()) {
    drawSmall(cover, fontBold, 'Notes', MARGIN_MM, 92, { size: 11 })
    const lines = notes.trim().split(/\r?\n/).slice(0, 30)
    lines.forEach((line, i) => drawSmall(cover, font, line.slice(0, 110), MARGIN_MM, 100 + i * 5))
  }

  // --- BOM / cut list ---
  const bomCols = [
    { label: t('Piece'), x: MARGIN_MM, w: 70 },
    { label: t('Cut qty'), x: MARGIN_MM + 72, w: 20 },
    { label: t('Fabric'), x: MARGIN_MM + 94, w: 45 },
    { label: t('Area (m²)'), x: MARGIN_MM + 141, w: 25 },
    { label: t('Perimeter (m)'), x: MARGIN_MM + 168, w: 25 },
  ]
  const drawBomHeader = (p: PDFPage): number => {
    drawHeading(p, fontBold, t('Bill of Materials / Cut List'), 24)
    const headerY = 36
    for (const col of bomCols) drawSmall(p, fontBold, col.label, col.x, headerY, { size: 9.5 })
    return headerY + 6
  }
  let bom = newPage(pdf)
  let y = drawBomHeader(bom)
  let totalArea = 0
  for (const row of data.bom) {
    ;({ page: bom, y } = ensureRoomOrNewPage(pdf, bom, y, drawBomHeader))
    drawSmall(bom, font, row.pieceName.slice(0, 34), bomCols[0].x, y)
    drawSmall(bom, font, String(row.cutCount), bomCols[1].x, y)
    drawSmall(bom, font, row.fabricGroup.slice(0, 22), bomCols[2].x, y)
    drawSmall(bom, font, decimal(row.areaM2.toFixed(3)), bomCols[3].x, y)
    drawSmall(bom, font, decimal(row.perimeterM.toFixed(2)), bomCols[4].x, y)
    totalArea += row.areaM2 * row.cutCount
    y += 6
  }
  ;({ page: bom, y } = ensureRoomOrNewPage(pdf, bom, y + 4, drawBomHeader))
  drawSmall(bom, fontBold, t('Total fabric area (all pieces × cut qty): {0} m²', decimal(totalArea.toFixed(3))), MARGIN_MM, y, { size: 10 })

  // --- POM chart ---
  const pieceColW = 55
  const sizeColW = Math.min(28, (PAGE_W_MM - 2 * MARGIN_MM - pieceColW) / Math.max(1, data.sizes.length))
  const drawPomHeader = (p: PDFPage): number => {
    drawHeading(p, fontBold, t('Point of Measure (bounding box per size)'), 24)
    drawSmall(p, font, t('Width × height of each piece’s bounding box at each size, in mm.'), MARGIN_MM, 32)
    const headerY = 44
    drawSmall(p, fontBold, 'Piece', MARGIN_MM, headerY, { size: 9.5 })
    data.sizes.forEach((sizeName, i) => {
      drawSmall(p, fontBold, sizeName, MARGIN_MM + pieceColW + i * sizeColW, headerY, { size: 9.5 })
    })
    return headerY + 6
  }
  let pom = newPage(pdf)
  y = drawPomHeader(pom)
  for (const row of data.pom) {
    ;({ page: pom, y } = ensureRoomOrNewPage(pdf, pom, y, drawPomHeader))
    drawSmall(pom, font, row.pieceName.slice(0, 28), MARGIN_MM, y)
    data.sizes.forEach((sizeName, i) => {
      const wh = row.bySize[sizeName]
      const text = wh ? `${wh.widthMm.toFixed(0)}×${wh.heightMm.toFixed(0)}` : '—'
      drawSmall(pom, font, text, MARGIN_MM + pieceColW + i * sizeColW, y, { size: 8.5 })
    })
    y += 6
  }

  // --- Piece thumbnails ---
  const usable = pieces.filter((p) => p.closed && (p.points?.length ?? 0) >= 3)
  const thumbsPerRow = 3
  const thumbW = (PAGE_W_MM - 2 * MARGIN_MM) / thumbsPerRow
  const thumbH = 55
  let thumbPage: PDFPage | null = null
  let col = 0
  let row = 0
  const maxRows = Math.max(1, Math.floor((PAGE_H_MM - MARGIN_MM - 30) / thumbH))
  for (const piece of usable) {
    // A fresh page is needed exactly when we're at the top-left cell: either the
    // very first piece, or right after wrapping past the last row on this page.
    if (thumbPage === null || (col === 0 && row === 0)) {
      thumbPage = newPage(pdf)
      drawHeading(thumbPage, fontBold, t('Piece thumbnails'), 24)
    }
    const b = getBounds(piece)
    const w = Math.max(1, b.maxX - b.minX)
    const h = Math.max(1, b.maxY - b.minY)
    const pad = 6
    const scale = Math.min((thumbW - pad * 2) / w, (thumbH - pad * 2 - 8) / h, 3)
    const cellX = MARGIN_MM + col * thumbW
    const cellYTop = 32 + row * thumbH
    const d = pieceToPathD(piece)
    thumbPage.drawSvgPath(d, {
      x: mm(cellX + pad - b.minX * scale),
      // drawSvgPath draws y-down from (x, y): anchor at the top of the thumbnail.
      y: mm(PAGE_H_MM - (cellYTop + 8) + b.minY * scale),
      scale: MM_TO_PT * scale,
      borderColor: rgb(0.15, 0.15, 0.18),
      borderWidth: 1,
    })
    drawSmall(thumbPage, font, pieceDisplayName(piece.name).slice(0, 22), cellX, cellYTop + thumbH - 2, { size: 8 })
    col++
    if (col >= thumbsPerRow) {
      col = 0
      row++
    }
    if (row >= maxRows) {
      row = 0
      col = 0
    }
  }

  return await pdf.save()
}
