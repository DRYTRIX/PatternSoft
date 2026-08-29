import { describe, it, expect } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import type { GradingTable, PatternPiece } from '../../../types/visual'
import { createPointId } from '../../../types/visual'
import { buildTechPackData } from '../specSheet'
import { exportTechPackPdf } from '../techPackPdf'

function squarePiece(id: string, name: string): PatternPiece {
  return {
    id,
    name,
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 100, y: 0 },
      { id: createPointId(), x: 100, y: 80 },
      { id: createPointId(), x: 0, y: 80 },
    ],
    closed: true,
    notches: [],
  }
}

function grading(overrides: Partial<GradingTable> = {}): GradingTable {
  return { baseSize: 'M', sizes: ['S', 'M', 'L'], deltas: {}, rules: [], ...overrides }
}

describe('exportTechPackPdf', () => {
  it('produces a non-empty PDF for a simple pattern', async () => {
    const pieces = [squarePiece('p1', 'Front')]
    const data = buildTechPackData(pieces, grading(), 'Basic Tee')
    const bytes = await exportTechPackPdf({ data, pieces, notes: 'Sample construction note' })
    expect(bytes.length).toBeGreaterThan(0)
    // PDF files start with the "%PDF-" magic bytes.
    const header = new TextDecoder().decode(bytes.slice(0, 5))
    expect(header).toBe('%PDF-')
  })

  it('handles enough pieces to wrap across multiple thumbnail pages without throwing', async () => {
    const pieces = Array.from({ length: 20 }, (_, i) => squarePiece(`p${i}`, `Piece ${i}`))
    const data = buildTechPackData(pieces, grading(), 'Many Pieces')
    const bytes = await exportTechPackPdf({ data, pieces })
    expect(bytes.length).toBeGreaterThan(0)
  })

  it('handles an empty piece list without throwing', async () => {
    const data = buildTechPackData([], grading(), 'Empty')
    const bytes = await exportTechPackPdf({ data, pieces: [] })
    expect(bytes.length).toBeGreaterThan(0)
  })

  it('paginates the BOM and POM tables instead of dropping rows past one page', async () => {
    const pieces = Array.from({ length: 60 }, (_, i) => squarePiece(`p${i}`, `Piece ${i}`))
    const data = buildTechPackData(pieces, grading(), 'Large Style')
    expect(data.bom.length).toBe(60)
    expect(data.pom.length).toBe(60)

    const bytes = await exportTechPackPdf({ data, pieces })
    const pdf = await PDFDocument.load(bytes)
    // Cover + (BOM spilling to >=2 pages) + (POM spilling to >=2 pages) + thumbnails
    // — well beyond the 4 fixed pages a single-page-per-section layout would produce.
    expect(pdf.getPageCount()).toBeGreaterThan(4)
  })
})
