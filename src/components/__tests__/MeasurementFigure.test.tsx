// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MeasurementFigure } from '../MeasurementFigure'
import { BODY_MEASUREMENTS } from '../../services/blocks/bodyMeasurements'

afterEach(cleanup)

describe('MeasurementFigure', () => {
  it.each(BODY_MEASUREMENTS.map((m) => m.key))('marks where %s is taken', (key) => {
    const { container } = render(<MeasurementFigure active={key} />)
    expect(container.querySelector(`[data-mark="${key}"]`)).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain(BODY_MEASUREMENTS.find((m) => m.key === key)!.label)
  })

  it('draws only the body when nothing is chosen', () => {
    const { container } = render(<MeasurementFigure active={null} />)
    expect(container.querySelector('[data-mark]')).toBeNull()
    expect(screen.getByRole('img', { name: 'Where to measure' })).toBeTruthy()
  })
})
