import { useEffect } from 'react'
import { useAppLayout } from './context/AppLayoutContext'
import { useSettings } from './context/SettingsContext'
import { QuickAccessBar, DocumentTabs, Panel, StatusBar } from './components/AppShell'
import { ProjectsPanel } from './components/Panels/ProjectsPanel'
import { PropertiesPanelContent } from './components/Panels/PropertiesPanelContent'
import { RepositoryView } from './views/RepositoryView'
import { ParametricView } from './views/ParametricView'
import { VisualView } from './views/VisualView'
import { FormulaView } from './views/FormulaView'
import { SettingsView } from './views/SettingsView'
import { LayoutView } from './views/LayoutView'
import type { PatternRecord } from './services/repository'

function ThemeSync() {
  const { settings } = useSettings()
  const { setTheme } = useAppLayout()

  useEffect(() => {
    if (settings.theme === 'light' || settings.theme === 'dark') {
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

function MainContent() {
  const { activeDocument, openDocument, setLeftPanelOpen, newDocument } = useAppLayout()

  if (activeDocument?.type === 'repository') {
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

export default function App() {
  const { leftPanelOpen, rightPanelOpen, openDocument } = useAppLayout()

  return (
    <>
      <ThemeSync />
    <div
      className="h-screen flex flex-col overflow-hidden"
      style={{
        background: 'var(--color-app-bg)',
        color: 'var(--color-text)',
      }}
    >
      <QuickAccessBar />
      <DocumentTabs />

      <div className="flex-1 flex min-h-0">
        {leftPanelOpen && (
          <Panel title="Projects" side="left">
            <ProjectsPanel onOpenPattern={openDocument} />
          </Panel>
        )}

        <main
          className="flex-1 overflow-hidden min-w-0 min-h-0"
          style={{
            padding: 'var(--panel-padding)',
            background: 'var(--color-app-bg)',
          }}
          role="main"
          id="main-content"
        >
          <div className="h-full min-h-0">
            <MainContent />
          </div>
        </main>

        {rightPanelOpen && (
          <Panel title="Properties" side="right">
            <PropertiesPanelContent />
          </Panel>
        )}
      </div>

      <StatusBar />
    </div>
    </>
  )
}
