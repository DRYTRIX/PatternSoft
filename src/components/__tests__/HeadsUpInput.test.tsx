import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HeadsUpInput, parseLengthAngle } from '../HeadsUpInput'

describe('parseLengthAngle', () => {
  it('parses a bare length', () => {
    expect(parseLengthAngle('50')).toEqual({ length: 50 })
  })

  it('parses length and angle separated by whitespace or a comma', () => {
    expect(parseLengthAngle('50 90')).toEqual({ length: 50, angle: 90 })
    expect(parseLengthAngle('50, 90')).toEqual({ length: 50, angle: 90 })
    expect(parseLengthAngle('50 90°')).toEqual({ length: 50, angle: 90 })
  })

  it('returns an empty object for blank input', () => {
    expect(parseLengthAngle('   ')).toEqual({})
  })
})

describe('HeadsUpInput unit awareness', () => {
  it('defaults to mm in the placeholder/aria-label when no units prop is given', () => {
    render(<HeadsUpInput x={0} y={0} visible onSubmit={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByLabelText(/Enter length \(mm\)/)).toBeInTheDocument()
  })

  it('reflects the given display unit in the aria-label', () => {
    render(<HeadsUpInput x={0} y={0} visible units="in" onSubmit={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByLabelText(/Enter length \(in\)/)).toBeInTheDocument()
  })

  it('an explicit placeholder overrides the unit-derived default', () => {
    render(<HeadsUpInput x={0} y={0} visible units="in" placeholder="custom" onSubmit={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByPlaceholderText('custom')).toBeInTheDocument()
  })
})
