import type { ReactNode } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import { ToolRail } from './ToolRail'
import { InspectorTabs } from './InspectorTabs'

export interface EditorShellProps {
  /** Main content (canvas area) */
  children: ReactNode
  /** Override left panel visibility (default: from AppLayout leftPanelOpen) */
  showToolRail?: boolean
  /** Override right panel visibility (default: from AppLayout rightPanelOpen) */
  showInspector?: boolean
}

/**
 * EditorShell — layout for pattern editor: left tool rail, center canvas, right inspector with tabs.
 * Used when a visual, formula, or layout document is active.
 *
 * No top bar of its own: undo/redo, save, export, print, and panel toggles are already
 * available from the global QuickAccessBar plus each document view's own toolbar, so a
 * separate EditorShellTopBar (removed) only duplicated those one row lower.
 */
export function EditorShell({
  children,
  showToolRail: showToolRailProp,
  showInspector: showInspectorProp,
}: EditorShellProps) {
  const { leftPanelOpen, rightPanelOpen } = useAppLayout()
  const showToolRail = showToolRailProp ?? leftPanelOpen
  const showInspector = showInspectorProp ?? rightPanelOpen

  return (
    <div className="editor-shell-root flex flex-1 flex-col min-h-0">
      <div className="flex flex-1 min-h-0 min-w-0">
        {showToolRail && <ToolRail />}
        <div
          className="editor-shell-main flex-1 overflow-hidden min-w-0 min-h-0 flex flex-col"
          style={{
            padding: 'var(--panel-padding)',
            background: 'var(--color-app-bg)',
          }}
        >
          {children}
        </div>
        {showInspector && <InspectorTabs />}
      </div>
    </div>
  )
}
