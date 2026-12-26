import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UpdateBadge, UpdateDialog, UpdateNotice, ReleaseNotes } from '../UpdateNotice'
import { checkForUpdates, getUpdateState, resetUpdateStore, type UpdateTransport } from '../../services/updates'
import { getSelfUpdateState, resetSelfUpdateStore, type SelfUpdateTransport } from '../../services/selfUpdate'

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
  resetSelfUpdateStore()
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

describe('installing from inside the app', () => {
  function selfUpdate(over: Partial<SelfUpdateTransport> = {}): SelfUpdateTransport {
    return {
      supported: async () => true,
      install: async (_v, onProgress) => {
        onProgress(5, 10)
        onProgress(10, 10)
      },
      restart: vi.fn(async () => {}),
      ...over,
    }
  }

  async function openDialog(props: Parameters<typeof UpdateDialog>[0]) {
    render(<UpdateDialog {...props} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'What\'s new' }))
    })
  }

  it('installs the shown version and restarts', async () => {
    const su = selfUpdate()
    const install = vi.spyOn(su, 'install')
    render(<UpdateNotice />)
    await openDialog({ selfUpdate: su })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Install and restart' }))
    })
    expect(install).toHaveBeenCalledWith('0.5.0', expect.any(Function))
    expect(su.restart).toHaveBeenCalled()
    expect(getSelfUpdateState().phase).toBe('restarting')
  })

  it('waits for unsaved work to be saved', async () => {
    render(<UpdateNotice />)
    await openDialog({ selfUpdate: selfUpdate(), hasUnsaved: true })
    expect(screen.getByRole('button', { name: 'Install and restart' })).toBeDisabled()
    expect(screen.getByText(/Save your open patterns first/)).toBeInTheDocument()
  })

  it('falls back to the download when installing fails', async () => {
    render(<UpdateNotice />)
    await openDialog({ selfUpdate: selfUpdate({ install: async () => Promise.reject(new Error('signature mismatch')) }) })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Install and restart' }))
    })
    expect(screen.getByRole('alert')).toHaveTextContent('signature mismatch')
    expect(screen.getByRole('button', { name: /Download for Windows/ })).toBeInTheDocument()
  })

  it('keeps the download button when this copy cannot update itself', async () => {
    render(<UpdateNotice />)
    await openDialog({ selfUpdate: selfUpdate({ supported: async () => false }) })
    expect(screen.queryByRole('button', { name: 'Install and restart' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Download for Windows/ })).toBeInTheDocument()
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
