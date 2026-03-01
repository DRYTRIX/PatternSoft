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
  annotate: 'Annotate',
  rectangle: 'Rectangle',
  line: 'Line',
  offset: 'Offset (SA)',
  constrainedPoint: 'Dist+Angle',
  perpendicular: 'Perp',
  bisect: 'Bisect',
  compass: 'Compass',
  dart: 'Dart',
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
