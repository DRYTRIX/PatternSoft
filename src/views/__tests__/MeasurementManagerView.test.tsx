import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MeasurementManagerView } from '../MeasurementManagerView'

const LS_KEY = 'patternsoft-measurement-sets:v1'

describe('MeasurementManagerView', () => {
  beforeEach(() => {
    localStorage.removeItem(LS_KEY)
  })

  it('creates a set, adds a named measurement, and saves it (round-trips through the real store)', async () => {
    const user = userEvent.setup()
    render(<MeasurementManagerView />)

    expect(await screen.findByText('No measurement sets yet')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'New' }))
    const nameInput = await screen.findByPlaceholderText('e.g. Studio standard sizes')
    await user.type(nameInput, 'Studio sizes')
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(await screen.findByRole('heading', { name: 'Studio sizes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Studio sizes' })).toBeInTheDocument()

    // "Add" appears once for named measurements and once for derived measurements;
    // named measurements' section renders first.
    await user.click(screen.getAllByRole('button', { name: 'Add' })[0])
    const keyInput = screen.getByLabelText('Measurement key')
    const valueInput = screen.getByLabelText('Measurement value (mm)')
    await user.type(keyInput, 'bust')
    await user.clear(valueInput)
    await user.type(valueInput, '920')

    const saveButton = screen.getByRole('button', { name: 'Save' })
    expect(saveButton).toBeEnabled()
    await user.click(saveButton)

    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument()

    const raw = localStorage.getItem(LS_KEY)
    expect(raw).toBeTruthy()
    const stored = JSON.parse(raw!)
    expect(stored).toHaveLength(1)
    expect(stored[0].table.named.bust).toBe(920)
  })

  it('deletes a set after confirmation', async () => {
    const user = userEvent.setup()
    render(<MeasurementManagerView />)

    await user.click(await screen.findByRole('button', { name: 'New' }))
    await user.type(await screen.findByPlaceholderText('e.g. Studio standard sizes'), 'Temp set')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('heading', { name: 'Temp set' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('No measurement sets yet')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(LS_KEY) ?? '[]')).toHaveLength(0)
  })
})
