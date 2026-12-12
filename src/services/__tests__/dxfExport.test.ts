/**
 * DXF export tests. Covers the typed-seamAllowance fix (piecesToDxf previously only
 * read the deprecated piece.seamAllowanceMm and silently ignored piece.seamAllowance)
 * and that arc segments produce a real PATTERN polyline rather than a straight chord.
 */
import { describe, it, expect } from 'vitest'
import type { PatternPiece } from '../../types/visual'
import { createPointId } from '../../types/visual'
import { piecesToDxf } from '../dxfExport'

function squarePiece(overrides: Partial<PatternPiece> = {}): PatternPiece {
  return {
    id: 'piece-1',
    name: 'Test',
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 100, y: 0 },
      { id: createPointId(), x: 100, y: 80 },
      { id: createPointId(), x: 0, y: 80 },
    ],
    closed: true,
    notches: [],
    ...overrides,
  }
}

describe('piecesToDxf seam allowance', () => {
  it('emits a SEAM_ALLOW layer for the typed seamAllowance field, not just the deprecated seamAllowanceMm', () => {
    const piece = squarePiece({ seamAllowance: { defaultMm: 10 } })
    const dxf = piecesToDxf([piece], { includeSeamAllowance: true })
    expect(dxf).toContain('SEAM_ALLOW')
  })

  it('emits nothing on SEAM_ALLOW when there is no seam allowance at all', () => {
    const piece = squarePiece()
    const dxf = piecesToDxf([piece], { includeSeamAllowance: true })
    expect(dxf).not.toContain('SEAM_ALLOW')
  })

  it('still honors the deprecated seamAllowanceMm field for backward compatibility', () => {
    const piece = squarePiece({ seamAllowanceMm: 6 })
    const dxf = piecesToDxf([piece], { includeSeamAllowance: true })
    expect(dxf).toContain('SEAM_ALLOW')
  })
})

describe('piecesToDxf header', () => {
  it('always declares millimeter units via $INSUNITS, regardless of layer scheme', () => {
    const dxf = piecesToDxf([squarePiece()])
    expect(dxf).toContain('$INSUNITS')
    // $INSUNITS is immediately followed by group code 70 and value 4 (millimeters).
    expect(dxf).toMatch(/\$INSUNITS\n70\n4\n/)
  })
})

describe('piecesToDxf named layer scheme (default, backward compatible)', () => {
  it('uses PATTERN for the piece boundary and SEAM_ALLOW for the offset, unconditionally', () => {
    const piece = squarePiece({ seamAllowance: { defaultMm: 10 } })
    const dxf = piecesToDxf([piece], { layerScheme: 'named' })
    expect(dxf).toContain('8\nPATTERN\n')
    expect(dxf).toContain('8\nSEAM_ALLOW\n')
    expect(dxf).not.toContain('8\n1\n')
    expect(dxf).not.toContain('8\n14\n')
  })
})

describe('piecesToDxf astm layer scheme', () => {
  it('puts the seam-allowance offset on layer "1" (the cut boundary) and the net shape on "14" (sew line)', () => {
    const piece = squarePiece({ seamAllowance: { defaultMm: 10 } })
    const dxf = piecesToDxf([piece], { layerScheme: 'astm' })
    expect(dxf).toContain('8\n1\n')
    expect(dxf).toContain('8\n14\n')
    expect(dxf).not.toContain('PATTERN')
    expect(dxf).not.toContain('SEAM_ALLOW')
  })

  it('puts the piece boundary itself on layer "1" when there is no seam allowance, and omits layer "14"', () => {
    const piece = squarePiece()
    const dxf = piecesToDxf([piece], { layerScheme: 'astm' })
    expect(dxf).toContain('8\n1\n')
    expect(dxf).not.toContain('8\n14\n')
  })

  it('uses layer "7" for grainlines and "4" for notches', () => {
    const piece = squarePiece({
      grainLine: { from: { x: 10, y: 10 }, to: { x: 10, y: 70 } },
    })
    piece.notches = [{ id: 'n1', pointId: piece.points[0].id, t: 0.5, side: 'left' }]
    const dxf = piecesToDxf([piece], { layerScheme: 'astm' })
    expect(dxf).toContain('8\n7\n')
    expect(dxf).toContain('8\n4\n')
  })
})

describe('piecesToDxf arc handling', () => {
  it('flattens an arc segment into a multi-vertex PATTERN polyline, not a straight chord', () => {
    const piece: PatternPiece = {
      id: 'piece-arc',
      name: 'Arc piece',
      points: [
        { id: createPointId(), x: 10, y: 0, arc: { radius: 10, sweep: 'ccw' } },
        { id: createPointId(), x: 0, y: 10 },
        { id: createPointId(), x: 0, y: 0 },
      ],
      closed: true,
      notches: [],
    }
    const dxf = piecesToDxf([piece], { includeSeamAllowance: false, curveSegments: 12 })
    const vertexCount = (dxf.match(/VERTEX/g) ?? []).length
    // A 3-point piece with a straight chord would produce 3 vertices; the arc
    // segment must tessellate into more than that.
    expect(vertexCount).toBeGreaterThan(3)
  })
})

describe('piecesToDxf labels', () => {
  const piece: PatternPiece = {
    id: 'p-label',
    name: 'Skirt front',
    points: [
      { id: createPointId(), x: 0, y: 0 },
      { id: createPointId(), x: 200, y: 0 },
      { id: createPointId(), x: 200, y: 300 },
      { id: createPointId(), x: 0, y: 300 },
    ],
    closed: true,
    notches: [],
    cutCount: 1,
    cutOnFold: true,
    interfacingCount: 1,
    labelSize: '40',
    pieceAnnotations: [{ id: 'a1', x: 10, y: 20, text: 'CF fold' }],
  }

  it('writes the name, how to cut it, the size and notes as text', () => {
    const dxf = piecesToDxf([piece], { layerScheme: 'astm' })
    const texts = [...dxf.matchAll(/0\nTEXT\n8\n15\n[\s\S]*?\n1\n([^\n]+)\n/g)].map((m) => m[1])
    expect(texts).toEqual(['Skirt front', 'Cut 1 on fold + 1 interfacing', 'Size 40', 'CF fold'])
  })

  it('can leave the text out', () => {
    expect(piecesToDxf([piece], { includeLabels: false })).not.toContain('TEXT')
  })
})
