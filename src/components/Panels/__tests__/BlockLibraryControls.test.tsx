import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BlockLibraryControls } from '../BlockLibraryControls'
import type { PatternPiece } from '../../../types/visual'
import type { BlockLibraryRecord } from '../../../services/blockLibraryRepository'

function piece(): PatternPiece {
  return { id: 'p1', name: 'Front', points: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 10, y: 0 }], closed: false, notches: [] }
}

function baseProps() {
  return {
    piece: piece(),
    pieces: [piece()],
    activePieceIndex: 0,
    grading: { baseSize: 'M', sizes: ['M'], deltas: {} },
    blockLibrary: [] as BlockLibraryRecord[],
    setBlockLibrary: vi.fn(),
    pushSnapshot: vi.fn(),
    setPieces: vi.fn(),
    setActivePieceIndex: vi.fn(),
    setMessage: vi.fn(),
    setPromptState: vi.fn(),
  }
}

describe('BlockLibraryControls', () => {
  it('renders the Save as block button and a disabled Insert block select with an empty library', () => {
    render(<BlockLibraryControls {...baseProps()} />)
    expect(screen.getByRole('button', { name: 'Save as block' })).toBeInTheDocument()
    expect(screen.getByLabelText('Insert block from library')).toBeDisabled()
  })

  it('opens the save-as-block prompt with the active piece name pre-filled', async () => {
    const user = userEvent.setup()
    const setPromptState = vi.fn()
    render(<BlockLibraryControls {...baseProps()} setPromptState={setPromptState} />)
    await user.click(screen.getByRole('button', { name: 'Save as block' }))
    expect(setPromptState).toHaveBeenCalledOnce()
    const state = setPromptState.mock.calls[0][0]
    expect(state.title).toBe('Save as block')
    expect(state.defaultValue).toBe('Front')
  })

  it('enables the Insert block select and lists saved blocks', () => {
    const props = baseProps()
    props.blockLibrary = [
      { id: 'b1', name: 'Sleeve block', createdAt: '', updatedAt: '', piece: piece() },
    ]
    render(<BlockLibraryControls {...props} />)
    const select = screen.getByLabelText('Insert block from library')
    expect(select).not.toBeDisabled()
    expect(screen.getByRole('option', { name: 'Sleeve block' })).toBeInTheDocument()
  })

  it('inserts the selected block after the active piece', async () => {
    const user = userEvent.setup()
    const setPieces = vi.fn()
    const setActivePieceIndex = vi.fn()
    const pushSnapshot = vi.fn()
    const props = baseProps()
    props.blockLibrary = [{ id: 'b1', name: 'Sleeve block', createdAt: '', updatedAt: '', piece: piece() }]
    render(<BlockLibraryControls {...props} setPieces={setPieces} setActivePieceIndex={setActivePieceIndex} pushSnapshot={pushSnapshot} />)
    await user.selectOptions(screen.getByLabelText('Insert block from library'), 'b1')
    expect(pushSnapshot).toHaveBeenCalledOnce()
    expect(setPieces).toHaveBeenCalledOnce()
    expect(setActivePieceIndex).toHaveBeenCalledOnce()
  })
})
