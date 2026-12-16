import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import type { PatternRecord } from '../services/repository'

export type DocumentType = 'repository' | 'settings' | 'visual' | 'formula' | 'layout' | 'generator' | 'measurementManager'

/** Documents that render inside EditorShell (Ribbon + Timeline + Inspector), not full-width. */
export function isPatternEditorDocument(type: DocumentType | undefined): boolean {
  return type === 'visual' || type === 'formula' || type === 'layout'
}

export interface OpenDocument {
  id: string
  type: DocumentType
  name: string
  pattern?: PatternRecord | null
  /**
   * Set when the tab was left with changes that aren't saved yet: `pattern` then holds the
   * working copy (not what's stored), so coming back to the tab picks up where you were.
   */
  dirty?: boolean
}

interface AppLayoutState {
  documents: OpenDocument[]
  activeId: string | null
  theme: 'light' | 'dark' | 'dark-dim'
  timelinePanelOpen: boolean
  inspectorPanelOpen: boolean
  newDocumentModalOpen: boolean
  kioskMode: boolean
}

interface AppLayoutContextValue extends AppLayoutState {
  setTheme: (theme: 'light' | 'dark' | 'dark-dim') => void
  toggleTimelinePanel: () => void
  toggleInspectorPanel: () => void
  setTimelinePanelOpen: (open: boolean) => void
  setInspectorPanelOpen: (open: boolean) => void
  openDocument: (doc: OpenDocument) => void
  closeDocument: (id: string) => void
  updateDocument: (id: string, patch: Partial<OpenDocument>) => void
  replaceDocument: (oldId: string, doc: OpenDocument) => void
  newDocument: (type: Exclude<DocumentType, 'repository' | 'settings' | 'measurementManager'>) => void
  setActiveDocument: (id: string) => void
  setNewDocumentModalOpen: (open: boolean) => void
  setKioskMode: (on: boolean) => void
  activeDocument: OpenDocument | null
}

const REPO_DOC_ID = 'repository'
const SETTINGS_DOC_ID = 'settings'

const defaultDoc: OpenDocument = {
  id: REPO_DOC_ID,
  type: 'repository',
  name: 'Home',
}

