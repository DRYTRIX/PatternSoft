import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ChangeMeasurementsDialog } from '../ChangeMeasurementsDialog'
import { SettingsProvider } from '../../context/SettingsContext'
import { STANDARD_SIZES, createDraftedPattern, loadBodyProfiles, upsertBodyProfile } from '../../services/blocks'

const m40 = STANDARD_SIZES.find((s) => s.id === '40')!.m

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('patternsoft-settings:v1', JSON.stringify({ units: 'cm' }))
})

function setup() {
  const { pieces, grading } = createDraftedPattern('skirt-straight', 'Me', m40, { seamMm: 15, hemMm: 30 })
  upsertBodyProfile({ id: 'p1', name: 'Me', measurements: m40, updatedAt: '' })
  const onApply = vi.fn()
  const onClose = vi.fn()
  render(
    <SettingsProvider>
      <ChangeMeasurementsDialog open onClose={onClose} pieces={pieces} grading={grading} onApply={onApply} />
    </SettingsProvider>,
  )
  return { onApply, onClose, pieces }
}

describe('ChangeMeasurementsDialog', () => {
  it('only asks for what this garment uses, and needs a change before redrafting', () => {
    setup()
    expect(screen.getByLabelText('Waist')).toBeInTheDocument()
    expect(screen.queryByLabelText('Bust')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Redraft pattern' })).toBeDisabled()
  })

  it('redrafts with the new number, says what changed and updates the saved measurements', () => {
    const { onApply, onClose, pieces } = setup()
    fireEvent.change(screen.getByLabelText('Waist'), { target: { value: String(m40.waist / 10 + 4) } })
    expect(screen.getByText(/Was /)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Redraft pattern' }))
    expect(onApply).toHaveBeenCalledTimes(1)
    const [result, message] = onApply.mock.calls[0]
    expect(result.grading.draftSource.measurementsBySize.Me.waist).toBeCloseTo(m40.waist + 40, 6)
    expect(result.pieces.map((p: { id: string }) => p.id)).toEqual(pieces.map((p) => p.id))
    expect(message).toMatch(/new waist/)
    expect(onClose).toHaveBeenCalled()
    expect(loadBodyProfiles()[0].measurements.waist).toBeCloseTo(m40.waist + 40, 6)
  })
})
