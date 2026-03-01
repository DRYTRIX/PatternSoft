import { createContext, useContext, type ReactNode } from 'react'

interface EditorShellContextValue {
  inEditorShell: boolean
}

const EditorShellContext = createContext<EditorShellContextValue>({ inEditorShell: false })

export function EditorShellProvider({
  children,
  inEditorShell = true,
}: {
  children: ReactNode
  inEditorShell?: boolean
}) {
  return (
    <EditorShellContext.Provider value={{ inEditorShell }}>
      {children}
    </EditorShellContext.Provider>
  )
}

export function useEditorShell(): EditorShellContextValue {
  return useContext(EditorShellContext)
}