const AppLayoutContext = createContext<AppLayoutContextValue | null>(null)

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function AppLayoutProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppLayoutState>(() => {
    let theme: 'light' | 'dark' | 'dark-dim' = 'light'
    try {
      const rawSettings = typeof localStorage !== 'undefined' ? localStorage.getItem('patternsoft-settings:v1') : null
      const parsed = rawSettings ? (JSON.parse(rawSettings) as { theme?: unknown }) : null
      if (parsed?.theme === 'dark' || parsed?.theme === 'light' || parsed?.theme === 'dark-dim') theme = parsed.theme as 'light' | 'dark' | 'dark-dim'
      else {
        const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('patternsoft-theme') : null
        theme = (saved === 'dark' || saved === 'light' || saved === 'dark-dim') ? saved as 'light' | 'dark' | 'dark-dim' : 'light'
      }
    } catch {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('patternsoft-theme') : null
      theme = (saved === 'dark' || saved === 'light' || saved === 'dark-dim') ? saved as 'light' | 'dark' | 'dark-dim' : 'light'
    }
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark' || theme === 'dark-dim')
      document.documentElement.setAttribute('data-theme', theme)
    }
    return {
      documents: [defaultDoc],
      activeId: REPO_DOC_ID,
      theme,
      timelinePanelOpen: true,
      inspectorPanelOpen: true,
      newDocumentModalOpen: false,
      kioskMode: false,
    }
  })

  const setTheme = useCallback((theme: 'light' | 'dark' | 'dark-dim') => {
    setState((s) => ({ ...s, theme }))
    document.documentElement.classList.toggle('dark', theme === 'dark' || theme === 'dark-dim')
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('patternsoft-theme', theme)
    } catch {
      // ignore
    }
  }, [])

  const toggleTimelinePanel = useCallback(() => {
    setState((s) => ({ ...s, timelinePanelOpen: !s.timelinePanelOpen }))
  }, [])

  const toggleInspectorPanel = useCallback(() => {
    setState((s) => ({ ...s, inspectorPanelOpen: !s.inspectorPanelOpen }))
  }, [])

  const setTimelinePanelOpen = useCallback((open: boolean) => {
    setState((s) => (s.timelinePanelOpen === open ? s : { ...s, timelinePanelOpen: open }))
  }, [])

  const setInspectorPanelOpen = useCallback((open: boolean) => {
    setState((s) => (s.inspectorPanelOpen === open ? s : { ...s, inspectorPanelOpen: open }))
  }, [])

  const openDocument = useCallback((doc: OpenDocument) => {
    setState((s) => {
      const exists = s.documents.find((d) => d.id === doc.id)
      if (exists) {
        return {
          ...s,
          documents: s.documents.map((d) => (d.id === doc.id ? { ...d, ...doc } : d)),
          activeId: doc.id,
        }
      }
      return {
        ...s,
        documents: [...s.documents, doc],
        activeId: doc.id,
      }
    })
  }, [])

  const updateDocument = useCallback((id: string, patch: Partial<OpenDocument>) => {
    setState((s) => ({
      ...s,
      documents: s.documents.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }))
  }, [])

  const replaceDocument = useCallback((oldId: string, doc: OpenDocument) => {
    setState((s) => {
      let docs = s.documents
      if (oldId !== REPO_DOC_ID && oldId !== doc.id) {
        docs = docs.filter((d) => d.id !== oldId)
      }
      const idx = docs.findIndex((d) => d.id === doc.id)
      if (idx >= 0) {
        const merged = { ...docs[idx], ...doc }
        docs = [...docs.slice(0, idx), merged, ...docs.slice(idx + 1)]
      } else {
        docs = [...docs, doc]
      }
      return { ...s, documents: docs, activeId: doc.id }
    })
  }, [])

  const newDocument = useCallback((type: Exclude<DocumentType, 'repository' | 'settings' | 'measurementManager'>) => {
    setState((s) => {
      // Tools get a plain name ("Make a shape"); drawings are numbered drafts. Kept in English
      // and translated where the tab shows it.
      const base = type === 'generator' ? 'Make a shape' : 'Untitled'
      const count = s.documents.filter((d) => d.name.startsWith(base)).length
      const name = count === 0 ? base : `${base} ${count + 1}`
      const doc: OpenDocument = { id: createId('untitled'), type, name, pattern: null }
      return { ...s, documents: [...s.documents, doc], activeId: doc.id }
    })
  }, [])

  const closeDocument = useCallback((id: string) => {
    if (id === REPO_DOC_ID || id === SETTINGS_DOC_ID) return
    setState((s) => {
      const next = s.documents.filter((d) => d.id !== id)
      const nextActive =
        s.activeId === id
          ? next.length > 0
            ? next[next.length - 1].id
            : REPO_DOC_ID
          : s.activeId
      return {
        ...s,
        documents: next.length ? next : [defaultDoc],
        activeId: nextActive,
      }
    })
  }, [])

  const setActiveDocument = useCallback((id: string) => {
    setState((s) => ({ ...s, activeId: id }))
  }, [])

  const setNewDocumentModalOpen = useCallback((open: boolean) => {
    setState((s) => (s.newDocumentModalOpen === open ? s : { ...s, newDocumentModalOpen: open }))
  }, [])

  const setKioskMode = useCallback((on: boolean) => {
    setState((s) => (s.kioskMode === on ? s : { ...s, kioskMode: on }))
  }, [])

  const activeDocument =
    state.documents.find((d) => d.id === state.activeId) ?? defaultDoc

  const value: AppLayoutContextValue = {
    ...state,
    setTheme,
    toggleTimelinePanel,
    toggleInspectorPanel,
    setTimelinePanelOpen,
    setInspectorPanelOpen,
    openDocument,
    closeDocument,
    updateDocument,
    replaceDocument,
    newDocument,
    setActiveDocument,
    setNewDocumentModalOpen,
    setKioskMode,
    activeDocument,
  }

  return (
    <AppLayoutContext.Provider value={value}>
      {children}
    </AppLayoutContext.Provider>
  )
}

export function useAppLayout() {
  const ctx = useContext(AppLayoutContext)
  if (!ctx) throw new Error('useAppLayout must be used within AppLayoutProvider')
  return ctx
}
