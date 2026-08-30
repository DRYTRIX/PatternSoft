import type { ReactNode } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import { Ribbon } from './Ribbon'
import { TimelinePanel } from './TimelinePanel'
import { InspectorTabs } from './InspectorTabs'

export interface EditorShellProps {
  /** Main content (canvas area) */
  children: ReactNode
  /** Override Timeline panel visibility (default: from AppLayout timelinePanelOpen) */
  showTimeline?: boolean
  /** Override Inspector panel visibility (default: from AppLayout inspectorPanelOpen) */
  showInspector?: boolean
}

/**
 * EditorShell — layout for pattern editor: a full-width Ribbon (draft tools), then a row of
 * Timeline (left) / canvas (center) / Inspector (right). Used when a visual, formula, or layout
 * document is active. See docs/UI_SPEC_V2.md for the shell's design.
 *
 * No top bar of its own: undo/redo, save, export, print, and panel toggles are already
 * available from the global CommandBar plus each document view's own toolbar, so a
 * separate EditorShellTopBar (removed) only duplicated those one row lower.
 */
export function EditorShell({
  children,
  showTimeline: showTimelineProp,
  showInspector: showInspectorProp,
}: EditorShellProps) {
  const { timelinePanelOpen, inspectorPanelOpen } = useAppLayout()
  const showTimeline = showTimelineProp ?? timelinePanelOpen
  const showInspector = showInspectorProp ?? inspectorPanelOpen

  return (
    <div className="editor-shell-root flex flex-1 flex-col min-h-0">
      <Ribbon />
      <div className="flex flex-1 min-h-0 min-w-0">
        {showTimeline && <TimelinePanel />}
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
