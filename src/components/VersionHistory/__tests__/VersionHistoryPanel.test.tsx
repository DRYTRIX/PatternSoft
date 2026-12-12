import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { VisualProject } from '../../../types/visual'
import { createSnapshot } from '../../../services/snapshotHistory'
import { VersionHistoryPanel } from '../VersionHistoryPanel'

function project(overrides: Partial<VisualProject> = {}): VisualProject {
  return {
    version: 1,
    pieces: [{ id: 'p1', name: 'Front', points: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 100, y: 0 }], closed: false, notches: [] }],
    grading: { baseSize: 'M', sizes: ['M'], deltas: {}, rules: [] },
    metadata: { name: 'Test', description: '' },
    ...overrides,
  }
}

describe('VersionHistoryPanel', () => {
  it('shows an empty state and calls onCreate when "Keep a copy now" is clicked', async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn()
    render(
      <VersionHistoryPanel snapshots={[]} loading={false} currentProject={project()} onCreate={onCreate} onRestore={vi.fn()} onDelete={vi.fn()} />
    )
    expect(screen.getByText(/No saved versions yet/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep a copy now' }))
    expect(onCreate).toHaveBeenCalledOnce()
  })

  it('reports "No changes" when the snapshot matches the current project', () => {
    const snap = createSnapshot('pattern-1', project(), 'Base')
    render(
      <VersionHistoryPanel snapshots={[snap]} loading={false} currentProject={project()} onCreate={vi.fn()} onRestore={vi.fn()} onDelete={vi.fn()} />
    )
    expect(screen.getByText(/pieces same as now/)).toBeInTheDocument()
  })

  it('reports the number of changed pieces when the current project has diverged', () => {
    const snap = createSnapshot('pattern-1', project(), 'Base')
    const changedProject = project()
    changedProject.pieces[0].points[1].x = 150
    render(
      <VersionHistoryPanel snapshots={[snap]} loading={false} currentProject={changedProject} onCreate={vi.fn()} onRestore={vi.fn()} onDelete={vi.fn()} />
    )
    expect(screen.getByText(/1 piece different from now/)).toBeInTheDocument()
  })

  it('calls onRestore and onDelete with the clicked snapshot', async () => {
    const user = userEvent.setup()
    const onRestore = vi.fn()
    const onDelete = vi.fn()
    const snap = createSnapshot('pattern-1', project(), 'Base')
    render(
      <VersionHistoryPanel snapshots={[snap]} loading={false} currentProject={project()} onCreate={vi.fn()} onRestore={onRestore} onDelete={onDelete} />
    )
    await user.click(screen.getByRole('button', { name: 'Restore' }))
    expect(onRestore).toHaveBeenCalledWith(snap)
    // Delete asks first; "Keep" backs out without deleting.
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledWith(snap)
  })

  it('shows a loading state instead of the snapshot list', () => {
    render(
      <VersionHistoryPanel snapshots={[]} loading={true} currentProject={project()} onCreate={vi.fn()} onRestore={vi.fn()} onDelete={vi.fn()} />
    )
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(screen.queryByText(/No saved versions yet/)).not.toBeInTheDocument()
  })
})
