import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from 'react'
import type { PieceGraph } from '../types/pieceGraph'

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
 * - `liveGraphs`: the current pieces/grading, live-migrated to the parametric model (see
 *   parametricMigration.ts) on every edit — not the last-*saved* mirror. TimelinePanel (in the
 *   editor shell, a sibling of VisualView, not a child) reads this to show a timeline that
 *   updates as you draw, instead of only after a save.
 */
interface InspectorSlotsValue {
  pieceSlot: HTMLDivElement | null
  setPieceSlot: (el: HTMLDivElement | null) => void
  historyDrawerOpen: boolean
  setHistoryDrawerOpen: (open: boolean) => void
  canvasViewMode: CanvasViewMode
  setCanvasViewMode: (mode: CanvasViewMode) => void
  liveGraphs: PieceGraph[] | null
  setLiveGraphs: (graphs: PieceGraph[] | null) => void
}

const InspectorSlotsContext = createContext<InspectorSlotsValue>({
  pieceSlot: null,
  setPieceSlot: () => {},
  historyDrawerOpen: false,
  setHistoryDrawerOpen: () => {},
  canvasViewMode: 'draft',
  setCanvasViewMode: () => {},
  liveGraphs: null,
  setLiveGraphs: () => {},
})

export function InspectorSlotsProvider({ children }: { children: ReactNode }) {
  const [pieceSlot, setPieceSlot] = useState<HTMLDivElement | null>(null)
  const [historyDrawerOpen, setHistoryDrawerOpenState] = useState(false)
  const setHistoryDrawerOpen = useCallback(
    (open: boolean) => setHistoryDrawerOpenState(open),
    []
  )
  const [canvasViewMode, setCanvasViewModeState] =
    useState<CanvasViewMode>('draft')
  const setCanvasViewMode = useCallback(
    (mode: CanvasViewMode) => setCanvasViewModeState(mode),
    []
  )
  const [liveGraphs, setLiveGraphsState] = useState<PieceGraph[] | null>(null)
  const setLiveGraphs = useCallback(
    (graphs: PieceGraph[] | null) => setLiveGraphsState(graphs),
    []
  )
  return (
    <InspectorSlotsContext.Provider
      value={{
        pieceSlot,
        setPieceSlot,
        historyDrawerOpen,
        setHistoryDrawerOpen,
        canvasViewMode,
        setCanvasViewMode,
        liveGraphs,
        setLiveGraphs,
      }}
    >
      {children}
    </InspectorSlotsContext.Provider>
  )
}

export function useInspectorSlots() {
  return useContext(InspectorSlotsContext)
}
