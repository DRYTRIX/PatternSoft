import { useState } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import type { OpenDocument } from '../../context/AppLayoutContext'
import { useSave } from '../../context/SaveContext'
import { ConfirmDialog } from '../ConfirmDialog'

const DOC_TYPE_LABELS: Record<string, string> = {
  repository: 'Repository',
  settings: 'Settings',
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
      className="flex items-center rounded-t-[var(--panel-radius)] cursor-pointer border border-b-0 min-w-0 max-w-[200px] focus-outline"
      style={{
        gap: 'var(--space-2)',
        height: 'var(--space-7)',
        paddingLeft: 'var(--space-3)',
        paddingRight: 'var(--space-3)',
        background: isActive ? 'var(--color-panel)' : 'transparent',
        borderColor: isActive ? 'var(--color-border-subtle)' : 'transparent',
        borderBottom: isActive ? '2px solid var(--color-accent)' : '2px solid transparent',
        borderWidth: 'var(--border-width)',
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
          className="shrink-0 flex items-center justify-center rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-outline"
          style={{ width: 'var(--space-5)', height: 'var(--space-5)', color: 'var(--color-text-muted)' }}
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
  const { dirty, requestSave } = useSave()
  const [pendingCloseId, setPendingCloseId] = useState<string | null>(null)

  const handleRequestClose = (id: string) => {
    // Dirty is only tracked for the currently active document (SaveContext resets it on
    // active-document change) — closing a different, background tab can't be checked here,
    // so only the active tab's close is guarded.
    if (id === activeId && dirty) {
      setPendingCloseId(id)
      return
    }
    closeDocument(id)
  }

  return (
    <div
      className="flex items-end border-b shrink-0"
      style={{
        gap: 'var(--space-1)',
        paddingLeft: 'var(--space-2)',
        paddingRight: 'var(--space-2)',
        minHeight: 'var(--space-7)',
        background: 'var(--color-app-bg)',
        borderColor: 'var(--color-border-subtle)',
        borderWidth: 'var(--border-width)',
      }}
    >
      {documents.map((doc) => (
        <Tab
          key={doc.id}
          doc={doc}
          isActive={doc.id === activeId}
          onSelect={() => setActiveDocument(doc.id)}
          onClose={() => handleRequestClose(doc.id)}
        />
      ))}
      <ConfirmDialog
        open={pendingCloseId !== null}
        title="Unsaved changes"
        message="This document has unsaved changes. Closing it now will discard them."
        confirmLabel="Close without saving"
        secondaryConfirmLabel="Save and close"
        variant="destructive"
        icon="warning"
        onSecondaryConfirm={async () => {
          const id = pendingCloseId
          if (!id) return
          const result = await requestSave()
          if (result !== undefined) closeDocument(id)
        }}
        onConfirm={() => {
          if (pendingCloseId) closeDocument(pendingCloseId)
        }}
        onCancel={() => setPendingCloseId(null)}
      />
    </div>
  )
}
