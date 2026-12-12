import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PromptDialog } from '../PromptDialog'

describe('PromptDialog', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps what was typed when the delayed focus/select runs late', async () => {
    // Hold the dialog's "focus and select on open" frame until the user has started typing,
    // as happens on a slow machine.
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb)
      return frames.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

    const user = userEvent.setup()
    render(<PromptDialog open title="Name" placeholder="Name" onSubmit={() => {}} onCancel={() => {}} />)
    const input = screen.getByPlaceholderText('Name') as HTMLInputElement

    await user.type(input, 'Temp')
    frames.forEach((cb) => cb(0))
    await user.keyboard(' set')

    expect(input.value).toBe('Temp set')
  })

  it('still selects the default value when the user has not started typing', () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb)
      return frames.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

    render(<PromptDialog open title="Name" defaultValue="Old name" onSubmit={() => {}} onCancel={() => {}} />)
    frames.forEach((cb) => cb(0))
    const input = screen.getByDisplayValue('Old name') as HTMLInputElement

    expect(document.activeElement).toBe(input)
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'Old name'.length])
  })
})
