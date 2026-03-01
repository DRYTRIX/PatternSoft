import type { ReactNode } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import { ToolRail } from './ToolRail'
import { EditorShellTopBar } from './EditorShellTopBar'
import { InspectorTabs } from './InspectorTabs'

export interface EditorShellProps {
  /** Main content (canvas area) */
  children: ReactNode
  /** Show top bar with undo/redo/export/print (default true) */
  showTopBar?: boolean
  /** Override left panel visibility (default: from AppLayout leftPanelOpen) */
  showToolRail?: boolean
  /** Override right panel visibility (default: from AppLayout rightPanelOpen) */
  showInspector?: boolean
  /** Callback when command palette is requested (e.g. for PR#3) */
  onCommandPalette?: () => void
}

/**
 * EditorShell — layout for pattern editor: left tool rail, optional top bar, center canvas, right inspector with tabs.
 * Used when a visual, formula, or layout document is active.
 */
export function EditorShell({
  children,
  showTopBar = true,
  showToolRail: showToolRailProp,
  showInspector: showInspectorProp,
  onCommandPalette,
}: EditorShellProps) {
  const { leftPanelOpen, rightPanelOpen } = useAppLayout()
  const showToolRail = showToolRailProp ?? leftPanelOpen
  const showInspector = showInspectorProp ?? rightPanelOpen

  return (
    <div className="editor-shell-root flex flex-1 flex-col min-h-0">
      {showTopBar && (
        <EditorShellTopBar onCommandPalette={onCommandPalette} />
      )}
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
