import type { ReactNode } from 'react'

/**
 * AppShell — layout scaffolding for the app.
 * Provides slots for top bar, document tabs, left panel, main content, right panel, and status bar.
 * Use this when you want a consistent shell; content is passed as children/slots.
 */
export interface AppShellProps {
  /** Top bar (e.g. logo, global actions) */
  topBar?: ReactNode
  /** Document tabs row (optional) */
  documentTabs?: ReactNode
  /** Left panel (e.g. tools or projects) */
  leftPanel?: ReactNode
  /** Main content area */
  children: ReactNode
  /** Right panel (e.g. inspector) */
  rightPanel?: ReactNode
  /** Bottom status bar */
  statusBar?: ReactNode
}

export function AppShell({
  topBar,
  documentTabs,
  leftPanel,
  children,
  rightPanel,
  statusBar,
}: AppShellProps) {
  return (
    <div
      className="flex h-screen flex-col overflow-hidden"
      style={{
        background: 'var(--color-app-bg)',
        color: 'var(--color-text)',
      }}
    >
      {topBar && (
        <header
          className="flex shrink-0 flex-col"
          style={{
            background: 'var(--color-surface)',
            borderBottom: '1px solid var(--color-border-subtle)',
          }}
        >
          {topBar}
        </header>
      )}
      {documentTabs && (
        <div
          className="flex shrink-0 items-end border-b"
          style={{
            gap: 'var(--space-1)',
            paddingLeft: 'var(--space-2)',
            paddingRight: 'var(--space-2)',
            minHeight: 'var(--space-7)',
            background: 'var(--color-app-bg)',
            borderColor: 'var(--color-border-subtle)',
          }}
        >
          {documentTabs}
        </div>
      )}
      <div className="flex flex-1 min-h-0">
        {leftPanel && (
          <aside className="flex shrink-0 flex-col min-h-0">
            {leftPanel}
          </aside>
        )}
        <main
          className="flex-1 overflow-hidden min-w-0 min-h-0 flex flex-col"
          style={{
            padding: 'var(--panel-padding)',
            background: 'var(--color-app-bg)',
          }}
          role="main"
          id="main-content"
        >
          {children}
        </main>
        {rightPanel && (
          <aside className="flex shrink-0 flex-col min-h-0">
            {rightPanel}
          </aside>
        )}
      </div>
      {statusBar && (
        <footer
          className="flex shrink-0 items-center gap-4 px-4 text-[var(--text-sm)]"
          style={{
            height: 'var(--status-bar-height)',
            background: 'var(--color-panel)',
            borderTop: '1px solid var(--color-border)',
            color: 'var(--color-text-muted)',
          }}
          role="status"
        >
          {statusBar}
        </footer>
      )}
    </div>
  )
}
