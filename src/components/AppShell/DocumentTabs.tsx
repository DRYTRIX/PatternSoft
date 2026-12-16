import { useState } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import type { OpenDocument } from '../../context/AppLayoutContext'
import { useSave } from '../../context/SaveContext'
import { ConfirmDialog } from '../ConfirmDialog'
import { t, tName } from '../../i18n'

/** Shown only where it adds information — a pattern tab is just its name. */
const DOC_TYPE_LABELS: Record<string, string> = {
  formula: t('Formula'),
  generator: t('Shape'),
}

function TabIcon({ type }: { type: OpenDocument['type'] }) {
  const common = { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  if (type === 'repository')
    return (
      <svg {...common}>
        <path d="M2.5 7.2 8 2.8l5.5 4.4V13a.5.5 0 0 1-.5.5H9.5V10h-3v3.5H3a.5.5 0 0 1-.5-.5z" />
      </svg>
    )
  if (type === 'settings')
    return (
      <svg {...common}>
        <circle cx="8" cy="8" r="2.2" />
        <path d="M8 1.8v1.6M8 12.6v1.6M14.2 8h-1.6M3.4 8H1.8M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1M12.4 12.4l-1.1-1.1M4.7 4.7 3.6 3.6" />
      </svg>
    )
  if (type === 'measurementManager')
    return (
      <svg {...common}>
        <rect x="1.5" y="5.5" width="13" height="5" rx="1" />
        <path d="M4 5.5v2M6.5 5.5v1.4M9 5.5v2M11.5 5.5v1.4" />
      </svg>
    )
  return (
    <svg {...common}>
      <path d="M4 2.5h5.5l2.5 2.5v8.5H4z" />
      <path d="M6 8.5h4M6 11h3" />
    </svg>
  )
}

function Tab({ doc, isActive, unsaved, onSelect, onClose }: {
  doc: OpenDocument
  isActive: boolean
  unsaved: boolean
  onSelect: () => void
  onClose: () => void
}) {
  const canClose = doc.id !== 'repository' && doc.id !== 'settings'
  // Skip the type suffix when the name already says it ("Make a shape").
  const typeLabel = doc.type === 'generator' && doc.name.startsWith('Make a shape') ? undefined : DOC_TYPE_LABELS[doc.type]
  // Built-in tab names ("Home", "Untitled 2") are kept in English and shown in the language.
  const name = tName(doc.name)

  return (
    <div
      role="tab"
      tabIndex={0}
      aria-selected={isActive}
      title={typeLabel ? `${name} (${typeLabel})` : name}
      className="flex items-center rounded-t-[var(--panel-radius)] cursor-pointer min-w-0 max-w-[220px] focus-outline"
      style={{
        gap: 'var(--space-2)',
        height: 'var(--space-7)',
        paddingLeft: 'var(--space-3)',
        paddingRight: 'var(--space-3)',
        background: isActive ? 'var(--color-panel)' : 'transparent',
        borderTop: `var(--border-width) solid ${isActive ? 'var(--color-border-subtle)' : 'transparent'}`,
        borderLeft: `var(--border-width) solid ${isActive ? 'var(--color-border-subtle)' : 'transparent'}`,
        borderRight: `var(--border-width) solid ${isActive ? 'var(--color-border-subtle)' : 'transparent'}`,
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
      <span className="shrink-0 inline-flex" style={{ color: isActive ? 'var(--color-accent)' : 'inherit' }}>
        <TabIcon type={doc.type} />
      </span>
      <span className="text-small truncate flex-1 min-w-0">{name}</span>
      {unsaved && (
        <span
          className="shrink-0 rounded-full"
          style={{ width: 7, height: 7, background: 'var(--color-accent)' }}
          title={t('Not saved yet')}
          aria-label={t('not saved yet')}
        />
      )}
      {typeLabel && (
        <span className="text-xs shrink-0 opacity-70" style={{ color: 'inherit' }} aria-hidden>
          {typeLabel}
        </span>
      )}
      {canClose && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
          className="shrink-0 flex items-center justify-center rounded hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-outline"
          style={{ width: 'var(--space-5)', height: 'var(--space-5)', color: 'var(--color-text-muted)' }}
          aria-label={t('Close {0}', doc.name)}
        >
          ×
        </button>
      )}
    </div>
  )
}

function isPatternTab(doc: OpenDocument): boolean {
  return doc.type === 'visual' || doc.type === 'formula' || doc.type === 'layout' || doc.type === 'generator'
}

export function DocumentTabs() {
  const { documents, activeId, setActiveDocument, closeDocument } = useAppLayout()
  const { dirty, requestSave } = useSave()
  const [pendingCloseId, setPendingCloseId] = useState<string | null>(null)

  const handleRequestClose = (id: string) => {
    // The active tab's state is live (SaveContext); a background tab carries its own flag. Show
    // a background tab first so "Save and close" saves the right pattern.
    if (id === activeId ? dirty : documents.find((d) => d.id === id)?.dirty) {
      if (id !== activeId) setActiveDocument(id)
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
          unsaved={doc.id === activeId ? dirty && isPatternTab(doc) : Boolean(doc.dirty)}
          onSelect={() => setActiveDocument(doc.id)}
          onClose={() => handleRequestClose(doc.id)}
        />
      ))}
      <ConfirmDialog
        open={pendingCloseId !== null}
        title={t('Unsaved changes')}
        message={t('This document has unsaved changes. Closing it now will discard them.')}
        confirmLabel={t('Close without saving')}
        secondaryConfirmLabel={t('Save and close')}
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
