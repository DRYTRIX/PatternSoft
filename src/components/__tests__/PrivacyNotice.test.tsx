import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PrivacyNotice } from '../PrivacyNotice'
import { SettingsProvider, useSettings } from '../../context/SettingsContext'

type TauriWindow = Window & { __TAURI_INTERNALS__?: unknown }

function Probe() {
  const { settings } = useSettings()
  return <output data-testid="s">{JSON.stringify([settings.privacyNoticeSeen, settings.shareUsageStats, settings.checkForUpdates])}</output>
}

function renderNotice() {
  return render(
    <SettingsProvider>
      <PrivacyNotice />
      <Probe />
    </SettingsProvider>,
  )
}

const state = () => JSON.parse(screen.getByTestId('s').textContent ?? '[]')

describe('PrivacyNotice', () => {
  beforeEach(() => {
    localStorage.clear()
    ;(window as TauriWindow).__TAURI_INTERNALS__ = {}
  })
  afterEach(() => {
    delete (window as TauriWindow).__TAURI_INTERNALS__
  })

  it('shows on the first start of the desktop app and keeps sharing on with OK', () => {
    renderNotice()
    expect(screen.getByRole('dialog', { name: 'Your patterns stay on this computer' })).toBeTruthy()
    expect(state()).toEqual([false, true, true])
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(state()).toEqual([true, true, true])
  })

  it('can turn off the statistics, or the statistics and the update check', () => {
    const { unmount } = renderNotice()
    fireEvent.click(screen.getByRole('button', { name: "Don't share statistics" }))
    expect(state()).toEqual([true, false, true])
    unmount()
    localStorage.clear()
    renderNotice()
    fireEvent.click(screen.getByRole('button', { name: 'Turn both off' }))
    expect(state()).toEqual([true, false, false])
  })

  it('does not come back once closed', () => {
    const { unmount } = renderNotice()
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    unmount()
    renderNotice()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('never shows in the web build, which sends nothing', () => {
    delete (window as TauriWindow).__TAURI_INTERNALS__
    renderNotice()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
