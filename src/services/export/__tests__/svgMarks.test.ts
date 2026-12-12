import { describe, expect, it } from 'vitest'
import { createDraftedPattern, STANDARD_SIZES } from '../../blocks'
import { exportSvgFromPieces } from '../svg'
import { exportPdfFromPieces } from '../pdf'
import { grainlinePathD } from '../../pieceRendering'

const { pieces } = createDraftedPattern('skirt-aline', '40', STANDARD_SIZES[2].m, { seamMm: 15, hemMm: 25 })
const front = pieces[0]

describe('exported marks', () => {
  it('SVG carries the inner lines, notes and an arrowed grainline', () => {
    const svg = exportSvgFromPieces({ title: 'T', pieces: [front], includePieceLabels: true })
    expect(front.internalPaths?.length).toBeGreaterThan(0)
    expect(svg).toContain('stroke-dasharray="1.5 1.5"') // hip line
    expect(svg).toContain('>CF fold<')
    expect(svg).toContain(grainlinePathD(front.grainLine!, 4))
    // Cut on the solid line, sew on the dashed one.
    expect(svg).toContain('stroke-dasharray="4 2"')
  })

  it('grainline path has a head at each end', () => {
    const d = grainlinePathD({ from: { x: 0, y: 0 }, to: { x: 0, y: 100 } }, 5)
    expect(d.match(/M /g)?.length).toBe(3)
    expect(grainlinePathD({ from: { x: 1, y: 1 }, to: { x: 1, y: 1 } })).toBe('')
  })

  it('PDF export survives text the PDF font cannot draw', async () => {
    const named = { ...front, name: 'Front ½ 🧵' }
    const bytes = await exportPdfFromPieces({ title: 'Skirt — ✂️', pieces: [named], includePieceLabels: true, notes: 'Hem ½″ 🪡' })
    expect(bytes.length).toBeGreaterThan(1000)
  })
})

import { piecesToDxf } from '../../dxfExport'

describe('DXF orientation and marks', () => {
  it('flips y (DXF points up) and carries darts and inner lines', () => {
    const dxf = piecesToDxf([front], { includeSeamAllowance: false })
    const ys = [...dxf.matchAll(/\n20\n(-?[\d.]+)/g)].map((m) => Number(m[1]))
    expect(Math.max(...ys)).toBeLessThanOrEqual(0.001)
    expect(dxf).toContain('\nINTERNAL\n')
  })
})
