// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { SewingGuideDialog } from '../SewingGuideDialog'
import { sewingGuideHtml } from '../../services/sewingGuidePrint'
import { DEFAULT_BODY_MEASUREMENTS, getBlock } from '../../services/blocks'
import { sewingGuide } from '../../services/sewingGuide'

afterEach(cleanup)

function skirtGuide() {
  const options = { seamMm: 15, hemMm: 30 }
  const pieces = getBlock('skirt-aline').draft(DEFAULT_BODY_MEASUREMENTS, options)
  return sewingGuide({ blockId: 'skirt-aline', options, measurementsBySize: { '40': { ...DEFAULT_BODY_MEASUREMENTS } } }, '40', pieces, 'cm')
}

describe('SewingGuideDialog', () => {
  it('lists what to buy and numbers the steps', () => {
    render(<SewingGuideDialog open onClose={() => {}} guide={skirtGuide()} title="My skirt" units="cm" />)
    expect(screen.getByText('What you need')).toBeTruthy()
    expect(screen.getByText('Main fabric')).toBeTruthy()
    expect(screen.getByText('Invisible zip, 20 cm')).toBeTruthy()
    expect(screen.getByText('Fusible interfacing')).toBeTruthy()
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(8)
    expect(screen.getByText('Sew the zip.')).toBeTruthy()
  })

  it('renders nothing without a guide', () => {
    const { container } = render(<SewingGuideDialog open onClose={() => {}} guide={null} title="x" units="cm" />)
    expect(container.innerHTML).toBe('')
  })

  it('prints the same content, escaped', () => {
    const html = sewingGuideHtml(skirtGuide()!, 'Skirt <A>', 'cm')
    expect(html).toContain('<title>Skirt &lt;A&gt;</title>')
    expect(html).toContain('Sew the darts.')
    expect(html).toContain('Invisible zip, 20 cm')
  })
})
