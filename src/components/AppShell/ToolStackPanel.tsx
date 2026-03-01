import type { ReactElement } from 'react'
import { useVisualEditor, VISUAL_TOOL_LABELS, VISUAL_TOOLS_ORDER, type VisualTool } from '../../context/VisualEditorContext'
import {
  IconSelect,
  IconAddPoint,
  IconCurve,
  IconGrainline,
  IconNotch,
  IconMeasure,
  IconAnnotate,
  IconRectangle,
  IconLine,
  IconOffset,
  IconConstrained,
  IconPerpendicular,
  IconBisect,
  IconCompass,
  IconDart,
} from '../Icons/ToolIcons'

const TOOL_ICONS: Record<VisualTool, () => ReactElement> = {
  select: IconSelect,
  addPoint: IconAddPoint,
  curve: IconCurve,
  grainline: IconGrainline,
  notch: IconNotch,
  measure: IconMeasure,
  annotate: IconAnnotate,
  rectangle: IconRectangle,
  line: IconLine,
  offset: IconOffset,
  constrainedPoint: IconConstrained,
  perpendicular: IconPerpendicular,
  bisect: IconBisect,
  compass: IconCompass,
  dart: IconDart,
}

const TOOL_SHORTCUTS: Partial<Record<VisualTool, string>> = {
  select: 'V',
  addPoint: 'A',
  curve: 'C',
  grainline: 'G',
  notch: 'N',
  measure: 'M',
  annotate: 'T',
  rectangle: 'R',
  line: 'L',
  offset: 'O',
  constrainedPoint: 'D',
}

export function ToolStackPanel() {
  const editor = useVisualEditor()
  if (!editor) return null

  const { activeTool, setActiveTool } = editor

  return (
    <div className="flex flex-col gap-1" role="toolbar" aria-label="Draft tools">
      {VISUAL_TOOLS_ORDER.map((tool) => {
        const Icon = TOOL_ICONS[tool]
        const shortcut = TOOL_SHORTCUTS[tool]
        const isActive = activeTool === tool
        return (
          <button
            key={tool}
            type="button"
            onClick={() => setActiveTool(tool)}
            className="flex items-center gap-2 w-full px-3 py-2 rounded text-left text-small font-medium transition-colors focus-outline"
            style={{
              background: isActive ? 'var(--color-accent-subtle)' : 'transparent',
              color: isActive ? 'var(--color-accent)' : 'var(--color-text)',
            }}
            aria-pressed={isActive}
            title={shortcut ? `${VISUAL_TOOL_LABELS[tool]} (${shortcut})` : VISUAL_TOOL_LABELS[tool]}
          >
            <span className="shrink-0 flex items-center justify-center w-6 h-6" style={{ color: 'inherit' }}>
              {Icon && <Icon />}
            </span>
            <span className="truncate">{VISUAL_TOOL_LABELS[tool]}</span>
          </button>
        )
      })}
    </div>
  )
}
