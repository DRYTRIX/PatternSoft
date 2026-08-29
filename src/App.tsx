import { useEffect, useRef, useState } from 'react'
import { useAppLayout } from './context/AppLayoutContext'
import { useSettings } from './context/SettingsContext'
import { useSave } from './context/SaveContext'
import { isTauri } from './services/repository'
import { ConfirmDialog } from './components/ConfirmDialog'
import { QuickAccessBar, DocumentTabs, Panel, StatusBar } from './components/AppShell'
import { EditorShell } from './components/EditorShell'
import { EditorShellProvider } from './context/EditorShellContext'
import { EmptyState } from './components/EmptyState'
import { ProjectsPanel } from './components/Panels/ProjectsPanel'
import { PropertiesPanelContent } from './components/Panels/PropertiesPanelContent'
import { VisualEditorProvider } from './context/VisualEditorContext'
import { VisualActionsProvider } from './context/VisualActionsContext'
import { InspectorSlotsProvider } from './context/InspectorSlotsContext'
import { RepositoryView } from './views/RepositoryView'
import { VisualView } from './views/VisualView'
import { FormulaView } from './views/FormulaView'
import { SettingsView } from './views/SettingsView'
import { MeasurementManagerView } from './views/MeasurementManagerView'
import { LayoutView } from './views/LayoutView'
import { GeneratorView } from './views/GeneratorView'
import { WelcomeView, useWelcomeDismissed } from './views/WelcomeView'
import type { PatternRecord } from './services/repository'
import { loadSamplePatternRecord } from './services/sampleProject'
import { useStatusBarActions } from './context/StatusBarContext'
import { useCommandPalette } from './context/CommandPaletteContext'
import { useRecentDocuments } from './hooks/useRecentDocuments'
import { CommandPalette } from './components/CommandPalette'
import { CommandPaletteCommands } from './components/CommandPalette/CommandPaletteCommands'

