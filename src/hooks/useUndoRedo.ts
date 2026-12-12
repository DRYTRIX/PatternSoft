import { useState, useCallback, useRef, useEffect } from 'react'

const MAX_HISTORY = 50

interface Snapshot {
  piece: unknown
  grading: unknown
}

export function useUndoRedo<TPiece, TGrading>(
  initialPiece: TPiece,
  initialGrading: TGrading,
  onRegister: (state: {
    canUndo: boolean
    canRedo: boolean
    onUndo: () => void
    onRedo: () => void
  } | null) => void,
  resetKey?: string
) {
  const [piece, setPieceState] = useState<TPiece>(initialPiece)
  const [grading, setGradingState] = useState<TGrading>(initialGrading)
  const undoStack = useRef<Snapshot[]>([])
  const redoStack = useRef<Snapshot[]>([])

  // Reset only when a different document is opened. The same document handed back with fresh
  // data (e.g. the saved record after Save) must not wipe the undo history or the edits.
  const lastResetKey = useRef(resetKey)
  useEffect(() => {
    if (resetKey === undefined || resetKey === lastResetKey.current) return
    lastResetKey.current = resetKey
    setPieceState(initialPiece)
    setGradingState(initialGrading)
    undoStack.current = []
    redoStack.current = []
  }, [resetKey, initialPiece, initialGrading])

  const pushSnapshot = useCallback((p: TPiece, g: TGrading) => {
    undoStack.current.push({
      piece: JSON.parse(JSON.stringify(p)),
      grading: JSON.parse(JSON.stringify(g)),
    })
    if (undoStack.current.length > MAX_HISTORY) undoStack.current.shift()
    redoStack.current = []
  }, [])

  const undo = useCallback(() => {
    const snap = undoStack.current.pop()
    if (!snap) return
    redoStack.current.push({
      piece: JSON.parse(JSON.stringify(piece)),
      grading: JSON.parse(JSON.stringify(grading)),
    })
    setPieceState(snap.piece as TPiece)
    setGradingState(snap.grading as TGrading)
  }, [piece, grading])

  const redo = useCallback(() => {
    const snap = redoStack.current.pop()
    if (!snap) return
    undoStack.current.push({
      piece: JSON.parse(JSON.stringify(piece)),
      grading: JSON.parse(JSON.stringify(grading)),
    })
    setPieceState(snap.piece as TPiece)
    setGradingState(snap.grading as TGrading)
  }, [piece, grading])

  useEffect(() => {
    onRegister({
      canUndo: undoStack.current.length > 0,
      canRedo: redoStack.current.length > 0,
      onUndo: undo,
      onRedo: redo,
    })
    return () => onRegister(null)
  }, [piece, grading, undo, redo, onRegister])

  const setPiece = useCallback((updater: TPiece | ((prev: TPiece) => TPiece)) => {
    setPieceState(updater)
  }, [])

  const setGrading = useCallback((updater: TGrading | ((prev: TGrading) => TGrading)) => {
    setGradingState(updater)
  }, [])

  return {
    piece,
    setPiece,
    grading,
    setGrading,
    pushSnapshot,
  }
}
