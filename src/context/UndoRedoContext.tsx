import { createContext, useContext, useState, type ReactNode } from 'react'

interface UndoRedoState {
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
}

interface UndoRedoContextValue {
  undoRedo: UndoRedoState | null
  setUndoRedo: (state: UndoRedoState | null) => void
}

const UndoRedoContext = createContext<UndoRedoContextValue | null>(null)

export function UndoRedoProvider({ children }: { children: ReactNode }) {
  const [undoRedo, setUndoRedo] = useState<UndoRedoState | null>(null)
  return (
    <UndoRedoContext.Provider value={{ undoRedo, setUndoRedo }}>
      {children}
    </UndoRedoContext.Provider>
  )
}

export function useUndoRedoContext() {
  const ctx = useContext(UndoRedoContext)
  if (!ctx) throw new Error('useUndoRedoContext must be used within UndoRedoProvider')
  return ctx
}
