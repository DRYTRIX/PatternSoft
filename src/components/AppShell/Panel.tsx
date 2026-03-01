import { useState, type ReactNode } from 'react'
import { useHelp, type HelpTab } from '../../context/HelpContext'

interface PanelProps {
  title: string
  children: ReactNode
  defaultCollapsed?: boolean
  side: 'left' | 'right'
  /** When set, show a "?" button that opens Help to this tab. */
  helpTab?: HelpTab
}

export function Panel({ title, children, defaultCollapsed = false, side, helpTab }: PanelProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const { openHelp } = useHelp()

  return (
    <div
      className="panel-chrome flex flex-col shrink-0 overflow-hidden"
      style={{
        width: collapsed ? 48 : 280,
        minWidth: collapsed ? 48 : 280,
        maxWidth: collapsed ? 48 : 360,
        transition: 'width 180ms ease-out, min-width 180ms ease-out, max-width 180ms ease-out',
      }}
    >
      <div
        className="flex items-center justify-between h-10 px-3 border-b shrink-0"
        style={{
          borderColor: 'var(--color-border-subtle)',
        }}
      >
        <span className="text-panel-title truncate" style={{ color: 'var(--color-text)' }}>
          {title}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {helpTab && !collapsed && (
            <button
              type="button"
              onClick={() => openHelp(helpTab)}
              className="w-8 h-8 flex items-center justify-center rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 text-[var(--color-text-muted)] focus-outline"
              aria-label="Help for this panel"
              title="Help"
            >
              ?
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="w-8 h-8 flex items-center justify-center rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 text-[var(--color-text-muted)] focus-outline"
            aria-label={collapsed ? `Expand ${title} panel` : `Collapse ${title} panel`}
            aria-expanded={!collapsed}
          >
            {collapsed ? (
              side === 'left' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 18l6-6-6-6" /></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
              )
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><line x1="5" y1="12" x2="19" y2="12" /></svg>
            )}
          </button>
        </span>
      </div>
      {!collapsed && (
        <div
          className="flex-1 overflow-auto p-4"
          style={{ padding: 'var(--panel-padding)' }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
