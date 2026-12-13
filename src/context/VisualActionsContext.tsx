import { createContext, useContext, useState, type ReactNode } from 'react'
import type { GradingTable, PatternPiece } from '../types/visual'

export interface FocusPieceOptions {
  segmentIndex?: number
  pointId?: string
}

export interface VisualActions {
  setPiece: (updater: PatternPiece | ((prev: PatternPiece) => PatternPiece)) => void
  piece: PatternPiece
  pieces: PatternPiece[]
  /** Live grading table for the pattern currently open in VisualView — not the last-saved snapshot. */
  grading: GradingTable
  /** Move selected points by (dx, dy) in mm; pushes undo snapshot. */
  moveSelectionBy: (dx: number, dy: number) => void
  /** Rotate selected points (2+) by angle in degrees about their centroid; pushes undo snapshot. */
  rotateSelection: (angleDeg: number) => void
  /** Focus a piece by id (e.g. jump to validation issue); optionally select segment or point. */
  focusPiece: (pieceId: string, options?: FocusPieceOptions) => void
  /** Piece-level operations (all undoable). */
  addPiece: () => void
  /** Opens "Add a piece": a waistband, binding, pocket… or draw your own. */
  requestAddPiece: () => void
  duplicatePiece: (pieceId: string, opts?: { mirror?: boolean }) => void
  /** Opens "Make a facing" for the piece. */
  requestFacing: (pieceId: string) => void
  /** "Move dart": the next click on the outline moves the dart there (closed and reopened). */
  startDartMove?: (dartId: string) => void
  /** Opens "Make an opening" (buttons / zip) for a piece cut on the fold. */
  requestOpening: (pieceId: string) => void
  /** Asks for confirmation, then removes the piece. */
  requestRemovePiece: (pieceId: string) => void
  /** Replace several pieces at once (one undo step). */
  updatePieces: (updater: (pieces: PatternPiece[]) => PatternPiece[]) => void
  hiddenPieceIds: ReadonlySet<string>
  togglePieceVisible: (pieceId: string) => void
}

const VisualActionsContext = createContext<{
  actions: VisualActions | null
  setActions: (a: VisualActions | null) => void
}>({ actions: null, setActions: () => {} })

export function VisualActionsProvider({ children }: { children: ReactNode }) {
  const [actions, setActions] = useState<VisualActions | null>(null)
  return (
    <VisualActionsContext.Provider value={{ actions, setActions }}>
      {children}
    </VisualActionsContext.Provider>
  )
}

export function useVisualActions() {
  return useContext(VisualActionsContext)
}
