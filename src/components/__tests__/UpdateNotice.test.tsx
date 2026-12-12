import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UpdateBadge, UpdateDialog, UpdateNotice, ReleaseNotes } from '../UpdateNotice'
import { checkForUpdates, getUpdateState, resetUpdateStore, type UpdateTransport } from '../../services/updates'

const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

function release(v: string) {
  const name = `PatternSoft_${v}_x64-setup.exe`
  return {
    tag_name: `v${v}`,
    html_url: `https://github.com/DRYTRIX/PatternSoft/releases/tag/v${v}`,
    published_at: '2026-12-20T10:00:00Z',
    body: `## [${v}] – 2026-12-20\n\n### Added\n\n- **Pleats** for skirts\n\n### Fixed\n\n- Export names`,
    assets: [{ name, size: 5 * 1024 * 1024, browser_download_url: `https://github.com/DRYTRIX/PatternSoft/releases/download/v${v}/${name}` }],
  }
}

const transport: UpdateTransport = {
  env: async () => ({ platform: 'windows', architecture: 'x86_64', installMethod: 'native', appVersion: '0.4.1', debugBuild: false, desktop: true }),
  fetchReleases: async () => JSON.stringify([release('0.5.0'), release('0.4.2')]),
}

function App() {
  return (
    <>
      <UpdateBadge />
      <UpdateNotice />
      <UpdateDialog />
    </>
  )
}

beforeEach(async () => {
  localStorage.clear()
  resetUpdateStore()
  openSpy.mockClear()
  await act(async () => {
    await checkForUpdates({ manual: true }, transport)
  })
})

describe('update notice', () => {
  it('announces the new version, and "Later" leaves only the top-bar badge', () => {
    render(<App />)
    expect(screen.getByText('PatternSoft 0.5.0 is available')).toBeInTheDocument()
    expect(screen.getByText(/2 updates with new features/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Later' }))
    expect(screen.queryByRole('status', { name: 'Update available' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Update/ })).toBeInTheDocument()
  })

  it("shows every missed release's notes and downloads the right installer", () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: "What's new" }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Version 0.5.0')
    expect(dialog).toHaveTextContent('Version 0.4.2')
    expect(screen.getAllByText('Pleats')[0].tagName).toBe('STRONG')
    fireEvent.click(screen.getByRole('button', { name: /Download for Windows · 5 MB/ }))
    expect(openSpy).toHaveBeenCalledWith(
      'https://github.com/DRYTRIX/PatternSoft/releases/download/v0.5.0/PatternSoft_0.5.0_x64-setup.exe',
      '_blank',
      'noopener,noreferrer',
    )
    expect(getUpdateState().dialogOpen).toBe(false)
  })

  it('"Skip this version" hides the notice and the badge', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Update/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip this version' }))
    expect(screen.queryByText('PatternSoft 0.5.0 is available')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Update/ })).not.toBeInTheDocument()
  })
})

describe('ReleaseNotes', () => {
  it('renders headings, wrapped bullets and only PatternSoft links', () => {
    const { container } = render(
      <ReleaseNotes
        markdown={'### Fixed\n\n- One `code` and [doc](https://github.com/DRYTRIX/PatternSoft/blob/v1/x.md)\n  continues here\n- [bad](https://evil.example)\n\nA <b>paragraph</b>.'}
      />,
    )
    expect(container.querySelector('h4')).toHaveTextContent('Fixed')
    const items = container.querySelectorAll('li')
    expect(items[0]).toHaveTextContent('One code and doc continues here')
    expect(container.querySelectorAll('a')).toHaveLength(1)
    expect(items[1].querySelector('a')).toBeNull()
    expect(container.querySelector('b')).toBeNull() // raw HTML is shown as text, never rendered
  })
})
