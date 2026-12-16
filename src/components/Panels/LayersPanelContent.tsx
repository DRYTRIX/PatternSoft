import { useVisualActions } from '../../context/VisualActionsContext'
import { useVisualSelection } from '../../context/VisualSelectionContext'
import { t, tName } from '../../i18n'

export function LayersPanelContent() {
  const { actions } = useVisualActions()
  const { selection } = useVisualSelection()
  const pieces = actions?.pieces ?? []

  if (pieces.length === 0) {
    return (
      <p className="text-[var(--text-sm)] text-[var(--color-text-muted)]">
        {t('No pieces. Add points or import an SVG in the visual editor.')}
      </p>
    )
  }

  return (
    <ul className="space-y-1" role="list">
      {pieces.map((p) => {
        const isSelected = selection.piece?.id === p.id
        return (
          <li key={p.id}>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-[var(--text-sm)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus-ring)]"
              style={{
                background: isSelected ? 'var(--color-accent-subtle)' : 'transparent',
                color: isSelected ? 'var(--color-accent)' : 'var(--color-text)',
              }}
              onClick={() => actions?.focusPiece(p.id)}
            >
              {p.name ? tName(p.name) : t('Piece {0}', p.id.slice(0, 8))}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
