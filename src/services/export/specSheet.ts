/**
 * Tech pack data: a bill-of-materials/cut-list table and a point-of-measure (POM)
 * chart across every graded size, built purely from data already in the pattern
 * (no hand-placed POM markers exist in the data model yet, so POM rows are each
 * piece's bounding-box width/height and perimeter — real size-comparison data,
 * not invented numbers). Rendering (PDF) lives in `techPackPdf.ts`; this module
 * is the pure, testable data builder.
 *
 * Supersedes the old `exportSpecSheetCsv`, which was never wired into the export
 * UI and only reported area/perimeter/segment count with no BOM or per-size data.
 */
import type { GradingTable, PatternPiece } from '../../types/visual'
import { applyGradingToPiece, getBounds, getPieceAreaMm, getSegmentLengthMm } from '../visualEngine'
import { t } from '../../i18n'

export interface TechPackBomRow {
  pieceName: string
  cutCount: number
  fabricGroup: string
  areaM2: number
  perimeterM: number
}

export interface TechPackPomRow {
  pieceName: string
  /** sizeName -> { widthMm, heightMm } from that size's bounding box. */
  bySize: Record<string, { widthMm: number; heightMm: number }>
}

export interface TechPackData {
  styleName: string
  sizes: string[]
  bom: TechPackBomRow[]
  pom: TechPackPomRow[]
}

function perimeterMm(piece: PatternPiece): number {
  if (!piece.closed || piece.points.length < 2) return 0
  let total = 0
  const segCount = piece.points.length
  for (let i = 0; i < segCount; i++) total += getSegmentLengthMm(piece, i)
  return total
}

export function buildTechPackData(pieces: PatternPiece[], grading: GradingTable, styleName: string): TechPackData {
  const usablePieces = pieces.filter((p) => p.closed && (p.points?.length ?? 0) >= 3)
  const sizes = grading.sizes?.length ? grading.sizes : [grading.baseSize].filter(Boolean)

  const bom: TechPackBomRow[] = usablePieces.map((piece) => ({
    pieceName: piece.name || t('Unnamed piece'),
    cutCount: Number.isFinite(piece.cutCount) && (piece.cutCount as number) > 0 ? (piece.cutCount as number) : 1,
    fabricGroup: (piece.group ?? '').trim() || t('Main fabric'),
    areaM2: getPieceAreaMm(piece) / 1_000_000,
    perimeterM: perimeterMm(piece) / 1000,
  }))

  const pom: TechPackPomRow[] = usablePieces.map((piece) => {
    const bySize: Record<string, { widthMm: number; heightMm: number }> = {}
    for (const sizeName of sizes) {
      const sized = sizeName === grading.baseSize ? piece : applyGradingToPiece(piece, grading, sizeName)
      const b = getBounds(sized)
      bySize[sizeName] = { widthMm: b.maxX - b.minX, heightMm: b.maxY - b.minY }
    }
    return { pieceName: piece.name || t('Unnamed piece'), bySize }
  })

  return { styleName, sizes, bom, pom }
}
