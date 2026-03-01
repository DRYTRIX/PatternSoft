import { useAppLayout } from '../../context/AppLayoutContext'
import type { OpenDocument } from '../../context/AppLayoutContext'

const DOC_TYPE_LABELS: Record<string, string> = {
  repository: 'Repository',
  settings: 'Settings',
  parametric: 'Parametric',
  visual: 'Visual',
  formula: 'Formula',
  layout: 'Layout',
  generator: 'Generator',
}

function Tab({ doc, isActive, onSelect, onClose }: {
  doc: OpenDocument
  isActive: boolean
  onSelect: () => void
  onClose: () => void
}) {
  const canClose = doc.id !== 'repository' && doc.id !== 'settings'
  const typeLabel = DOC_TYPE_LABELS[doc.type] ?? doc.type

  return (
    <div
      role="tab"
      tabIndex={0}
      aria-selected={isActive}
      title={`${doc.name} (${typeLabel})`}
      className="flex items-center gap-2 h-9 px-3 rounded-t cursor-pointer border border-b-0 min-w-0 max-w-[200px] focus-outline"
      style={{
        background: isActive ? 'var(--color-panel)' : 'transparent',
        borderColor: isActive ? 'var(--color-border-subtle)' : 'transparent',
        borderBottom: isActive ? '2px solid var(--color-accent)' : '2px solid transparent',
        color: isActive ? 'var(--color-text)' : 'var(--color-text-muted)',
      }}
      onClick={onSelect}
      onMouseDown={(e) => {
        if (e.button === 1 && canClose) {
          e.preventDefault()
          onClose()
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
    >
      <img
        src="/patternsoft_icon_v5.svg"
        alt=""
        className="w-4 h-4 shrink-0 opacity-70"
      />
      <span className="text-small truncate flex-1 min-w-0">{doc.name}</span>
      <span className="text-xs shrink-0 opacity-70" style={{ color: 'inherit' }} aria-hidden>
        {typeLabel}
      </span>
      {canClose && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
          className="shrink-0 w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 text-[var(--color-text-muted)] focus-outline"
          aria-label={`Close ${doc.name}`}
        >
          ×
        </button>
      )}
    </div>
  )
}

export function DocumentTabs() {
  const { documents, activeId, setActiveDocument, closeDocument } = useAppLayout()

  return (
    <div
      className="flex items-end gap-0.5 px-2 border-b shrink-0 min-h-9"
      style={{
        background: 'var(--color-app-bg)',
        borderColor: 'var(--color-border-subtle)',
      }}
    >
      {documents.map((doc) => (
        <Tab
          key={doc.id}
          doc={doc}
          isActive={doc.id === activeId}
          onSelect={() => setActiveDocument(doc.id)}
          onClose={() => closeDocument(doc.id)}
        />
      ))}
    </div>
  )
}
