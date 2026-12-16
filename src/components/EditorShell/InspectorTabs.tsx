import { useState } from 'react'
import { PropertiesPanelContent } from '../Panels/PropertiesPanelContent'
import { ValidationPanel } from '../ValidationPanel'
import { SeamFitSummary } from '../SeamFitSummary'
import { useSettings } from '../../context/SettingsContext'
import { useVisualValidation } from '../../hooks/useVisualValidation'
import { useInspectorSlots } from '../../context/InspectorSlotsContext'
import { useVisualActions } from '../../context/VisualActionsContext'
import { t } from '../../i18n'

const TABS = [
  { id: 'properties', label: t('Piece') },
  { id: 'validation', label: t('Check') },
  { id: 'piece', label: t('Advanced') },
] as const
type TabId = (typeof TABS)[number]['id']

export function InspectorTabs() {
  const [activeTab, setActiveTab] = useState<TabId>('properties')
  const validationResult = useVisualValidation()
  const { setPieceSlot } = useInspectorSlots()
  const { actions } = useVisualActions()
  const { settings } = useSettings()
  const issueCount = validationResult?.issues.length ?? 0

  return (
    <div
      className="editor-inspector-panel flex flex-col shrink-0 overflow-hidden bg-[var(--color-panel)] border-l border-[var(--color-border-subtle)]"
    >
      <div
        className="flex shrink-0 border-b border-[var(--color-border-subtle)]"
        style={{ padding: '0 var(--space-2)' }}
        role="tablist"
        aria-label={t('Inspector tabs')}
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-pressed={activeTab === tab.id}
            aria-controls={`inspector-panel-${tab.id}`}
            id={`inspector-tab-${tab.id}`}
            className="mode-tab inline-flex items-center"
            style={{ gap: 6 }}
            title={
              tab.id === 'piece'
                ? t('Layers, grading tables, annotations and other expert settings')
                : tab.id === 'validation'
                  ? t('Problems that would stop the pattern printing or sewing correctly')
                  : undefined
            }
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
            {tab.id === 'validation' && issueCount > 0 && (
              <span
                className="inline-grid place-items-center text-xs font-semibold"
                style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 999, background: 'var(--color-warning)', color: 'white' }}
                aria-label={t('{0} issues', issueCount)}
              >
                {issueCount}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto min-h-0" style={{ padding: 'var(--space-3)' }}>
        {/*
          Tab panels stay mounted (hidden via the `hidden` attribute, not removed from the
          tree) rather than conditionally rendered: the "piece" panel's ref is a portal
          target VisualView renders into (InspectorSlotsContext), and that target must stay
          stable across tab switches instead of unmounting/remounting.
        */}
        <div id="inspector-panel-properties" role="tabpanel" aria-labelledby="inspector-tab-properties" hidden={activeTab !== 'properties'}>
          <PropertiesPanelContent onShowCheck={() => setActiveTab('validation')} />
        </div>
        <div id="inspector-panel-validation" role="tabpanel" aria-labelledby="inspector-tab-validation" hidden={activeTab !== 'validation'}>
          <ValidationPanel
            result={validationResult}
            onJumpToIssue={
              actions?.focusPiece
                ? (issue) => {
                    if (issue.pieceId) {
                      actions.focusPiece(issue.pieceId, {
                        segmentIndex: issue.segmentIndex,
                        pointId: issue.targetId ?? undefined,
                      })
                    }
                  }
                : undefined
            }
          />
          {actions?.pieces && actions.grading && (
            <SeamFitSummary pieces={actions.pieces} grading={actions.grading} units={settings.units} />
          )}
        </div>
        <div
          id="inspector-panel-piece"
          role="tabpanel"
          aria-labelledby="inspector-tab-piece"
          hidden={activeTab !== 'piece'}
          ref={setPieceSlot}
        />
      </div>
    </div>
  )
}
