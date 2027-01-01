// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PrintPreviewDialog } from '../PrintPreviewDialog'
import { SettingsProvider } from '../../context/SettingsContext'
import { DEFAULT_BODY_MEASUREMENTS, getBlock } from '../../services/blocks'
import { buildTiledPrintSvgsFromPieces } from '../../services/printPattern'
import { createEmptyGrading } from '../../services/visualDefaults'

const pieces = getBlock('skirt-aline').draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 30 })
const grading = createEmptyGrading(['40'], '40')

afterEach(cleanup)
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('patternsoft-settings:v1', JSON.stringify({ version: 1, units: 'cm', privacyNoticeSeen: true }))
})

function renderDialog() {
  return render(
    <SettingsProvider>
      <PrintPreviewDialog open onClose={() => {}} title="Skirt" pieces={pieces} grading={grading} sizeName="40" defaultPaperSize="A4" defaultScalePercent={100} />
    </SettingsProvider>
  )
}

describe('PrintPreviewDialog', () => {
  it('corrects the scale from the measured test square, and remembers it', () => {
    renderDialog()
    fireEvent.change(screen.getByLabelText('It measured'), { target: { value: '4,9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Correct the scale' }))
    expect((screen.getByLabelText('Scale percent') as HTMLInputElement).value).toBe('102')
    expect(screen.getByText(/Printing at 102% to make up for your printer/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('patternsoft-settings:v1')!).export.scalePercent).toBe(102)
    fireEvent.click(screen.getByRole('button', { name: 'Back to 100%' }))
    expect((screen.getByLabelText('Scale percent') as HTMLInputElement).value).toBe('100')
  })

  it('refuses a measurement that is not a printer error', () => {
    renderDialog()
    fireEvent.change(screen.getByLabelText('It measured'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Correct the scale' }))
    expect(screen.getByRole('alert').textContent).toMatch(/too far off/)
    expect((screen.getByLabelText('Scale percent') as HTMLInputElement).value).toBe('100')
  })

  it('offers A3 and Tabloid, which need fewer pages than A4', () => {
    renderDialog()
    expect(screen.getByRole('radio', { name: /A3/ })).toBeTruthy()
    expect(screen.getByRole('radio', { name: /Tabloid/ })).toBeTruthy()
    const pages = (paperSize: 'A4' | 'A3' | 'Tabloid') =>
      buildTiledPrintSvgsFromPieces({ pieces, grading, sizeName: '40', paperSize, scalePercent: 100 }).svgs.length
    expect(pages('A3')).toBeLessThan(pages('A4'))
    expect(pages('Tabloid')).toBeLessThan(pages('A4'))
  })
})
