import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'

export type CanvasViewMode = 'draft' | 'detail' | 'grade' | 'layout'

/**
 * DOM-node "slots" that InspectorTabs publishes and a document view (VisualView today)
 * portals its own content into — lets a view's existing JSX (and all its live state/
 * handlers) render inside the single shared Inspector instead of being duplicated
 * beside the canvas. Tab-panel containers in InspectorTabs stay mounted (hidden via
 * CSS, not unmounted) specifically so these refs stay stable while the user switches
 * tabs, per InspectorTabs.tsx.
 *
 * Also carries two other pieces of shared visual-editor-shell UI state that need to be
 * set from outside VisualView itself (the global QuickAccessBar), not just read:
 * - `historyDrawerOpen`: a history/timeline browser doesn't belong in the tabbed
 *   Inspector (it's not a property of the current selection), so its trigger lives in
 *   QuickAccessBar while its content is rendered by VisualView.
 * - `canvasViewMode`: Draft/Detail/Grade/Layout is a mode of the same visual editor
 *   window, not a separate document — QuickAccessBar's "Layout" menu item and
 *   VisualView's own "Send to Layout" action both need to switch it.
 */
interface InspectorSlotsValue {
  pieceSlot: HTMLDivElement | null
  setPieceSlot: (el: HTMLDivElement | null) => void
  historyDrawerOpen: boolean
  setHistoryDrawerOpen: (open: boolean) => void
  canvasViewMode: CanvasViewMode
  setCanvasViewMode: (mode: CanvasViewMode) => void
}

const InspectorSlotsContext = createContext<InspectorSlotsValue>({
  pieceSlot: null,
  setPieceSlot: () => {},
  historyDrawerOpen: false,
  setHistoryDrawerOpen: () => {},
  canvasViewMode: 'draft',
  setCanvasViewMode: () => {},
})

export function InspectorSlotsProvider({ children }: { children: ReactNode }) {
  const [pieceSlot, setPieceSlot] = useState<HTMLDivElement | null>(null)
  const [historyDrawerOpen, setHistoryDrawerOpenState] = useState(false)
  const setHistoryDrawerOpen = useCallback((open: boolean) => setHistoryDrawerOpenState(open), [])
  const [canvasViewMode, setCanvasViewModeState] = useState<CanvasViewMode>('draft')
  const setCanvasViewMode = useCallback((mode: CanvasViewMode) => setCanvasViewModeState(mode), [])
  return (
    <InspectorSlotsContext.Provider
      value={{ pieceSlot, setPieceSlot, historyDrawerOpen, setHistoryDrawerOpen, canvasViewMode, setCanvasViewMode }}
    >
      {children}
    </InspectorSlotsContext.Provider>
  )
}

export function useInspectorSlots() {
  return useContext(InspectorSlotsContext)
}
