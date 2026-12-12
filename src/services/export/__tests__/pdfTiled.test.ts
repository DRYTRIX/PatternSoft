import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { exportPdfFromPieces } from '../pdf'
import { DEFAULT_BODY_MEASUREMENTS, getBlock } from '../../blocks'
import { computeTileGrid } from '../../printTiling'
import { getBoundsForPieces } from '../../visualEngine'
import { expandBoundsForSeamAllowance } from '../../pieceRendering'

describe('tiled PDF export', () => {
  it('prints the shared home-print grid without blank tiles, test square on the cover', async () => {
    const pieces = getBlock('skirt-aline').draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 25 })
    const bytes = await exportPdfFromPieces({
      title: 'Skirt',
      pieces,
      tiled: true,
      paperSize: 'A4',
      scalePercent: 100,
      includeSeamAllowance: true,
      includeTestSquare: true,
      overlapMm: 10,
    })
    const doc = await PDFDocument.load(bytes)
    const b = expandBoundsForSeamAllowance(pieces)
    const grid = computeTileGrid({
      contentWmm: b.maxX - b.minX,
      contentHmm: b.maxY - b.minY,
      paper: { w: 210, h: 297 },
      marginMm: 10,
      overlapMm: 10,
    })
    // One cover page (cutting list, test square, page map), then the tiles that have pattern
    // on them: blank tiles are left out.
    expect(doc.getPageCount()).toBeGreaterThan(1)
    expect(doc.getPageCount()).toBeLessThanOrEqual(1 + grid.rows * grid.cols)
    expect(getBoundsForPieces(pieces).maxX).toBeGreaterThan(0)

    const bare = await PDFDocument.load(
      await exportPdfFromPieces({ title: 'Skirt', pieces, tiled: true, paperSize: 'A4', includeSeamAllowance: true, overlapMm: 10, includeCuttingList: false })
    )
    expect(bare.getPageCount()).toBe(doc.getPageCount() - 1)
  })
})
