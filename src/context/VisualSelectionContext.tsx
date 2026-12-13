import { createContext, useContext, useState, type ReactNode } from 'react'
import type { PatternPiece } from '../types/visual'

export interface VisualSelectionState {
  piece: PatternPiece | null
  selectedPointIds: string[]
  selectedSegmentIndex: number | null
  /** Notch IDs currently selected (multi-select). */
  selectedNotchIds: string[]
  /** Dart IDs currently selected. */
  selectedDartIds?: string[]
  /** Piece ID when grainline is selected. */
  selectedGrainlinePieceId: string | null
  /** Internal path key (e.g. pieceId-pathIndex) when an internal path is selected. */
  selectedInternalPathId: string | null
}

const defaultState: VisualSelectionState = {
  piece: null,
  selectedPointIds: [],
  selectedSegmentIndex: null,
  selectedNotchIds: [],
  selectedGrainlinePieceId: null,
  selectedInternalPathId: null,
}

interface VisualSelectionContextValue {
  selection: VisualSelectionState
  setSelection: (s: VisualSelectionState) => void
}

const VisualSelectionContext = createContext<VisualSelectionContextValue | null>(null)

export function VisualSelectionProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<VisualSelectionState>(defaultState)
  return (
    <VisualSelectionContext.Provider value={{ selection, setSelection }}>
      {children}
    </VisualSelectionContext.Provider>
  )
}

export function useVisualSelection() {
  const ctx = useContext(VisualSelectionContext)
  return ctx ?? { selection: defaultState, setSelection: () => {} }
}
