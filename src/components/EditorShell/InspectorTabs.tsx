import { useState } from 'react'
import { PropertiesPanelContent } from '../Panels/PropertiesPanelContent'
import { LayersPanelContent } from '../Panels/LayersPanelContent'
import { ValidationPanel } from '../ValidationPanel'
import { useVisualValidation } from '../../hooks/useVisualValidation'
import { useInspectorSlots } from '../../context/InspectorSlotsContext'

const TABS = [
  { id: 'properties', label: 'Properties' },
  { id: 'piece', label: 'Piece' },
  { id: 'pieces', label: 'Pieces' },
  { id: 'validation', label: 'Validation' },
] as const

export function InspectorTabs() {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['id']>('properties')
  const validationResult = useVisualValidation()
  const { setPieceSlot } = useInspectorSlots()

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
        {/*
          Tab panels stay mounted (hidden via the `hidden` attribute, not removed from the
          tree) rather than conditionally rendered: the "piece" panel's ref is a portal
          target VisualView renders into (InspectorSlotsContext), and that target must stay
          stable across tab switches instead of unmounting/remounting.
        */}
        <div
          id="inspector-panel-properties"
          role="tabpanel"
          aria-labelledby="inspector-tab-properties"
          hidden={activeTab !== 'properties'}
        >
          <PropertiesPanelContent />
        </div>
        <div
          id="inspector-panel-piece"
          role="tabpanel"
          aria-labelledby="inspector-tab-piece"
          hidden={activeTab !== 'piece'}
          ref={setPieceSlot}
        />
        <div
          id="inspector-panel-pieces"
          role="tabpanel"
          aria-labelledby="inspector-tab-pieces"
          hidden={activeTab !== 'pieces'}
        >
          <LayersPanelContent />
        </div>
        <div
          id="inspector-panel-validation"
          role="tabpanel"
          aria-labelledby="inspector-tab-validation"
          hidden={activeTab !== 'validation'}
        >
          <ValidationPanel result={validationResult} />
        </div>
      </div>
    </div>
  )
}
