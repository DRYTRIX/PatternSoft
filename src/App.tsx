import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAppLayout, isPatternEditorDocument } from './context/AppLayoutContext'
import { useSettings } from './context/SettingsContext'
import { CENSUS_CHECK_INTERVAL_MS, syncCensus } from './services/census'
import { SUPPORT_URL, UPDATE_TIMER_MS, checkForUpdates, openPatternSoftUrl } from './services/updates'
import { UpdateDialog, UpdateNotice } from './components/UpdateNotice'
import { PrivacyNotice } from './components/PrivacyNotice'
import { WebDemoBanner } from './components/WebDemoBanner'
import { useSave } from './context/SaveContext'
import { isTauri } from './services/repository'
import { ConfirmDialog } from './components/ConfirmDialog'
import { CommandBar, DocumentTabs, StatusBar } from './components/AppShell'
import { EditorShell } from './components/EditorShell'
import { EditorShellProvider } from './context/EditorShellContext'
import { EmptyState } from './components/EmptyState'
import { VisualEditorProvider } from './context/VisualEditorContext'
import { VisualActionsProvider } from './context/VisualActionsContext'
import { InspectorSlotsProvider } from './context/InspectorSlotsContext'
import { RepositoryView } from './views/RepositoryView'
import type { PatternRecord } from './services/repository'
import { startPattern } from './services/startActions'
import { useCommandPalette } from './context/CommandPaletteContext'
import { useRecentDocuments } from './hooks/useRecentDocuments'
import { CommandPalette } from './components/CommandPalette'
import { CommandPaletteCommands } from './components/CommandPalette/CommandPaletteCommands'
import { t as tr } from './i18n'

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

/** Settings → Appearance → Interface size: zooms the whole desktop window, like a browser's zoom. */
function UiScaleSync() {
  const { settings } = useSettings()
  useEffect(() => {
    if (!isTauri()) return
    void import('@tauri-apps/api/webview')
      .then(({ getCurrentWebview }) => getCurrentWebview().setZoom(settings.uiScale))
      .catch(() => {
        // An older webview without zoom: the interface keeps its normal size.
      })
  }, [settings.uiScale])
  return null
}

/** Keeps the anonymous install census in step with Settings → Privacy (desktop app only). */
function CensusSync() {
  const { settings } = useSettings()
  useEffect(() => {
    // Nothing is sent until the first-start privacy notice has been closed.
    if (!settings.privacyNoticeSeen) return
    const opts = { enabled: settings.shareUsageStats, units: settings.units }
    void syncCensus(opts)
    if (!opts.enabled) return
    const t = window.setInterval(() => void syncCensus(opts), CENSUS_CHECK_INTERVAL_MS)
    return () => window.clearInterval(t)
  }, [settings.privacyNoticeSeen, settings.shareUsageStats, settings.units])
  return null
}

/** Looks for a newer PatternSoft at start-up and then once a day (Settings → About). */
function UpdateSync() {
  const { settings } = useSettings()
  useEffect(() => {
    if (!settings.checkForUpdates || !settings.privacyNoticeSeen) return
    // A few seconds after start, so the check never competes with opening the app.
    const first = window.setTimeout(() => void checkForUpdates(), 4000)
    const t = window.setInterval(() => void checkForUpdates(), UPDATE_TIMER_MS)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(t)
    }
  }, [settings.checkForUpdates, settings.privacyNoticeSeen])
  return null
}

/**
 * In the desktop app a target="_blank" link doesn't reach the user's browser on its own: send
 * links to PatternSoft's own pages (docs, licence, releases) there.
 */
function ExternalLinks() {
  useEffect(() => {
    if (!isTauri()) return
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null
      if (!a || (!a.href.startsWith('https://github.com/DRYTRIX/PatternSoft') && a.href !== SUPPORT_URL)) return
      e.preventDefault()
      void openPatternSoftUrl(a.href)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
  return null
}

// Home opens first; the other screens load when first opened, so the app starts faster.
const VisualView = lazy(() => import('./views/VisualView').then((m) => ({ default: m.VisualView })))
const FormulaView = lazy(() => import('./views/FormulaView').then((m) => ({ default: m.FormulaView })))
const SettingsView = lazy(() => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })))
const MyMeasurementsView = lazy(() => import('./views/MyMeasurementsView').then((m) => ({ default: m.MyMeasurementsView })))
const LayoutView = lazy(() => import('./views/LayoutView').then((m) => ({ default: m.LayoutView })))
const GeneratorView = lazy(() => import('./views/GeneratorView').then((m) => ({ default: m.GeneratorView })))

function ViewLoading() {
  return (
    <div className="h-full flex items-center justify-center text-small" style={{ color: 'var(--color-text-muted)' }} role="status">
      {tr('Loading…')}
    </div>
  )
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<ViewLoading />}>{children}</Suspense>
}

