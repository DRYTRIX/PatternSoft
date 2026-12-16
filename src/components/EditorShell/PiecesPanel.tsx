import { openingSegment } from '../../services/opening'
import { useState } from 'react'
import { useVisualActions } from '../../context/VisualActionsContext'
import { useSettings } from '../../context/SettingsContext'
import { PatternPreview } from '../PatternPreview'
import { TimelinePanel } from './TimelinePanel'
import { getEffectiveSeamAllowance } from '../../services/visualEngine'
import { formatLengthForInput } from '../../utils/lengthInput'
import { cutText, pieceDisplayName } from '../../utils/pieceLabel'
import { t as tr } from '../../i18n'


function PieceList() {
  const { actions } = useVisualActions()
  const { settings } = useSettings()
  const pieces = actions?.pieces ?? []
  const activeId = actions?.piece?.id

  if (!pieces.length || pieces.every((p) => p.points.length === 0)) {
    return (
      <div className="text-small" style={{ color: 'var(--color-text-muted)', padding: 'var(--space-3)', lineHeight: 1.5 }}>
        {tr('No pieces yet. Pick')}{' '}<strong>{tr('Add point')}</strong>{' '}{tr('or')}{' '}<strong>{tr('Rectangle')}</strong>{' '}{tr('in the toolbar and click on the canvas to start drawing.')}
      </div>
    )
  }

  const unitSuffix = settings.units === 'in' ? '″' : ` ${settings.units}`
  const hidden = actions?.hiddenPieceIds ?? new Set<string>()
  return (
    <ul className="list-none m-0 flex flex-col" style={{ padding: 'var(--space-2)', gap: 'var(--space-1)' }}>
      {pieces.map((p, i) => {
        const active = p.id === activeId
        const isHidden = hidden.has(p.id)
        const sa = getEffectiveSeamAllowance(p).defaultMm
        const name = p.name?.trim() ? pieceDisplayName(p.name) : tr('Piece {0}', i + 1)
        return (
          <li key={p.id} className="group relative">
            <button
              type="button"
              onClick={() => actions?.focusPiece(p.id)}
              className="w-full flex items-center text-left focus-outline transition-colors"
              aria-current={active || undefined}
              style={{
                gap: 'var(--space-3)',
                padding: 'var(--space-2)',
                borderRadius: 'var(--input-radius)',
                background: active ? 'var(--color-accent-subtle)' : 'transparent',
                border: `1px solid ${active ? 'color-mix(in srgb, var(--color-accent) 40%, transparent)' : 'transparent'}`,
                opacity: isHidden ? 0.5 : 1,
              }}
            >
              <span
                className="shrink-0 paper-grid"
                style={{ width: 44, height: 44, borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border-subtle)' }}
              >
                <PatternPreview pieces={[p]} detailed={false} style={{ width: '100%', height: '100%' }} label="" />
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className="block text-small font-medium truncate"
                  style={{ color: 'var(--color-text)' }}
                >
                  {name}
                </span>
                <span className="block text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
                  {isHidden ? tr('Hidden') : cutText(p)}
                  {!isHidden && (sa > 0 ? tr(' · SA {0}', `${formatLengthForInput(sa, settings.units)}${unitSuffix}`) : tr(' · no SA'))}
                </span>
              </span>
            </button>
            <div
              className={`absolute z-10 right-1 top-1/2 -translate-y-1/2 flex items-center ${isHidden ? '' : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto has-[details[open]]:opacity-100 has-[details[open]]:pointer-events-auto'}`}
              style={{
                gap: 2,
                paddingLeft: 16,
                borderRadius: 'var(--input-radius)',
                background: `linear-gradient(to right, transparent, ${active ? 'var(--color-accent-subtle)' : 'var(--color-panel)'} 14px)`,
              }}
            >
              <button
                type="button"
                className="icon-btn"
                title={isHidden ? tr('Show {0}', name) : tr('Hide {0}', name)}
                aria-label={isHidden ? tr('Show {0}', name) : tr('Hide {0}', name)}
                aria-pressed={isHidden}
                onClick={() => actions?.togglePieceVisible(p.id)}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden>
                  <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
                  {isHidden ? <path d="M2.5 13.5l11-11" /> : <circle cx="8" cy="8" r="2" />}
                </svg>
              </button>
              <details className="relative">
                <summary className="icon-btn list-none" title={tr('Piece actions')} aria-label={tr('Actions for {0}', name)}>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                    <circle cx="3" cy="8" r="1.3" />
                    <circle cx="8" cy="8" r="1.3" />
                    <circle cx="13" cy="8" r="1.3" />
                  </svg>
                </summary>
                <div className="absolute right-0 top-full z-50 mt-1 w-44 panel-chrome dropdown-menu" role="menu">
                  <button type="button" role="menuitem" className="menu-item" onClick={() => actions?.duplicatePiece(p.id)}>
                    {tr('Duplicate')}
                  </button>
                  <button type="button" role="menuitem" className="menu-item" onClick={() => actions?.duplicatePiece(p.id, { mirror: true })}>
                    {tr('Mirror copy')}
                  </button>
                  <button type="button" role="menuitem" className="menu-item" onClick={() => actions?.requestFacing(p.id)}>
                    {tr('Make a facing…')}
                  </button>
                  {openingSegment(p) != null && (
                    <button type="button" role="menuitem" className="menu-item" onClick={() => actions?.requestOpening(p.id)}>
                      {tr('Buttons or zip…')}
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    style={{ color: 'var(--color-error)' }}
                    onClick={() => actions?.requestRemovePiece(p.id)}
                  >
                    {tr('Delete…')}
                  </button>
                </div>
              </details>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Left editor panel: the pattern's pieces (what a sewist thinks in), plus — in expert mode —
 * the parametric feature timeline.
 */
export function PiecesPanel() {
  const { settings } = useSettings()
  const [tab, setTab] = useState<'pieces' | 'timeline'>('pieces')
  const { actions } = useVisualActions()
  const showTimeline = settings.expertMode
  const active = showTimeline ? tab : 'pieces'

  return (
    <div
      className="editor-pieces-panel flex flex-col shrink-0 overflow-hidden border-r border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
    >
      <div
        className="flex items-center shrink-0 border-b border-[var(--color-border-subtle)]"
        style={{ padding: '0 var(--space-2)', minHeight: 36 }}
        role={showTimeline ? 'tablist' : undefined}
      >
        {showTimeline ? (
          (['pieces', 'timeline'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={active === t}
              aria-pressed={active === t}
              className="mode-tab"
              style={{ height: 36 }}
              onClick={() => setTab(t)}
            >
              {t === 'pieces' ? tr('Pieces') : tr('Timeline')}
            </button>
          ))
        ) : (
          <span className="section-label" style={{ padding: '0 var(--space-2)' }}>
            {tr('Pieces')}
          </span>
        )}
        <span className="flex-1" />
        {active === 'pieces' && actions && (
          <button
            type="button"
            className="icon-btn"
            style={{ width: 'auto', padding: '0 8px', gap: 4 }}
            title={tr('Add a piece: a waistband, binding, pocket… or draw your own')}
            onClick={() => actions.requestAddPiece()}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
              <path d="M6 2v8M2 6h8" />
            </svg>
            <span className="text-small">{tr('New')}</span>
          </button>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {active === 'pieces' ? <PieceList /> : <TimelinePanel embedded />}
      </div>
    </div>
  )
}
