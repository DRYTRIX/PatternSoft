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
import { ToolButton } from '../AppShell/ToolButton'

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

export function ToolRail() {
  const editor = useVisualEditor()
  if (!editor) return null

  const { activeTool, setActiveTool } = editor

  return (
    <div
      className="flex flex-col shrink-0 border-r border-[var(--color-border-subtle)] bg-[var(--color-panel)]"
      style={{
        width: 'var(--tool-rail-width-expanded)',
        minWidth: 'var(--tool-rail-width-expanded)',
        padding: 'var(--space-2)',
        gap: 'var(--space-1)',
      }}
      role="toolbar"
      aria-label="Draft tools"
    >
      {VISUAL_TOOLS_ORDER.map((tool) => {
        const Icon = TOOL_ICONS[tool]
        const shortcut = TOOL_SHORTCUTS[tool]
        const isActive = activeTool === tool
        return (
          <ToolButton
            key={tool}
            icon={Icon ? <Icon /> : null}
            label={VISUAL_TOOL_LABELS[tool]}
            shortcut={shortcut}
            pressed={isActive}
            onClick={() => setActiveTool(tool)}
            variant="vertical"
          />
        )
      })}
    </div>
  )
}