function MainContent() {
  const { activeDocument, openDocument, setNewDocumentModalOpen } = useAppLayout()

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
        onAddPattern={() => setNewDocumentModalOpen(true)}
        onTrySample={() => startPattern('sample')}
      />
    )
  }

  if (activeDocument?.type === 'settings') {
    return (
      <Lazy>
        <SettingsView />
      </Lazy>
    )
  }

  if (activeDocument?.type === 'measurementManager') {
    return (
      <Lazy>
        <MyMeasurementsView />
      </Lazy>
    )
  }

  if (activeDocument?.type === 'visual') {
    return (
      <Lazy>
        <VisualView
          key={activeDocument.id}
          openedPattern={activeDocument.pattern ?? null}
        />
      </Lazy>
    )
  }

  if (activeDocument?.type === 'formula') {
    return (
      <Lazy>
        <FormulaView
          openedPattern={activeDocument.pattern ?? null}
        />
      </Lazy>
    )
  }

  if (activeDocument?.type === 'layout') {
    return (
      <Lazy>
        <LayoutView
          openedPattern={activeDocument.pattern ?? null}
        />
      </Lazy>
    )
  }

  if (activeDocument?.type === 'generator') {
    return (
      <Lazy>
        <GeneratorView />
      </Lazy>
    )
  }

  return (
    <EmptyState
      title={tr('No pattern open')}
      description={tr('Open one of your patterns from Home, or start a new one.')}
      action={{
        label: tr('Go to Home'),
        onClick: () => {
          openDocument({ id: 'repository', type: 'repository', name: 'Home' })
        },
      }}
      secondaryAction={{ label: tr('New pattern'), onClick: () => startPattern('chooser') }}
    />
  )
}

/**
 * Every <details> in the app is a dropdown menu; native <details> never closes on its own.
 * Close open menus on an outside click, on Escape, and after a menu item is chosen.
 */
function DropdownDismiss() {
  useEffect(() => {
    const closeAll = (except?: Element | null) => {
      document.querySelectorAll('details[open]').forEach((d) => {
        if (!except || !d.contains(except)) d.removeAttribute('open')
      })
    }
    const onPointerDown = (e: PointerEvent) => closeAll(e.target as Element)
    const onClick = (e: MouseEvent) => {
      const item = (e.target as Element | null)?.closest('[role^="menuitem"]')
      const owner = item?.closest('details[open]')
      if (owner) owner.removeAttribute('open')
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const open = document.querySelectorAll('details[open]')
      if (!open.length) return
      open.forEach((d) => d.removeAttribute('open'))
      e.stopPropagation()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [])
  return null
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

/** The update dialog, told about unsaved work: installing an update restarts the app. */
function UpdateDialogGuarded() {
  const { dirty: activeDirty } = useSave()
  const { documents } = useAppLayout()
  return <UpdateDialog hasUnsaved={activeDirty || documents.some((d) => d.dirty)} />
}

/**
 * Guards against silently discarding unsaved work on quit: intercepts the Tauri window's
 * close request (and, for the web/dev build, the browser tab close) while the active
 * document is dirty, and asks for confirmation before actually closing.
 */
function QuitGuard() {
  const { dirty: activeDirty } = useSave()
  const { documents } = useAppLayout()
  // Any open tab with unsaved changes, not just the one on screen.
  const dirty = activeDirty || documents.some((d) => d.dirty)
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
      title={tr('Unsaved changes')}
      message={tr('Some open patterns have unsaved changes. Quitting now will discard them.')}
      confirmLabel={tr('Quit without saving')}
      variant="destructive"
      icon="warning"
      onConfirm={() => void handleQuitAnyway()}
      onCancel={() => setConfirmOpen(false)}
    />
  )
}

export default function App() {
  const { kioskMode, setKioskMode, activeDocument } = useAppLayout()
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
      <UiScaleSync />
      <CensusSync />
      <UpdateSync />
      <ExternalLinks />
      <PrivacyNotice />
      <WebDemoBanner />
      <UpdateNotice />
      <UpdateDialogGuarded />
      <KioskEscape />
      <DropdownDismiss />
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
          <CommandBar />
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
        {/*
          The old Projects/Properties side panels only ever showed anything real for a
          pattern-editor document — Repository already IS the full project browser (this
          "Projects" panel was a redundant mini-copy beside it), and Properties has nothing to
          show without a selection in a visual editor (an empty state, on every one of these
          screens). Dropped for Repository/Settings/Generator/Measurement Manager/Welcome/Empty
          so they use the full width below the CommandBar, consistent with the rest of the
          "Draft Bench" direction (minimal chrome, command-search first over sidebar navigation).
        */}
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
                title={tr('Exit fullscreen (Esc)')}
              >
                {tr('Exit fullscreen')}
              </button>
            )}
          </div>
        </main>
      </div>
      )}
      </VisualEditorProvider>
      </VisualActionsProvider>

      {!kioskMode && <StatusBar />}
    </div>
    </InspectorSlotsProvider>
  )
}
