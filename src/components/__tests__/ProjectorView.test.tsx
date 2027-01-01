// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ProjectorView } from '../ProjectorView'
import { DEFAULT_BODY_MEASUREMENTS, getBlock } from '../../services/blocks'
import { loadProjectorSettings, saveProjectorSettings } from '../../services/projector'

const pieces = getBlock('skirt-aline').draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 30 })

afterEach(cleanup)
beforeEach(() => localStorage.clear())

describe('ProjectorView', () => {
  it('asks for calibration the first time, and corrects the scale from the measurement', () => {
    render(<ProjectorView pieces={pieces} units="cm" onClose={() => {}} />)
    expect(screen.getByText('Calibrate the projector')).toBeTruthy()
    const square = screen.getByLabelText('Calibration square') as HTMLElement
    const before = parseFloat(square.style.width)
    const input = screen.getByLabelText('What the square measures')
    fireEvent.change(input, { target: { value: '12,5' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(parseFloat((screen.getByLabelText('Calibration square') as HTMLElement).style.width)).toBeCloseTo(before * 0.8, 1)
    fireEvent.click(screen.getByRole('button', { name: 'The square is right' }))
    expect(loadProjectorSettings().calibrated).toBe(true)
    expect(screen.getByRole('img', { name: 'Pattern at true size' })).toBeTruthy()
  })

  it('draws the pattern at the calibrated scale and closes with Escape', () => {
    saveProjectorSettings({ ...loadProjectorSettings(), calibrated: true, pxPerMm: 2 })
    const onClose = vi.fn()
    render(<ProjectorView pieces={pieces} units="cm" onClose={onClose} />)
    const svg = screen.getByRole('img', { name: 'Pattern at true size' })
    const [, , w] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    expect(Number(svg.getAttribute('width'))).toBeCloseTo(w * 2)
    const editorKeys = vi.fn()
    window.addEventListener('keydown', editorKeys)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(editorKeys).not.toHaveBeenCalled()
    window.removeEventListener('keydown', editorKeys)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})
