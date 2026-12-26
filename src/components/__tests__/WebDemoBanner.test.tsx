import { afterEach, describe, it, expect, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WebDemoBanner } from '../WebDemoBanner'

afterEach(() => {
  vi.unstubAllEnvs()
  sessionStorage.clear()
  delete (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
})

describe('WebDemoBanner', () => {
  it('shows nothing in a normal build', () => {
    vi.stubEnv('VITE_WEB_DEMO', '')
    const { container } = render(<WebDemoBanner />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows nothing in the desktop app, even in a demo build', () => {
    vi.stubEnv('VITE_WEB_DEMO', '1')
    ;(window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {}
    const { container } = render(<WebDemoBanner />)
    expect(container).toBeEmptyDOMElement()
  })

  it('links to the download in the web demo and stays closed for the visit', async () => {
    vi.stubEnv('VITE_WEB_DEMO', '1')
    const { unmount } = render(<WebDemoBanner />)
    expect(screen.getByText('You are trying PatternSoft in your browser.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download the app' })).toHaveAttribute(
      'href',
      'https://github.com/DRYTRIX/PatternSoft/releases/latest',
    )

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText('You are trying PatternSoft in your browser.')).not.toBeInTheDocument()

    unmount()
    const { container } = render(<WebDemoBanner />)
    expect(container).toBeEmptyDOMElement()
  })

  it('offers the browser install prompt when there is one', async () => {
    vi.stubEnv('VITE_WEB_DEMO', '1')
    render(<WebDemoBanner />)
    expect(screen.queryByRole('button', { name: 'Install in browser' })).not.toBeInTheDocument()
    const prompt = vi.fn(async () => {})
    const event = Object.assign(new Event('beforeinstallprompt'), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) })
    await act(async () => {
      window.dispatchEvent(event)
    })
    await userEvent.click(screen.getByRole('button', { name: 'Install in browser' }))
    expect(prompt).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Install in browser' })).not.toBeInTheDocument()
  })
})
