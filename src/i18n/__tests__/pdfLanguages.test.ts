import { afterEach, describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { loadLocale } from '../../../scripts/i18n-keys.mjs'
import { LANGUAGES, setDictionary, type Language } from '..'
import { DEFAULT_BODY_MEASUREMENTS, getBlock } from '../../services/blocks'
import { exportPdfFromPieces } from '../../services/export/pdf'
import { buildTechPackData } from '../../services/export/specSheet'
import { exportTechPackPdf } from '../../services/export/techPackPdf'

// The PDF fonts only have Latin-1 letters: every language has to come out without the
// export throwing on a character it can't draw.
describe.each(LANGUAGES.map((l) => l.code).filter((c) => c !== 'en'))('PDF export in %s', (code) => {
  afterEach(() => setDictionary('en', null))

  it('writes the tiled pattern and the tech pack', async () => {
    setDictionary(code as Language, loadLocale(code))
    const block = getBlock('skirt-aline')
    const pieces = block.draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 25 }).map((p) => ({ ...p, interfacingCount: 1 }))
    const bytes = await exportPdfFromPieces({ title: block.name, pieces, tiled: true, paperSize: 'A4', includeSeamAllowance: true, includeTestSquare: true, overlapMm: 10, notes: 'Notes' })
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1)
    const grading = { baseSize: 'M', sizes: ['S', 'M', 'L'], deltas: {}, rules: [] }
    const pack = await exportTechPackPdf({ data: buildTechPackData(pieces, grading, block.name), pieces, notes: 'Notes' })
    expect(pack.length).toBeGreaterThan(0)
  })
})
