import { useState, type ReactNode } from 'react'
import { useHelp, type HelpTab } from '../../context/HelpContext'
import { t } from '../../i18n'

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
        width: collapsed ? 'var(--space-8)' : 'var(--panel-width)',
        minWidth: collapsed ? 'var(--space-8)' : 'var(--panel-width)',
        maxWidth: collapsed ? 'var(--space-8)' : 'var(--panel-width-max)',
        transition: 'width 180ms ease-out, min-width 180ms ease-out, max-width 180ms ease-out',
      }}
    >
      <div
        className="flex items-center justify-between border-b shrink-0"
        style={{
          height: 'var(--space-7)',
          paddingLeft: 'var(--space-3)',
          paddingRight: 'var(--space-3)',
          borderColor: 'var(--color-border-subtle)',
          borderWidth: 'var(--border-width)',
        }}
      >
        <span className="text-panel-title truncate" style={{ color: 'var(--color-text)' }}>
          {title}
        </span>
        <span className="flex items-center shrink-0" style={{ gap: 'var(--space-1)' }}>
          {helpTab && !collapsed && (
            <button
              type="button"
              onClick={() => openHelp(helpTab)}
              className="flex items-center justify-center rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-outline"
              style={{
                width: 'var(--space-6)',
                height: 'var(--space-6)',
                color: 'var(--color-text-muted)',
              }}
              aria-label={t('Help for this panel')}
              title={t('Help')}
            >
              ?
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center justify-center rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-outline"
            style={{
              width: 'var(--space-6)',
              height: 'var(--space-6)',
              color: 'var(--color-text-muted)',
            }}
            aria-label={collapsed ? t('Expand {0} panel', title) : t('Collapse {0} panel', title)}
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
          className="flex-1 overflow-auto"
          style={{ padding: 'var(--panel-padding)' }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
