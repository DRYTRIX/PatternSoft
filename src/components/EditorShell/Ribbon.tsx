import { useRef, useState, type ReactElement } from 'react'
import {
  useVisualEditor,
  VISUAL_TOOL_HINTS,
  VISUAL_TOOL_LABELS,
  type VisualTool,
} from '../../context/VisualEditorContext'
import { useInspectorSlots } from '../../context/InspectorSlotsContext'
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
import { t } from '../../i18n'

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

export const TOOL_SHORTCUTS: Partial<Record<VisualTool, string>> = {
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

/** Grouped the way a sewist works: draw the shape, mark it up, check it. Precision drafting
 *  aids (rarely needed when starting from a drafted block) live under "More". */
const TOOL_GROUPS: { label: string; tools: VisualTool[] }[] = [
  { label: t('Select'), tools: ['select'] },
  { label: t('Draw'), tools: ['addPoint', 'curve', 'line', 'rectangle'] },
  { label: t('Mark'), tools: ['grainline', 'notch', 'dart', 'offset'] },
  { label: t('Check'), tools: ['measure', 'annotate'] },
]
const MORE_TOOLS: VisualTool[] = ['constrainedPoint', 'perpendicular', 'bisect', 'compass']

function tooltip(tool: VisualTool): string {
  const key = TOOL_SHORTCUTS[tool]
  return `${VISUAL_TOOL_LABELS[tool]}${key ? ` (${key})` : ''} — ${VISUAL_TOOL_HINTS[tool]}`
}

/**
 * Ribbon — horizontal, grouped tool strip for the editor shell. Labels collapse to icons on
 * narrow windows (see .ribbon CSS); every tool keeps a descriptive tooltip.
 */
export function Ribbon() {
  const editor = useVisualEditor()
  const { canvasViewMode } = useInspectorSlots()
  const moreRef = useRef<HTMLDetailsElement>(null)
  // The ribbon scrolls sideways, which clips anything hanging below it: the menu is positioned
  // against the window instead, under the button.
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null)

  if (!editor) return null
  // Layout mode arranges whole pieces — drawing tools don't apply there.
  if (canvasViewMode === 'layout') return null

  const { activeTool, setActiveTool } = editor
  const moreActive = MORE_TOOLS.includes(activeTool)

  return (
    <div
      className="ribbon flex items-center shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-panel)]"
      style={{ padding: 'var(--space-1) var(--space-3)', gap: 'var(--space-3)' }}
      role="toolbar"
      aria-label={t('Pattern tools')}
    >
      {TOOL_GROUPS.map((group) => (
        <div
          key={group.label}
          className="ribbon-group flex items-center shrink-0"
          role="group"
          aria-label={group.label}
        >
          <div className="flex items-center" style={{ gap: 2 }}>
            {group.tools.map((tool) => {
              const Icon = TOOL_ICONS[tool]
              return (
                <ToolButton
                  key={tool}
                  icon={<Icon />}
                  label={VISUAL_TOOL_LABELS[tool]}
                  title={tooltip(tool)}
                  pressed={activeTool === tool}
                  onClick={() => setActiveTool(tool)}
                  variant="horizontal"
                />
              )
            })}
          </div>
        </div>
      ))}
      <details
        ref={moreRef}
        className="relative shrink-0"
        onToggle={(e) => {
          const d = e.currentTarget
          if (!d.open) return setMenuPos(null)
          const r = d.querySelector('summary')!.getBoundingClientRect()
          setMenuPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - 308)), top: r.bottom + 4 })
        }}
      >
        <summary
          className="btn-tool btn-tool-horizontal list-none focus-outline"
          aria-pressed={moreActive}
          title={t('More drafting tools')}
        >
          <span className="ribbon-more-label">{moreActive ? VISUAL_TOOL_LABELS[activeTool] : t('More')}</span>
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </summary>
        <div
          className="z-50 panel-chrome dropdown-menu"
          role="menu"
          style={{ position: 'fixed', width: 300, left: menuPos?.left ?? 0, top: menuPos?.top ?? 0, visibility: menuPos ? 'visible' : 'hidden' }}
        >
          {MORE_TOOLS.map((tool) => {
            const Icon = TOOL_ICONS[tool]
            return (
              <button
                key={tool}
                type="button"
                role="menuitemradio"
                aria-checked={activeTool === tool}
                className="menu-item flex items-start"
                style={{ display: 'flex', gap: 'var(--space-2)', padding: '8px 10px', textAlign: 'left', width: '100%' }}
                onClick={() => {
                  setActiveTool(tool)
                  if (moreRef.current) moreRef.current.open = false
                }}
              >
                <span className="btn-tool-icon shrink-0" aria-hidden style={{ marginTop: 2, color: activeTool === tool ? 'var(--color-accent)' : undefined }}>
                  <Icon />
                </span>
                <span>
                  <span className="block font-medium">
                    {VISUAL_TOOL_LABELS[tool]}
                    {TOOL_SHORTCUTS[tool] && (
                      <kbd className="kbd" style={{ marginLeft: 6 }}>
                        {TOOL_SHORTCUTS[tool]}
                      </kbd>
                    )}
                  </span>
                  <span className="block text-xs" style={{ color: 'var(--color-text-muted)', whiteSpace: 'normal' }}>
                    {VISUAL_TOOL_HINTS[tool]}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </details>
    </div>
  )
}
