import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AddPieceDialog } from '../AddPieceDialog'
import { SettingsProvider } from '../../context/SettingsContext'
import { STANDARD_SIZES, createDraftedPattern } from '../../services/blocks'
import { waistSeamMm } from '../../services/patternEdges'

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('patternsoft-settings:v1', JSON.stringify({ units: 'mm' }))
})

describe('AddPieceDialog', () => {
  const { pieces } = createDraftedPattern('skirt-aline', 'Me', STANDARD_SIZES[2].m, { seamMm: 15, hemMm: 30 })

  function setup() {
    const onAdd = vi.fn()
    const onDrawOwn = vi.fn()
    render(
      <SettingsProvider>
        <AddPieceDialog open pieces={pieces} onClose={() => {}} onAdd={onAdd} onDrawOwn={onDrawOwn} />
      </SettingsProvider>,
    )
    return { onAdd, onDrawOwn }
  }

  it('sizes the waistband to this pattern’s waist seam', () => {
    const { onAdd } = setup()
    expect(screen.getByText(/Waist seam of this pattern/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add to pattern' }))
    const piece = onAdd.mock.calls[0][0]
    const xs = piece.points.map((p: { x: number }) => p.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(Math.round(waistSeamMm(pieces)! + 30), 0)
    expect(piece.cutCount).toBe(1)
  })

  it('adds a patch pocket, or hands over to drawing', () => {
    const { onAdd, onDrawOwn } = setup()
    fireEvent.click(screen.getByRole('radio', { name: /Patch pocket/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add to pattern' }))
    expect(onAdd.mock.calls[0][0].name).toBe('Patch pocket')
    fireEvent.click(screen.getByRole('button', { name: /Draw your own/ }))
    expect(onDrawOwn).toHaveBeenCalled()
  })
})
