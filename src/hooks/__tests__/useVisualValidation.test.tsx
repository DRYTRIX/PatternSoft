import { useEffect } from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AppLayoutProvider, useAppLayout } from '../../context/AppLayoutContext'
import { VisualActionsProvider, useVisualActions } from '../../context/VisualActionsContext'
import { useVisualValidation } from '../useVisualValidation'
import type { PatternPiece, GradingTable } from '../../types/visual'

const EMPTY_GRADING: GradingTable = { baseSize: 'M', sizes: ['M'], deltas: {}, rules: [] }

function piece(id: string, points: PatternPiece['points']): PatternPiece {
  return { id, name: id, points, closed: true, notches: [] }
}

// Fewer than 3 points on a closed piece is an open-boundary validation error;
// a clean closed square is not — used to tell which data source "won" apart.
const INVALID_PIECE = piece('bad', [{ id: 'a', x: 0, y: 0 }])
const VALID_PIECE = piece('good', [
  { id: 'a', x: 0, y: 0 },
  { id: 'b', x: 100, y: 0 },
  { id: 'c', x: 100, y: 80 },
  { id: 'd', x: 0, y: 80 },
])

function ResultProbe() {
  const result = useVisualValidation()
  if (result === null) return <div>no-result</div>
  return <div>{result.valid ? 'valid' : `invalid:${result.issues.length}`}</div>
}

/** Opens a "saved" document containing the invalid piece, once, on mount. */
function OpenSavedDocument({ children }: { children: React.ReactNode }) {
  const { openDocument } = useAppLayout()
  useEffect(() => {
    openDocument({
      id: 'p1',
      type: 'visual',
      name: 'Test pattern',
      pattern: {
        id: 'p1',
        type: 'visual',
        name: 'Test pattern',
        description: '',
        tags: [],
        sizes: ['M'],
        thumbnailPath: null,
        projectPath: null,
        createdAt: '',
        updatedAt: '',
        visual: { pieces: [INVALID_PIECE], grading: EMPTY_GRADING },
      },
    })
  }, [openDocument])
  return <>{children}</>
}

/** Publishes "live" VisualView state containing only the valid piece, once, on mount. */
function PublishLiveState({ children }: { children: React.ReactNode }) {
  const { setActions } = useVisualActions()
  useEffect(() => {
    setActions({
      setPiece: () => {},
      piece: VALID_PIECE,
      pieces: [VALID_PIECE],
      grading: EMPTY_GRADING,
      moveSelectionBy: () => {},
      rotateSelection: () => {},
      focusPiece: () => {},
      addPiece: () => {},
      duplicatePiece: () => {},
      requestFacing: () => {},
      requestAddPiece: () => {},
      requestOpening: () => {},
      requestRemovePiece: () => {},
      updatePieces: () => {},
      hiddenPieceIds: new Set<string>(),
      togglePieceVisible: () => {},
    })
    return () => setActions(null)
  }, [setActions])
  return <>{children}</>
}

describe('useVisualValidation', () => {
  it('falls back to the saved document when VisualView has not published live state', async () => {
    render(
      <AppLayoutProvider>
        <VisualActionsProvider>
          <OpenSavedDocument>
            <ResultProbe />
          </OpenSavedDocument>
        </VisualActionsProvider>
      </AppLayoutProvider>
    )
    // Saved document has the invalid (open-boundary) piece.
    expect(await screen.findByText(/^invalid:/)).toBeInTheDocument()
  })

  it('prefers live VisualActionsContext state over the saved document', async () => {
    render(
      <AppLayoutProvider>
        <VisualActionsProvider>
          <OpenSavedDocument>
            <PublishLiveState>
              <ResultProbe />
            </PublishLiveState>
          </OpenSavedDocument>
        </VisualActionsProvider>
      </AppLayoutProvider>
    )
    // Live state has only the valid piece — must win over the saved invalid one.
    expect(await screen.findByText('valid')).toBeInTheDocument()
  })
})
