import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { MyMeasurementsView } from '../MyMeasurementsView'
import { SettingsProvider } from '../../context/SettingsContext'
import { loadBodyProfiles } from '../../services/blocks'

const SMIS = `<?xml version="1.0" encoding="UTF-8"?>
<smis><version>0.3.4</version><unit>cm</unit>
<personal><given-name>An</given-name><family-name>Janssens</family-name></personal>
<body-measurements><m name="bust_circ" value="96"/><m name="waist_circ" value="78"/><m name="head_circ" value="56"/></body-measurements>
</smis>`

function upload(name: string, text: string) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [new File([text], name)] } })
}

describe('My measurements: import from a file', () => {
  beforeEach(() => localStorage.clear())

  it('adds a person from a Seamly2D file and says what was not in it', async () => {
    render(<SettingsProvider><MyMeasurementsView /></SettingsProvider>)
    upload('an.smis', SMIS)
    await waitFor(() => expect(loadBodyProfiles()).toHaveLength(1))
    const p = loadBodyProfiles()[0]
    expect(p.name).toBe('An Janssens')
    expect(p.measurements.bust).toBe(960)
    expect(p.measurements.waist).toBe(780)
    // No high bust in the file: the standard cup is kept.
    expect(p.measurements.bust - p.measurements.highBust).toBe(50)
    const note = await screen.findByRole('status')
    expect(note.textContent).toContain('Read 2 of 14 measurements from an.smis.')
    expect(note.textContent).toContain('Not used: head_circ.')
  })

  it('adds a person from a FreeSewing measurements set', async () => {
    render(<SettingsProvider><MyMeasurementsView /></SettingsProvider>)
    const set = { type: 'measurementsSet', name: 'Joost', measurements: { chest: 1010, seat: 1030, hpsToWaistBack: 440 }, units: 'metric' }
    upload('set-1234.json', JSON.stringify(set))
    await waitFor(() => expect(loadBodyProfiles()).toHaveLength(1))
    const p = loadBodyProfiles()[0]
    expect(p.name).toBe('Joost')
    expect(p.measurements.bust).toBe(1010)
    expect(p.measurements.hip).toBe(1030)
    const note = await screen.findByRole('status')
    expect(note.textContent).toContain('Read 2 of 14 measurements from set-1234.json.')
    expect(note.textContent).toContain('Not used: hpsToWaistBack.')
  })

  it('says so when a file cannot be used, and adds nobody', async () => {
    render(<SettingsProvider><MyMeasurementsView /></SettingsProvider>)
    upload('shoes.csv', 'shoe size,39')
    expect((await screen.findByRole('alert')).textContent).toBe('No body measurements PatternSoft uses were found in the file.')
    expect(loadBodyProfiles()).toHaveLength(0)
  })
})
