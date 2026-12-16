import type { ReactNode } from 'react'
import { t } from '../i18n'

export interface PanelProps {
  title: string
  side: 'left' | 'right'
  children: ReactNode
  /** Collapsed state (icon-only width when true) */
  collapsed?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
  /** Optional help button that opens help to this tab */
  helpTab?: string
  onHelpClick?: () => void
}

export function Panel({
  title,
  side,
  children,
  collapsed = false,
  onCollapsedChange,
  helpTab,
  onHelpClick,
}: PanelProps) {
  const width = collapsed ? 'var(--tool-rail-width)' : 'var(--panel-width)'

  return (
    <div
      className="flex flex-col shrink-0 overflow-hidden rounded-[var(--panel-radius)] border border-[var(--color-border-subtle)] bg-[var(--color-panel)]"
      style={{
        width,
        minWidth: width,
        maxWidth: collapsed ? width : 'var(--panel-width-max)',
        transition: 'width 180ms ease-out, min-width 180ms ease-out, max-width 180ms ease-out',
      }}
    >
      <div
        className="flex items-center justify-between shrink-0 border-b border-[var(--color-border-subtle)]"
        style={{
          height: 'var(--space-7)',
          paddingLeft: 'var(--space-3)',
          paddingRight: 'var(--space-3)',
        }}
      >
        {!collapsed && (
          <span
            className="truncate font-semibold text-[var(--text-base)]"
            style={{ color: 'var(--color-text)' }}
          >
            {title}
          </span>
        )}
        <span className="flex items-center shrink-0 gap-1">
          {helpTab && !collapsed && onHelpClick && (
            <button
              type="button"
              onClick={onHelpClick}
              className="flex h-8 w-8 items-center justify-center rounded text-[var(--color-text-muted)] hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
              aria-label={t('Help for {0}', title)}
              title={t('Help')}
            >
              ?
            </button>
          )}
          <button
            type="button"
            onClick={() => onCollapsedChange?.(!collapsed)}
            className="flex h-8 w-8 items-center justify-center rounded text-[var(--color-text-muted)] hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
            aria-label={collapsed ? t('Expand {0}', title) : t('Collapse {0}', title)}
            aria-expanded={!collapsed}
          >
            {collapsed ? (
              side === 'left' ? (
                <ChevronRight />
              ) : (
                <ChevronLeft />
              )
            ) : (
              <CollapseIcon />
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

function ChevronLeft() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 18l-6-6 6-6" />
    </svg>
  )
}

function ChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 18l6-6-6-6" />
    </svg>
  )
}

function CollapseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}
