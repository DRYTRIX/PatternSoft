import type { ReactElement } from 'react'
import {
  useVisualEditor,
  VISUAL_TOOL_LABELS,
  type VisualTool,
} from '../../context/VisualEditorContext'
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

/** Tool groups, matching the "Draft Bench" mockup's ribbon — same 15 tools as the old vertical
 *  ToolRail (VISUAL_TOOLS_ORDER), just clustered by function instead of one long list. */
const TOOL_GROUPS: { label: string; tools: VisualTool[] }[] = [
  { label: 'Select', tools: ['select'] },
  { label: 'Draw', tools: ['addPoint', 'curve', 'rectangle', 'line'] },
  { label: 'Detail', tools: ['grainline', 'notch', 'offset'] },
  { label: 'Measure', tools: ['measure', 'annotate'] },
  {
    label: 'Constrained',
    tools: ['constrainedPoint', 'perpendicular', 'bisect', 'compass', 'dart'],
  },
]

/**
 * Ribbon — horizontal, grouped tool strip for the editor shell (replaces the old vertical
 * ToolRail). Same tool set and the same VisualEditorContext wiring; only the layout changed.
 */
export function Ribbon() {
  const editor = useVisualEditor()
  if (!editor) return null

  const { activeTool, setActiveTool } = editor

  return (
    <div
      className="flex items-center shrink-0 overflow-x-auto border-b border-[var(--color-border-subtle)] bg-[var(--color-panel)]"
      style={{
        padding: 'var(--space-2) var(--space-3)',
        gap: 'var(--space-4)',
      }}
      role="toolbar"
      aria-label="Draft tools"
    >
      {TOOL_GROUPS.map((group, i) => (
        <div
          key={group.label}
          className="flex items-center shrink-0"
          style={{
            gap: 'var(--space-1)',
            paddingRight: 'var(--space-4)',
            borderRight:
              i < TOOL_GROUPS.length - 1
                ? '1px solid var(--color-border-subtle)'
                : undefined,
          }}
          role="group"
          aria-label={group.label}
        >
          {group.tools.map((tool) => {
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
                variant="horizontal"
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}
