import { describe, it, expect } from 'vitest'
import { useEffect } from 'react'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppLayoutProvider, useAppLayout } from '../../../context/AppLayoutContext'
import { SaveProvider, useSave } from '../../../context/SaveContext'
import { SettingsProvider } from '../../../context/SettingsContext'
import { StatusBarProvider } from '../../../context/StatusBarContext'
import { DocumentTabs } from '../DocumentTabs'

let api: ReturnType<typeof useAppLayout> | null = null
let save: ReturnType<typeof useSave> | null = null
function Probe() {
  const layout = useAppLayout()
  const s = useSave()
  useEffect(() => {
    api = layout
    save = s
  })
  return null
}

function setup() {
  render(
    <SettingsProvider>
      <StatusBarProvider>
        <AppLayoutProvider>
          <SaveProvider>
            <Probe />
            <DocumentTabs />
          </SaveProvider>
        </AppLayoutProvider>
      </StatusBarProvider>
    </SettingsProvider>
  )
}

describe('DocumentTabs with unsaved background tabs', () => {
  it('marks a tab left with unsaved changes and asks before closing it', async () => {
    const user = userEvent.setup()
    setup()
    act(() => api!.openDocument({ id: 'p1', type: 'visual', name: 'Skirt', pattern: null }))
    act(() => api!.updateDocument('p1', { dirty: true }))
    act(() => api!.setActiveDocument('repository'))
    expect(screen.getByLabelText('not saved yet')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close Skirt' }))
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    // The tab is brought forward so "Save and close" saves the right pattern…
    expect(api!.activeId).toBe('p1')
    // …and it is still unsaved there.
    expect(save!.dirty).toBe(true)
  })

  it('closes a clean background tab straight away', async () => {
    const user = userEvent.setup()
    setup()
    act(() => api!.openDocument({ id: 'p2', type: 'visual', name: 'Bodice', pattern: null }))
    act(() => api!.setActiveDocument('repository'))
    await user.click(screen.getByRole('button', { name: 'Close Bodice' }))
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument()
    expect(api!.documents.some((d) => d.id === 'p2')).toBe(false)
  })
})
