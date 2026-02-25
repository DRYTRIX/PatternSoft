import { useAppLayout } from '../../context/AppLayoutContext'
import { useSave } from '../../context/SaveContext'
import { useCallback, useEffect, useRef, useState } from 'react'
import { TemplatePickerModal } from '../TemplatePickerModal'
import { loadTemplateSvg, type TemplateManifestEntry } from '../../services/templateLibrary'
import { svgStringToPieces } from '../../services/svgImport'
import { createEmptyGrading } from '../../services/visualDefaults'
import type { PatternRecord } from '../../services/repository'
import { isTauri, readProjectFile, writeProjectFile } from '../../services/repository'
import { useStatusBarActions } from '../../context/StatusBarContext'
import { exportPatternBundle, importPatternBundle } from '../../services/bundle'
import { tauriReadBinaryFile, tauriWriteBinaryFile } from '../../services/tauriBinary'

export function QuickAccessBar() {
  const { leftPanelOpen, rightPanelOpen, toggleLeftPanel, toggleRightPanel, setLeftPanelOpen, setActiveDocument, newDocument, openDocument, updateDocument, activeDocument } = useAppLayout()
  const { requestSave, canSave, saving, dirty } = useSave()
  const { setMessage } = useStatusBarActions()
  const newMenuRef = useRef<HTMLDetailsElement | null>(null)
  const openMenuRef = useRef<HTMLDetailsElement | null>(null)
  const openFileRef = useRef<HTMLInputElement | null>(null)
  const openBundleRef = useRef<HTMLInputElement | null>(null)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  const createId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

  const safeFilename = (name: string) => {
    const base = (name || 'pattern').trim() || 'pattern'
    const invalid = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*'])
    let out = ''
    for (const ch of base) {
      const code = ch.codePointAt(0) ?? 0
      out += code < 32 || invalid.has(ch) ? '_' : ch
    }
    return out.trim().slice(0, 80) || 'pattern'
  }

  const downloadTextFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleSaveAsFile = async () => {
    if (!canSave) {
      setMessage('Nothing to save — open a pattern first.', 2500)
      return
    }
    const result = await requestSave()
    const record = result?.record ?? activeDocument?.pattern ?? null
    if (!record) {
      setMessage('Save failed — no pattern data available.', 3000)
      return
    }
    const project = { version: 1 as const, record }
    const content = JSON.stringify(project, null, 2)
    try {
      if (isTauri()) {
        const { save } = await import('@tauri-apps/plugin-dialog')
        const path = await save({
          filters: [{ name: 'PatternSoft project', extensions: ['patternsoft.json', 'json'] }],
          defaultPath: `${safeFilename(record.name)}.patternsoft.json`,
        })
        if (path) {
          await writeProjectFile(path, content)
          if (activeDocument?.id === record.id) {
            updateDocument(record.id, { pattern: { ...record, projectPath: path } })
          }
          setMessage('Project file saved.', 2000)
        }
      } else {
        downloadTextFile(`${safeFilename(record.name)}.patternsoft.json`, content, 'application/json')
        setMessage('Project file saved.', 2000)
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Failed to save project file', 3000)
    }
  }

  const parseAndOpenProject = (raw: string, projectPath: string | null) => {
    const parsed = JSON.parse(raw) as unknown
    const isRecordContainer = (x: unknown): x is { record: unknown } =>
      Boolean(x && typeof x === 'object' && 'record' in (x as Record<string, unknown>))
    const maybeRecord = isRecordContainer(parsed) ? parsed.record : parsed
    if (!maybeRecord || typeof maybeRecord !== 'object') throw new Error('Invalid project file (missing record)')
    const rObj = maybeRecord as Record<string, unknown>
    const t = rObj.type
    if (t !== 'visual' && t !== 'parametric' && t !== 'formula') throw new Error('Invalid project file (unknown type)')
    const r = rObj as unknown as PatternRecord
    const now = new Date().toISOString()
    const id = createId('file')
    const record: PatternRecord = {
      ...r,
      id,
      createdAt: now,
      updatedAt: now,
      thumbnailPath: null,
      projectPath,
    }
    openDocument({ id, type: record.type, name: record.name || 'Imported', pattern: record })
    setMessage('Opened project file.', 2200)
  }

  const openImportedRecord = useCallback((r: PatternRecord, sourcePath: string | null) => {
    const now = new Date().toISOString()
    const id = createId('import')
    const record: PatternRecord = {
      ...r,
      id,
      createdAt: now,
      updatedAt: now,
      thumbnailPath: r.thumbnailPath ?? null,
      projectPath: sourcePath,
    }
    openDocument({ id, type: record.type, name: record.name || 'Imported', pattern: record })
    setMessage('Imported bundle.', 2200)
  }, [openDocument, setMessage])

  const handleOpenFileTauri = useCallback(async () => {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({
        multiple: false,
        filters: [{ name: 'PatternSoft project', extensions: ['json', 'patternsoft.json'] }],
      })
      const path = Array.isArray(selected) ? selected[0] : selected
      if (!path || typeof path !== 'string') return
      const raw = await readProjectFile(path)
      parseAndOpenProject(raw, path)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to open project file'
      setMessage(msg, 3500)
    }
  }, [openDocument, setMessage])

  const handleOpenBundleTauri = useCallback(async () => {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({
        multiple: false,
        filters: [{ name: 'PatternSoft bundle', extensions: ['patternsoftbundle', 'zip'] }],
      })
      const path = Array.isArray(selected) ? selected[0] : selected
      if (!path || typeof path !== 'string') return
      const bytes = await tauriReadBinaryFile(path)
      const record = await importPatternBundle(bytes)
      openImportedRecord(record, path)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to open bundle'
      setMessage(msg, 3500)
    }
  }, [openImportedRecord, setMessage])

  const handleSaveAsBundle = async () => {
    if (!canSave) {
      setMessage('Nothing to export — open a pattern first.', 2500)
      return
    }
    const result = await requestSave()
    const record = result?.record ?? activeDocument?.pattern ?? null
    if (!record) {
      setMessage('Export failed — no pattern data available.', 3000)
      return
    }
    try {
      const bytes = await exportPatternBundle(record)
      const filename = `${safeFilename(record.name)}.patternsoftbundle`
      if (isTauri()) {
        const { save } = await import('@tauri-apps/plugin-dialog')
        const path = await save({
          filters: [{ name: 'PatternSoft bundle', extensions: ['patternsoftbundle'] }],
          defaultPath: filename,
        })
        if (!path) return
        await tauriWriteBinaryFile(String(path), bytes)
        setMessage('Bundle exported.', 2000)
      } else {
        const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
        const blob = new Blob([ab], { type: 'application/zip' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        a.click()
        URL.revokeObjectURL(url)
        setMessage('Bundle exported.', 2000)
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Failed to export bundle', 3000)
    }
  }

  const openVisualFromTemplate = async (template: TemplateManifestEntry, size?: string) => {
    const svg = await loadTemplateSvg(template, size)
    const pieces = svgStringToPieces(svg)
    if (!pieces.length || pieces.every((p) => p.points.length === 0)) throw new Error('Template SVG contains no usable paths')

    const sizes = template.sizes?.length ? template.sizes : ['One']
    const baseSize = size ?? (sizes.includes('M') ? 'M' : sizes[0])
    const grading = createEmptyGrading(sizes, baseSize)

    const docId = createId('template')
    const name = `${template.name}${size ? ` (${size})` : ''}`
    const now = new Date().toISOString()
    const record: PatternRecord = {
      id: docId,
      type: 'visual',
      name,
      description: '',
      notes: '',
      tags: ['visual', 'template', template.id],
      sizes,
      thumbnailPath: null,
      projectPath: null,
      createdAt: now,
      updatedAt: now,
      visual: { pieces, grading },
    }

    openDocument({ id: docId, type: 'visual', name, pattern: record })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toLowerCase().includes('mac')
      const mod = isMac ? e.metaKey : e.ctrlKey
      if (e.key === '?' && !mod) {
        e.preventDefault()
        setHelpOpen(true)
        return
      }
      if (!mod) return

      if (e.key.toLowerCase() === 's') {
        e.preventDefault()
        requestSave()
      }
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        setTemplateOpen(true)
      }
      if (e.key.toLowerCase() === 'o') {
        e.preventDefault()
        if (isTauri()) void handleOpenFileTauri()
        else openFileRef.current?.click()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [requestSave, handleOpenFileTauri])

  const helpDialogRef = useRef<HTMLDivElement>(null)
  const helpCloseButtonRef = useRef<HTMLButtonElement>(null)
  const helpTriggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!helpOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setHelpOpen(false)
        helpTriggerRef.current?.focus()
        return
      }
      if (e.key !== 'Tab' || !helpDialogRef.current) return
      const focusable = helpDialogRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault()
          last.focus()
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    helpCloseButtonRef.current?.focus()
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [helpOpen])

  return (
    <header
      className="no-print flex items-center gap-6 h-14 px-4 border-b shrink-0"
      style={{
        background: 'var(--color-surface)',
        borderColor: 'var(--color-border-subtle)',
      }}
    >
      <div className="flex items-center gap-3">
        <img
          src="/patternsoft_logo_v5.svg"
          alt=""
          className="h-8 w-auto"
          aria-hidden
        />
        <span className="text-window-title hidden sm:inline">PatternSoft</span>
      </div>

      <nav className="flex items-center gap-1" aria-label="Quick access">
        <details ref={newMenuRef} className="relative">
          <summary
            className="btn-secondary px-3 py-1.5 text-small list-none cursor-pointer"
            title="New document"
            aria-label="New document"
          >
            New
          </summary>
          <div
            className="absolute z-50 mt-2 w-48 panel-chrome p-2"
            style={{ background: 'var(--color-surface)' }}
            role="menu"
          >
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                setTemplateOpen(true)
                if (newMenuRef.current) newMenuRef.current.open = false
              }}
              role="menuitem"
            >
              New visual pattern
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                newDocument('parametric')
                if (newMenuRef.current) newMenuRef.current.open = false
              }}
              role="menuitem"
            >
              New parametric pattern
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                newDocument('formula')
                if (newMenuRef.current) newMenuRef.current.open = false
              }}
              role="menuitem"
            >
              New formula draft (beta)
            </button>
          </div>
        </details>
        <details ref={openMenuRef} className="relative">
          <summary
            className="btn-secondary px-3 py-1.5 text-small list-none cursor-pointer"
            title="Open document"
            aria-label="Open document"
          >
            Open
          </summary>
          <div
            className="absolute z-50 mt-2 w-52 panel-chrome p-2"
            style={{ background: 'var(--color-surface)' }}
            role="menu"
          >
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                setLeftPanelOpen(true)
                setActiveDocument('repository')
                if (openMenuRef.current) openMenuRef.current.open = false
                window.setTimeout(() => {
                  const el = document.getElementById('projects-search') as HTMLInputElement | null
                  el?.focus()
                }, 0)
              }}
              role="menuitem"
            >
              From repository
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                if (openMenuRef.current) openMenuRef.current.open = false
                if (isTauri()) {
                  void handleOpenFileTauri()
                } else {
                  openFileRef.current?.click()
                }
              }}
              role="menuitem"
            >
              From file (Ctrl/Cmd+O)
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                if (openMenuRef.current) openMenuRef.current.open = false
                if (isTauri()) {
                  void handleOpenBundleTauri()
                } else {
                  openBundleRef.current?.click()
                }
              }}
              role="menuitem"
            >
              From bundle (.patternsoftbundle)
            </button>
          </div>
        </details>
        <span className="w-px h-5 mx-1 bg-[var(--color-border)]" aria-hidden />
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-small"
          title="Settings"
          onClick={() => {
            openDocument({ id: 'settings', type: 'settings', name: 'Settings' })
          }}
        >
          Settings
        </button>
        <button
          ref={helpTriggerRef}
          type="button"
          className="btn-secondary px-3 py-1.5 text-small"
          title="Keyboard shortcuts (?)"
          onClick={() => setHelpOpen(true)}
          aria-label="Keyboard shortcuts"
        >
          Help
        </button>
        <button
          type="button"
          className="btn-primary px-3 py-1.5 text-small"
          title="Save"
          disabled={!canSave || saving}
          onClick={() => requestSave()}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        {dirty && !saving && (
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }} aria-live="polite">
            Unsaved changes
          </span>
        )}
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-small"
          title="Save project file to disk"
          disabled={!canSave || saving}
          onClick={() => void handleSaveAsFile()}
        >
          Save as file
        </button>
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-small"
          title="Export .patternsoftbundle"
          disabled={!canSave || saving}
          onClick={() => void handleSaveAsBundle()}
        >
          Export bundle
        </button>
      </nav>

      <input
        ref={openFileRef}
        type="file"
        accept=".json,.patternsoft.json,application/json"
        className="sr-only"
        aria-label="Open PatternSoft project file"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (!file) return
          const reader = new FileReader()
          reader.onload = () => {
            try {
              parseAndOpenProject(String(reader.result ?? ''), null)
            } catch (err) {
              const msg = err instanceof Error ? err.message : 'Failed to open project file'
              setMessage(msg, 3500)
            }
          }
          reader.readAsText(file)
          e.target.value = ''
        }}
      />
      <input
        ref={openBundleRef}
        type="file"
        accept=".patternsoftbundle,.zip,application/zip"
        className="sr-only"
        aria-label="Open PatternSoft bundle"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (!file) return
          const reader = new FileReader()
          reader.onload = async () => {
            try {
              const ab = reader.result as ArrayBuffer
              const bytes = new Uint8Array(ab)
              const record = await importPatternBundle(bytes)
              openImportedRecord(record, null)
            } catch (err) {
              const msg = err instanceof Error ? err.message : 'Failed to open bundle'
              setMessage(msg, 3500)
            }
          }
          reader.readAsArrayBuffer(file)
          e.target.value = ''
        }}
      />

      <div className="flex-1" />

      <span className="w-px h-5 bg-[var(--color-border)]" aria-hidden />
      <span className="flex items-center gap-1" aria-label="Panels">
        <button
          type="button"
          onClick={toggleLeftPanel}
          className="btn-secondary px-2 py-1.5 text-small flex items-center gap-1.5"
          title={leftPanelOpen ? 'Hide projects panel' : 'Show projects panel'}
          aria-label={leftPanelOpen ? 'Hide projects panel' : 'Show projects panel'}
          aria-expanded={leftPanelOpen}
        >
          {leftPanelOpen ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 18l6-6-6-6" /></svg>
          )}
          <span className="hidden sm:inline">Projects</span>
        </button>
        <button
          type="button"
          onClick={toggleRightPanel}
          className="btn-secondary px-2 py-1.5 text-small flex items-center gap-1.5"
          title={rightPanelOpen ? 'Hide properties panel' : 'Show properties panel'}
          aria-label={rightPanelOpen ? 'Hide properties panel' : 'Show properties panel'}
          aria-expanded={rightPanelOpen}
        >
          <span className="hidden sm:inline">Properties</span>
          {rightPanelOpen ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 18l6-6-6-6" /></svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
          )}
        </button>
      </span>

      <TemplatePickerModal
        open={templateOpen}
        onClose={() => setTemplateOpen(false)}
        onPick={(choice) => {
          setTemplateOpen(false)
          if (choice.kind === 'blank') {
            newDocument('visual')
            return
          }
          openVisualFromTemplate(choice.template, choice.size).catch((e) => {
            // If a template fails to load, keep UX simple and fall back to blank.
            const msg = e instanceof Error ? e.message : 'Template failed to load'
            setMessage(`${msg}. Opened a blank canvas instead.`, 3500)
            newDocument('visual')
          })
        }}
      />

      {helpOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.35)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          onMouseDown={() => {
            setHelpOpen(false)
            helpTriggerRef.current?.focus()
          }}
        >
          <div
            ref={helpDialogRef}
            className="panel-chrome p-5 w-full max-w-2xl max-h-[80vh] overflow-auto"
            style={{ background: 'var(--color-surface)' }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <h3 className="text-panel-title">Keyboard shortcuts</h3>
                <p className="text-small mt-1" style={{ color: 'var(--color-text-muted)' }}>
                  Press <span className="font-mono">?</span> to open this help.
                </p>
              </div>
              <button
                ref={helpCloseButtonRef}
                type="button"
                className="btn-secondary px-3 py-1.5 text-small"
                onClick={() => {
                  setHelpOpen(false)
                  helpTriggerRef.current?.focus()
                }}
              >
                Close
              </button>
            </div>

            <div className="space-y-4">
              <section>
                <h4 className="text-small font-medium mb-2">Global</h4>
                <ul className="text-small space-y-1" style={{ color: 'var(--color-text-muted)' }}>
                  <li><span className="font-mono">Ctrl/Cmd+S</span> — Save</li>
                  <li><span className="font-mono">Ctrl/Cmd+O</span> — Open project file</li>
                  <li><span className="font-mono">Ctrl/Cmd+P</span> — Print (tiled)</li>
                  <li><span className="font-mono">Ctrl/Cmd+N</span> — New visual (template picker)</li>
                  <li><span className="font-mono">?</span> — Shortcuts help</li>
                </ul>
              </section>

              <section>
                <h4 className="text-small font-medium mb-2">Visual editor tools</h4>
                <ul className="text-small space-y-1" style={{ color: 'var(--color-text-muted)' }}>
                  <li><span className="font-mono">V</span> — Select</li>
                  <li><span className="font-mono">A</span> — Add point</li>
                  <li><span className="font-mono">C</span> — Curve</li>
                  <li><span className="font-mono">G</span> — Grainline</li>
                  <li><span className="font-mono">N</span> — Notch</li>
                  <li><span className="font-mono">M</span> — Measure</li>
                  <li><span className="font-mono">Esc</span> — Clear selection / cancel tools</li>
                </ul>
              </section>

              <section>
                <h4 className="text-small font-medium mb-2">Editing</h4>
                <ul className="text-small space-y-1" style={{ color: 'var(--color-text-muted)' }}>
                  <li><span className="font-mono">Shift+Click</span> — Multi-select points</li>
                  <li><span className="font-mono">Delete</span> — Delete selected points or notch (base size only)</li>
                  <li><span className="font-mono">Ctrl/Cmd+Z</span> — Undo</li>
                  <li><span className="font-mono">Ctrl/Cmd+Shift+Z</span> — Redo</li>
                  <li><span className="font-mono">Ctrl/Cmd+Y</span> — Redo</li>
                  <li><span className="font-mono">Ctrl/Cmd+C</span> — Copy selected points</li>
                  <li><span className="font-mono">Ctrl/Cmd+V</span> — Paste points</li>
                </ul>
              </section>

              <section>
                <h4 className="text-small font-medium mb-2">Canvas</h4>
                <ul className="text-small space-y-1" style={{ color: 'var(--color-text-muted)' }}>
                  <li><span className="font-mono">Mouse wheel</span> — Zoom</li>
                  <li><span className="font-mono">Middle mouse</span> — Pan</li>
                </ul>
              </section>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
