import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CommandPalette } from '../CommandPalette'
import type { CommandItem } from '../../../context/CommandPaletteContext'

// jsdom doesn't implement scrollIntoView; CommandPalette calls it to keep the
// keyboard-selected row visible, which isn't relevant to these tests.
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn()
})

function commands(): CommandItem[] {
  return [
    { id: 'a', label: 'Alpha command', run: vi.fn() },
    { id: 'b', label: 'Beta command', run: vi.fn() },
  ]
}

describe('CommandPalette', () => {
  it('renders as a dialog with aria-modal', () => {
    render(<CommandPalette open onClose={vi.fn()} commands={commands()} />)
    const dialog = screen.getByRole('dialog', { name: 'Command palette' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
  })

  it('calls onClose on Escape', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<CommandPalette open onClose={onClose} commands={commands()} />)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('wraps focus with Tab instead of leaving the palette', () => {
    render(<CommandPalette open onClose={vi.fn()} commands={commands()} />)
    const search = screen.getByLabelText('Search commands')
    const options = screen.getAllByRole('option')
    const last = options[options.length - 1]

    last.focus()
    expect(document.activeElement).toBe(last)
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(document.activeElement).toBe(search)

    fireEvent.keyDown(search, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })
})
