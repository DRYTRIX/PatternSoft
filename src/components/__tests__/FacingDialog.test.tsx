import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FacingDialog } from '../FacingDialog'
import { SettingsProvider } from '../../context/SettingsContext'
import { STANDARD_SIZES, draftBodice } from '../../services/blocks'

const { front } = draftBodice(STANDARD_SIZES.find((s) => s.id === '40')!.m, { seamMm: 15 })

beforeEach(() => localStorage.clear())

function setup(initialSegments: number[] = []) {
  const onCreate = vi.fn()
  render(
    <SettingsProvider>
      <FacingDialog open piece={front} initialSegments={initialSegments} onClose={() => {}} onCreate={onCreate} />
    </SettingsProvider>,
  )
  return onCreate
}

describe('FacingDialog', () => {
  it('names the edges and needs one picked', () => {
    setup()
    expect(screen.getByRole('checkbox', { name: /^Neckline/ })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /^Armhole/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add facing' })).toBeDisabled()
  })

  it('makes a neck facing from the clicked neckline', () => {
    const onCreate = setup()
    fireEvent.click(screen.getByRole('checkbox', { name: /^Neckline/ }))
    expect(screen.getByDisplayValue('Bodice front neck facing')).toBeInTheDocument()
    expect(screen.getByText(/on the fold/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add facing' }))
    const [result, edge, width] = onCreate.mock.calls[0]
    expect(result.piece.name).toBe('Bodice front neck facing')
    expect(edge).toEqual({ start: 0, count: 1 })
    expect(width).toBe(50)
  })

  it('explains edges that do not join up', () => {
    setup([0, 2])
    expect(screen.getByText(/have to join up/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add facing' })).toBeDisabled()
  })
})
