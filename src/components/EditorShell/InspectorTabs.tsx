import { useState } from 'react'
import { PropertiesPanelContent } from '../Panels/PropertiesPanelContent'
import { LayersPanelContent } from '../Panels/LayersPanelContent'
import { ValidationPanel } from '../ValidationPanel'
import { useAppLayout } from '../../context/AppLayoutContext'
import { validateForProduction } from '../../services/validation'
import type { PatternPiece, GradingTable } from '../../types/visual'

const TABS = [
  { id: 'properties', label: 'Properties' },
  { id: 'layers', label: 'Layers' },
  { id: 'validation', label: 'Validation' },
] as const

export function InspectorTabs() {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['id']>('properties')
  const { activeDocument } = useAppLayout()
  const pattern = activeDocument?.pattern ?? null
  const isVisual = activeDocument?.type === 'visual'
  const validationResult =
    isVisual && pattern?.visual
      ? validateForProduction(
          (pattern.visual as { pieces?: PatternPiece[] }).pieces ?? [],
          (pattern.visual as { grading?: GradingTable }).grading ?? { sizes: [], baseSize: '', deltas: {}, rules: [] }
        )
      : null

  return (
    <div
      className="flex flex-col shrink-0 overflow-hidden bg-[var(--color-panel)] border-l border-[var(--color-border-subtle)]"
      style={{
        width: 'var(--panel-width)',
        minWidth: 'var(--panel-width)',
        maxWidth: 'var(--panel-width-max)',
      }}
    >
      <div
        className="flex shrink-0 border-b border-[var(--color-border-subtle)]"
        role="tablist"
        aria-label="Inspector tabs"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`inspector-panel-${tab.id}`}
            id={`inspector-tab-${tab.id}`}
            className="flex-1 px-3 py-2 text-[var(--text-sm)] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)] focus-visible:outline-offset-[-2px]"
            style={{
              height: 'var(--inspector-tab-height)',
              color: activeTab === tab.id ? 'var(--color-accent)' : 'var(--color-text-muted)',
              borderBottom:
                activeTab === tab.id
                  ? '2px solid var(--color-accent)'
                  : '2px solid transparent',
            }}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto min-h-0" style={{ padding: 'var(--panel-padding)' }}>
        {activeTab === 'properties' && (
          <div
            id="inspector-panel-properties"
            role="tabpanel"
            aria-labelledby="inspector-tab-properties"
          >
            <PropertiesPanelContent />
          </div>
        )}
        {activeTab === 'layers' && (
          <div
            id="inspector-panel-layers"
            role="tabpanel"
            aria-labelledby="inspector-tab-layers"
          >
            <LayersPanelContent />
          </div>
        )}
        {activeTab === 'validation' && (
          <div
            id="inspector-panel-validation"
            role="tabpanel"
            aria-labelledby="inspector-tab-validation"
          >
            <ValidationPanel result={validationResult} />
          </div>
        )}
      </div>
    </div>
  )
}