function ThemeSync() {
  const { settings } = useSettings()
  const { setTheme } = useAppLayout()

  useEffect(() => {
    if (settings.theme === 'light' || settings.theme === 'dark' || settings.theme === 'dark-dim') {
      setTheme(settings.theme)
      return
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => setTheme(media.matches ? 'dark' : 'light')
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [settings.theme, setTheme])

  return null
}

function HighContrastSync() {
  const { settings } = useSettings()
  useEffect(() => {
    document.documentElement.setAttribute('data-high-contrast', settings.highContrast ? 'true' : 'false')
  }, [settings.highContrast])
  return null
}

function MainContent() {
  const { activeDocument, documents, openDocument, setLeftPanelOpen, newDocument, setNewDocumentModalOpen } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const [welcomeDismissed, setWelcomeDismissed] = useWelcomeDismissed()
  const showWelcome =
    !welcomeDismissed &&
    documents.length === 1 &&
    activeDocument?.type === 'repository'

  if (activeDocument?.type === 'repository' && !showWelcome) {
    return (
      <RepositoryView
        onOpenPattern={(record: PatternRecord) => {
          openDocument({
            id: record.id,
            type: record.type,
            name: record.name,
            pattern: record,
          })
        }}
        onAddPattern={() => setNewDocumentModalOpen(true)}
        onTrySample={async () => {
          try {
            const record = await loadSamplePatternRecord()
            openDocument({ id: record.id, type: 'visual', name: record.name, pattern: record })
          } catch (e) {
            setMessage(e instanceof Error ? e.message : 'Failed to load sample', 4000)
          }
        }}
      />
    )
  }

  if (showWelcome) {
    return (
      <WelcomeView
        onDismiss={setWelcomeDismissed}
        onCreateFirstPattern={() => setNewDocumentModalOpen(true)}
        onOpenProjects={() => setLeftPanelOpen(true)}
        onTrySample={async () => {
          try {
            const record = await loadSamplePatternRecord()
            setWelcomeDismissed()
            openDocument({ id: record.id, type: 'visual', name: record.name, pattern: record })
          } catch (e) {
            setMessage(e instanceof Error ? e.message : 'Failed to load sample', 4000)
          }
        }}
      />
    )
  }

  if (activeDocument?.type === 'settings') {
    return <SettingsView />
  }

  if (activeDocument?.type === 'measurementManager') {
    return <MeasurementManagerView />
  }

  if (activeDocument?.type === 'visual') {
    return (
      <VisualView
        openedPattern={activeDocument.pattern ?? null}
      />
    )
  }

  if (activeDocument?.type === 'formula') {
    return (
      <FormulaView
        openedPattern={activeDocument.pattern ?? null}
      />
    )
  }

  if (activeDocument?.type === 'layout') {
    return (
      <LayoutView
        openedPattern={activeDocument.pattern ?? null}
      />
    )
  }

  if (activeDocument?.type === 'generator') {
    return <GeneratorView />
  }

  return (
    <EmptyState
      title="No document open"
      description="Open a pattern from the Projects panel or create a new visual or formula draft."
      action={{
        label: 'Open from Projects',
        onClick: () => {
          openDocument({ id: 'repository', type: 'repository', name: 'Repository' })
          setLeftPanelOpen(true)
        },
      }}
      secondaryAction={{ label: 'New pattern', onClick: () => newDocument('visual') }}
    />
  )
}

function KioskEscape() {
  const { kioskMode, setKioskMode } = useAppLayout()
  useEffect(() => {
    if (!kioskMode) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setKioskMode(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [kioskMode, setKioskMode])
  return null
}

/**
 * Guards against silently discarding unsaved work on quit: intercepts the Tauri window's
 * close request (and, for the web/dev build, the browser tab close) while the active
 * document is dirty, and asks for confirmation before actually closing.
 */
function QuitGuard() {
  const { dirty } = useSave()
  const dirtyRef = useRef(dirty)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  useEffect(() => {
    if (!isTauri()) return
    let unlisten: (() => void) | undefined
    let cancelled = false
    void (async () => {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const win = getCurrentWindow()
      const un = await win.onCloseRequested((event) => {
        if (!dirtyRef.current) return
        event.preventDefault()
        setConfirmOpen(true)
      })
      if (cancelled) {
        un()
      } else {
        unlisten = un
      }
    })()
    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [])

  const handleQuitAnyway = async () => {
    setConfirmOpen(false)
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    // destroy() bypasses the close-requested guard we just intercepted — close() would
    // re-trigger the same onCloseRequested handler above and loop.
    await getCurrentWindow().destroy()
  }

  return (
    <ConfirmDialog
      open={confirmOpen}
      title="Unsaved changes"
      message="This document has unsaved changes. Quitting now will discard them."
      confirmLabel="Quit without saving"
      variant="destructive"
      icon="warning"
      onConfirm={() => void handleQuitAnyway()}
      onCancel={() => setConfirmOpen(false)}
    />
  )
}

function panelHelpTabForDocument(type: string | undefined): 'getting-started' | 'visual' | 'layout-print' | undefined {
  if (type === 'visual') return 'visual'
  if (type === 'layout') return 'layout-print'
  return 'getting-started'
}

function isPatternEditorDocument(type: string | undefined): boolean {
  return type === 'visual' || type === 'formula' || type === 'layout'
}

export default function App() {
  const { leftPanelOpen, rightPanelOpen, openDocument, kioskMode, setKioskMode, activeDocument } = useAppLayout()
  const { open: commandPaletteOpen, setOpen: setCommandPaletteOpen, commands } = useCommandPalette()
  const { addRecent } = useRecentDocuments()

  useEffect(() => {
    if (activeDocument?.id && activeDocument.type !== 'repository' && activeDocument.type !== 'settings') {
      addRecent(activeDocument.id, activeDocument.name, activeDocument.type)
    }
  }, [activeDocument?.id, activeDocument?.name, activeDocument?.type, addRecent])

  return (
    <InspectorSlotsProvider>
      <CommandPaletteCommands />
      {commandPaletteOpen && (
        <CommandPalette
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          commands={commands}
        />
      )}
      <ThemeSync />
      <HighContrastSync />
      <KioskEscape />
      <QuitGuard />
    <div
      className="h-screen flex flex-col overflow-hidden"
      style={{
        background: 'var(--color-app-bg)',
        color: 'var(--color-text)',
      }}
    >
      <VisualActionsProvider>
      <VisualEditorProvider>
      {!kioskMode && (
        <>
          <QuickAccessBar />
          <DocumentTabs />
        </>
      )}
      {!kioskMode && isPatternEditorDocument(activeDocument?.type) ? (
        <EditorShellProvider inEditorShell>
          <EditorShell>
            <div className="h-full min-h-0 relative">
              <MainContent />
            </div>
          </EditorShell>
        </EditorShellProvider>
      ) : (
      <div className="flex-1 flex min-h-0">
        {!kioskMode && leftPanelOpen && (
            <Panel title="Projects" side="left" helpTab="getting-started">
              <ProjectsPanel onOpenPattern={openDocument} />
            </Panel>
        )}

        <main
          className="flex-1 overflow-hidden min-w-0 min-h-0"
          style={{
            padding: kioskMode ? 0 : 'var(--panel-padding)',
            background: 'var(--color-app-bg)',
          }}
          role="main"
          id="main-content"
        >
          <div className="h-full min-h-0 relative">
            <MainContent />
            {kioskMode && (
              <button
                type="button"
                className="absolute top-2 right-2 z-10 btn-secondary px-3 py-2 text-small"
                onClick={() => setKioskMode(false)}
                title="Exit fullscreen (Esc)"
              >
                Exit fullscreen
              </button>
            )}
          </div>
        </main>

        {!kioskMode && rightPanelOpen && (
          <Panel
            title="Properties"
            side="right"
            helpTab={panelHelpTabForDocument(activeDocument?.type)}
          >
            <PropertiesPanelContent />
          </Panel>
        )}
      </div>
      )}
      </VisualEditorProvider>
      </VisualActionsProvider>

      {!kioskMode && <StatusBar />}
    </div>
    </InspectorSlotsProvider>
  )
}
