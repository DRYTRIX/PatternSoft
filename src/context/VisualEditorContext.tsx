import { createContext, useContext, useState, type ReactNode } from 'react'
import { t } from '../i18n'

export type VisualTool =
  | 'select'
  | 'addPoint'
  | 'curve'
  | 'grainline'
  | 'notch'
  | 'measure'
  | 'annotate'
  | 'rectangle'
  | 'line'
  | 'offset'
  | 'constrainedPoint'
  | 'perpendicular'
  | 'bisect'
  | 'compass'
  | 'dart'

export const VISUAL_TOOL_LABELS: Record<VisualTool, string> = {
  select: t('Select'),
  addPoint: t('Add point'),
  curve: t('Curve'),
  grainline: t('Grainline'),
  notch: t('Notch'),
  measure: t('Measure'),
  annotate: t('Note'),
  rectangle: t('Rectangle'),
  line: t('Line'),
  offset: t('Seam allowance'),
  constrainedPoint: t('Point at distance'),
  perpendicular: t('Perpendicular'),
  bisect: t('Bisect angle'),
  compass: t('Compass'),
  dart: t('Dart'),
}

/** One-line "what does this do" for tooltips, written for a sewist rather than a CAD user. */
export const VISUAL_TOOL_HINTS: Record<VisualTool, string> = {
  select: t('Click a piece, point or edge to select it; drag to move.'),
  addPoint: t('Click an edge to add a point on it, or click empty space to start a new piece.'),
  curve: t('Click an edge to curve it, then drag the handles to shape it.'),
  grainline: t('Drag to set the grain direction — it lines up with the fabric selvedge.'),
  notch: t('Click an edge to mark where it matches the seam it joins.'),
  measure: t('Click two points to measure between them.'),
  annotate: t('Click to place a text note on the pattern.'),
  rectangle: t('Drag to draw a rectangle — waistbands, ties, patch pockets.'),
  line: t('Drag to draw a straight line. Type a length while drawing for precision.'),
  offset: t('Set seam allowance for the whole piece, or click one edge to change just that edge.'),
  constrainedPoint: t('Place a point at an exact distance and angle from another point.'),
  perpendicular: t('Select an edge first, then draw a line at a right angle to it.'),
  bisect: t('Select a corner to split its angle in half.'),
  compass: t('Click a centre point and enter a radius.'),
  dart: t('Click an edge where the dart opens, then enter its width and length.'),
}

export const VISUAL_TOOLS_ORDER: VisualTool[] = [
  'select',
  'addPoint',
  'curve',
  'grainline',
  'notch',
  'measure',
  'annotate',
  'rectangle',
  'line',
  'offset',
  'constrainedPoint',
  'perpendicular',
  'bisect',
  'compass',
  'dart',
]

interface VisualEditorContextValue {
  activeTool: VisualTool
  setActiveTool: (tool: VisualTool) => void
}

const VisualEditorContext = createContext<VisualEditorContextValue | null>(null)

export function VisualEditorProvider({ children }: { children: ReactNode }) {
  const [activeTool, setActiveTool] = useState<VisualTool>('select')
  return (
    <VisualEditorContext.Provider value={{ activeTool, setActiveTool }}>
      {children}
    </VisualEditorContext.Provider>
  )
}

export function useVisualEditor() {
  return useContext(VisualEditorContext)
}
