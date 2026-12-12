import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LengthInput } from '../LengthInput'

describe('LengthInput', () => {
  it('shows the value in the display unit and commits mm on Enter', () => {
    const onCommit = vi.fn()
    render(<LengthInput valueMm={15} units="cm" ariaLabel="Seam allowance" onCommit={onCommit} />)
    const input = screen.getByLabelText('Seam allowance (cm)') as HTMLInputElement
    expect(input.value).toBe('1.5')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '2' } })
    input.focus()
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(20)
  })

  it('accepts inch fractions', () => {
    const onCommit = vi.fn()
    render(<LengthInput valueMm={10} units="in" ariaLabel="SA" onCommit={onCommit} />)
    const input = screen.getByLabelText('SA (in)')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '5/8' } })
    fireEvent.blur(input)
    expect(onCommit.mock.calls[0][0]).toBeCloseTo(15.875)
  })

  it('Escape reverts without committing', () => {
    const onCommit = vi.fn()
    render(<LengthInput valueMm={15} units="mm" ariaLabel="SA" onCommit={onCommit} />)
    const input = screen.getByLabelText('SA (mm)') as HTMLInputElement
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '99' } })
    input.focus()
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.value).toBe('15')
  })
})
