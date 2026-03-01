import { createContext, useContext, useState, type ReactNode } from 'react'
import type { PatternPiece } from '../types/visual'

export interface VisualActions {
  setPiece: (updater: PatternPiece | ((prev: PatternPiece) => PatternPiece)) => void
  piece: PatternPiece
  pieces: PatternPiece[]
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
