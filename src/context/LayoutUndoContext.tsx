import { createContext, useContext, useState, type ReactNode } from 'react'

export interface LayoutUndoRedoState {
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
}

interface LayoutUndoContextValue {
  layoutUndoRedo: LayoutUndoRedoState | null
  setLayoutUndoRedo: (state: LayoutUndoRedoState | null) => void
}

const LayoutUndoContext = createContext<LayoutUndoContextValue | null>(null)

export function LayoutUndoProvider({ children }: { children: ReactNode }) {
  const [layoutUndoRedo, setLayoutUndoRedo] = useState<LayoutUndoRedoState | null>(null)
  return (
    <LayoutUndoContext.Provider value={{ layoutUndoRedo, setLayoutUndoRedo }}>
      {children}
    </LayoutUndoContext.Provider>
  )
}

export function useLayoutUndoContext() {
  const ctx = useContext(LayoutUndoContext)
  if (!ctx) throw new Error('useLayoutUndoContext must be used within LayoutUndoProvider')
  return ctx
}

export function useLayoutUndoContextOptional() {
  return useContext(LayoutUndoContext)
}
