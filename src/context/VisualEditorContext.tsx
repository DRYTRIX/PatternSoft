import { createContext, useContext, useState, type ReactNode } from 'react'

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
  select: 'Select',
  addPoint: 'Add point',
  curve: 'Curve',
  grainline: 'Grainline',
  notch: 'Notch',
  measure: 'Measure',
  annotate: 'Note',
  rectangle: 'Rectangle',
  line: 'Line',
  offset: 'Seam allowance',
  constrainedPoint: 'Point at distance',
  perpendicular: 'Perpendicular',
  bisect: 'Bisect angle',
  compass: 'Compass',
  dart: 'Dart',
}

/** One-line "what does this do" for tooltips, written for a sewist rather than a CAD user. */
export const VISUAL_TOOL_HINTS: Record<VisualTool, string> = {
  select: 'Click a piece, point or edge to select it; drag to move.',
  addPoint: 'Click an edge to add a point on it, or click empty space to start a new piece.',
  curve: 'Click an edge to curve it, then drag the handles to shape it.',
  grainline: 'Drag to set the grain direction — it lines up with the fabric selvedge.',
  notch: 'Click an edge to mark where it matches the seam it joins.',
  measure: 'Click two points to measure between them.',
  annotate: 'Click to place a text note on the pattern.',
  rectangle: 'Drag to draw a rectangle — waistbands, ties, patch pockets.',
  line: 'Drag to draw a straight line. Type a length while drawing for precision.',
  offset: 'Set seam allowance for the whole piece, or click one edge to change just that edge.',
  constrainedPoint: 'Place a point at an exact distance and angle from another point.',
  perpendicular: 'Select an edge first, then draw a line at a right angle to it.',
  bisect: 'Select a corner to split its angle in half.',
  compass: 'Click a centre point and enter a radius.',
  dart: 'Click an edge where the dart opens, then enter its width and length.',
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
