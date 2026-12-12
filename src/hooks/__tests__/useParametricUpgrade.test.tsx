import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { VisualProject } from '../../types/visual'
import { listSnapshotsForPattern } from '../../services/snapshotHistory'
import { hasBeenAskedToUpgrade } from '../../services/parametricUpgrade'
import { useParametricUpgrade, UPGRADE_BACKUP_LABEL } from '../useParametricUpgrade'

// 'p1' is a saved pattern; anything else was never saved.
vi.mock('../../services/repository', () => ({
  getPattern: async (id: string) => (id === 'p1' ? { id } : null),
}))

beforeEach(() => {
  localStorage.clear()
})

const BACKUP_PROJECT: VisualProject = {
  version: 1,
  pieces: [],
  grading: { baseSize: 'M', sizes: ['M'], deltas: {}, rules: [] },
  metadata: { name: 'Test pattern', description: '' },
}

describe('useParametricUpgrade', () => {
  it('offers the dialog for a not-yet-upgraded, not-yet-asked pattern', () => {
    const { result } = renderHook(() => useParametricUpgrade('p1', undefined))
    expect(result.current.upgraded).toBe(false)
    expect(result.current.dialogOpen).toBe(true)
  })

  it('does not offer the dialog once visual.version is already 2', () => {
    const { result } = renderHook(() =>
      useParametricUpgrade('p1', { version: 2, parametric: [] })
    )
    expect(result.current.upgraded).toBe(true)
    expect(result.current.dialogOpen).toBe(false)
  })

  it('is parametric-tracked immediately for a brand-new, never-saved document (no pattern id yet), no dialog', () => {
    const { result } = renderHook(() =>
      useParametricUpgrade(undefined, undefined)
    )
    expect(result.current.upgraded).toBe(true)
    expect(result.current.dialogOpen).toBe(false)
  })

  it('declining closes the dialog and marks the pattern asked, so a later mount does not ask again', () => {
    const { result, unmount } = renderHook(() =>
      useParametricUpgrade('p1', undefined)
    )
    expect(result.current.dialogOpen).toBe(true)

    act(() => {
      result.current.declineUpgrade()
    })
    expect(result.current.dialogOpen).toBe(false)
    expect(result.current.upgraded).toBe(false)
    expect(hasBeenAskedToUpgrade('p1')).toBe(true)
    unmount()

    const { result: second } = renderHook(() =>
      useParametricUpgrade('p1', undefined)
    )
    expect(second.current.dialogOpen).toBe(false)
  })

  it('confirming backs up the given project to Version History, marks asked, and flips upgraded', async () => {
    const { result } = renderHook(() => useParametricUpgrade('p1', undefined))

    await act(async () => {
      await result.current.confirmUpgrade(BACKUP_PROJECT)
    })

    expect(result.current.upgraded).toBe(true)
    expect(result.current.dialogOpen).toBe(false)
    expect(hasBeenAskedToUpgrade('p1')).toBe(true)

    await waitFor(async () => {
      const snapshots = await listSnapshotsForPattern('p1')
      expect(snapshots).toHaveLength(1)
      expect(snapshots[0].label).toBe(UPGRADE_BACKUP_LABEL)
      expect(snapshots[0].project.metadata.name).toBe('Test pattern')
    })
  })

  it('keeps no backup for a pattern that was never saved', async () => {
    const { result } = renderHook(() => useParametricUpgrade('fresh', undefined))
    await act(async () => {
      await result.current.confirmUpgrade(BACKUP_PROJECT)
    })
    expect(result.current.upgraded).toBe(true)
    expect(await listSnapshotsForPattern('fresh')).toHaveLength(0)
  })

  it('still flips upgraded even if the backup write fails', async () => {
    const originalSetItem = localStorage.setItem.bind(localStorage)
    localStorage.setItem = () => {
      throw new Error('storage quota exceeded')
    }
    try {
      const { result } = renderHook(() => useParametricUpgrade('p1', undefined))
      await act(async () => {
        await result.current.confirmUpgrade(BACKUP_PROJECT)
      })
      expect(result.current.upgraded).toBe(true)
      expect(result.current.dialogOpen).toBe(false)
    } finally {
      localStorage.setItem = originalSetItem
    }
  })

  it('re-derives `upgraded` when the visual prop itself changes (e.g. after a reload)', () => {
    const { result, rerender } = renderHook(
      ({ visual }: { visual: unknown }) => useParametricUpgrade('p1', visual),
      {
        initialProps: { visual: undefined as unknown },
      }
    )
    expect(result.current.upgraded).toBe(false)
    rerender({ visual: { version: 2, parametric: [] } })
    expect(result.current.upgraded).toBe(true)
  })
})
