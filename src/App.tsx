import { useEffect } from 'react'
import { useAppLayout } from './context/AppLayoutContext'
import { useSettings } from './context/SettingsContext'
import { QuickAccessBar, DocumentTabs, Panel, StatusBar } from './components/AppShell'
import { ToolStackPanel } from './components/AppShell/ToolStackPanel'
import { ProjectsPanel } from './components/Panels/ProjectsPanel'
import { PropertiesPanelContent } from './components/Panels/PropertiesPanelContent'
import { VisualEditorProvider } from './context/VisualEditorContext'
import { VisualActionsProvider } from './context/VisualActionsContext'
import { RepositoryView } from './views/RepositoryView'
import { ParametricView } from './views/ParametricView'
import { VisualView } from './views/VisualView'
import { FormulaView } from './views/FormulaView'
import { SettingsView } from './views/SettingsView'
import { LayoutView } from './views/LayoutView'
import { GeneratorView } from './views/GeneratorView'
import { WelcomeView, useWelcomeDismissed } from './views/WelcomeView'
import type { PatternRecord } from './services/repository'
import { loadSamplePatternRecord } from './services/sampleProject'
import { useStatusBarActions } from './context/StatusBarContext'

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

  if (activeDocument?.type === 'parametric') {
    return (
      <ParametricView
        openedPattern={activeDocument.pattern ?? null}
      />
    )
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
    <div className="flex flex-col items-center justify-center gap-6 p-8 text-center min-h-[280px]">
      <h2 className="text-panel-title">No document open</h2>
      <p className="text-body max-w-sm" style={{ color: 'var(--color-text-muted)' }}>
        Open a pattern from the Projects panel or create a new visual, parametric, or formula draft.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          className="btn-primary px-4 py-2 text-small"
          onClick={() => {
            openDocument({ id: 'repository', type: 'repository', name: 'Repository' })
            setLeftPanelOpen(true)
          }}
        >
          Open from Projects
        </button>
        <button
          type="button"
          className="btn-secondary px-4 py-2 text-small"
          onClick={() => newDocument('visual')}
        >
          New pattern
        </button>
      </div>
    </div>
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

function panelHelpTabForDocument(type: string | undefined): 'getting-started' | 'visual' | 'parametric' | 'layout-print' | undefined {
  if (type === 'visual') return 'visual'
  if (type === 'parametric') return 'parametric'
  if (type === 'layout') return 'layout-print'
  return 'getting-started'
}

function isPatternEditorDocument(type: string | undefined): boolean {
  return type === 'visual' || type === 'formula' || type === 'layout'
}

export default function App() {
  const { leftPanelOpen, rightPanelOpen, openDocument, kioskMode, setKioskMode, activeDocument } = useAppLayout()

  return (
    <>
      <ThemeSync />
      <HighContrastSync />
      <KioskEscape />
    <div
      className="h-screen flex flex-col overflow-hidden"
      style={{
        background: 'var(--color-app-bg)',
        color: 'var(--color-text)',
      }}
    >
      {!kioskMode && (
        <>
          <QuickAccessBar />
          <DocumentTabs />
        </>
      )}
      <VisualActionsProvider>
      <VisualEditorProvider>
      <div className="flex-1 flex min-h-0">
        {!kioskMode && leftPanelOpen && (isPatternEditorDocument(activeDocument?.type) ? (
            <Panel title="Tools" side="left" helpTab="visual">
              <ToolStackPanel />
            </Panel>
          ) : (
            <Panel title="Projects" side="left" helpTab="getting-started">
              <ProjectsPanel onOpenPattern={openDocument} />
            </Panel>
        ))}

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
            title={isPatternEditorDocument(activeDocument?.type) ? 'Inspector' : 'Properties'}
            side="right"
            helpTab={panelHelpTabForDocument(activeDocument?.type)}
          >
            <PropertiesPanelContent />
          </Panel>
        )}
      </div>
      </VisualEditorProvider>
      </VisualActionsProvider>

      {!kioskMode && <StatusBar />}
    </div>
    </>
  )
}
