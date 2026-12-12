import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useUndoRedo } from '../useUndoRedo'

describe('useUndoRedo reset', () => {
  it('keeps edits and history when the same document comes back with fresh data (after Save)', () => {
    const onRegister = vi.fn()
    const { result, rerender } = renderHook(({ p, k }) => useUndoRedo(p, 'g', onRegister, k), {
      initialProps: { p: ['a'], k: 'doc1' },
    })
    act(() => {
      result.current.pushSnapshot(result.current.piece, 'g')
      result.current.setPiece(['a', 'b'])
    })
    // Saved record handed back: same document id, new (equal) data object.
    rerender({ p: ['a', 'b'], k: 'doc1' })
    expect(result.current.piece).toEqual(['a', 'b'])
    expect(onRegister.mock.calls.at(-1)?.[0]?.canUndo).toBe(true)
  })

  it('resets when a different document is opened', () => {
    const { result, rerender } = renderHook(({ p, k }) => useUndoRedo(p, 'g', () => {}, k), {
      initialProps: { p: ['a'], k: 'doc1' },
    })
    act(() => result.current.setPiece(['changed']))
    rerender({ p: ['other'], k: 'doc2' })
    expect(result.current.piece).toEqual(['other'])
  })
})
