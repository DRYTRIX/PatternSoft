import { useAppLayout, isPatternEditorDocument } from '../../context/AppLayoutContext'
import { useSave } from '../../context/SaveContext'
import { useUndoRedoContext } from '../../context/UndoRedoContext'
import { useLayoutUndoContext } from '../../context/LayoutUndoContext'
import { useCallback, useEffect, useRef, useState } from 'react'
import { TemplatePickerModal } from '../TemplatePickerModal'
import { NewDocumentModal } from '../NewDocumentModal'
import { BlockTemplateModal } from '../BlockTemplateModal'
import { BiasStripCalculator } from '../BiasStripCalculator'
import { useHelp } from '../../context/HelpContext'
import { FirstPatternTutorialModal } from '../FirstPatternTutorialModal'
import {
  loadTemplateSvg,
  type TemplateManifestEntry,
} from '../../services/templateLibrary'
import { svgStringToPieces } from '../../services/svgImport'
import { createEmptyGrading } from '../../services/visualDefaults'
import type { PatternRecord } from '../../services/repository'
import {
  isTauri,
  readProjectFile,
  writeProjectFile,
} from '../../services/repository'
import { useStatusBarActions } from '../../context/StatusBarContext'
import { useCommandPalette } from '../../context/CommandPaletteContext'
import { exportPatternBundle, importPatternBundle } from '../../services/bundle'
import {
  tauriReadBinaryFile,
  tauriWriteBinaryFile,
} from '../../services/tauriBinary'
import { useInspectorSlots } from '../../context/InspectorSlotsContext'

export function QuickAccessBar() {
  const {
    timelinePanelOpen,
    inspectorPanelOpen,
    toggleTimelinePanel,
    toggleInspectorPanel,
    setActiveDocument,
    newDocument,
    openDocument,
    updateDocument,
    activeDocument,
    newDocumentModalOpen,
    setNewDocumentModalOpen,
    kioskMode,
    setKioskMode,
  } = useAppLayout()
  const { requestSave, canSave, saving, dirty } = useSave()
  const { setHistoryDrawerOpen, canvasViewMode, setCanvasViewMode } =
    useInspectorSlots()
  const { setMessage } = useStatusBarActions()
  const { undoRedo } = useUndoRedoContext()
  const { layoutUndoRedo } = useLayoutUndoContext()
  // Layout is a mode within the visual editor now, not a separate document type, so its undo
  // stack is selected by canvasViewMode rather than activeDocument.type.
  const docUndo =
    activeDocument?.type === 'visual'
      ? canvasViewMode === 'layout'
        ? layoutUndoRedo
        : undoRedo
      : null
  const openMenuRef = useRef<HTMLDetailsElement | null>(null)
  const openFileRef = useRef<HTMLInputElement | null>(null)
  const openBundleRef = useRef<HTMLInputElement | null>(null)
  const { openHelp, setHelpOpen, setOnStartTutorial } = useHelp()
  const { setOpen: setCommandPaletteOpen } = useCommandPalette()
  const [templateOpen, setTemplateOpen] = useState(false)
  const [blockModalOpen, setBlockModalOpen] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(false)
  const [biasCalcOpen, setBiasCalcOpen] = useState(false)
  useEffect(() => {
    setOnStartTutorial(() => {
      setHelpOpen(false)
      setTutorialOpen(true)
    })
    return () => setOnStartTutorial(() => {})
  }, [setHelpOpen, setOnStartTutorial])

  const createId = (prefix: string) =>
    `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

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

  const downloadTextFile = (
    filename: string,
    content: string,
    mime: string
  ) => {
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
          filters: [
            {
              name: 'PatternSoft project',
              extensions: ['patternsoft.json', 'json'],
            },
          ],
          defaultPath: `${safeFilename(record.name)}.patternsoft.json`,
        })
        if (path) {
          await writeProjectFile(path, content)
          if (activeDocument?.id === record.id) {
            updateDocument(record.id, {
              pattern: { ...record, projectPath: path },
            })
          }
          setMessage('Project file saved.', 2000)
        }
      } else {
        downloadTextFile(
          `${safeFilename(record.name)}.patternsoft.json`,
          content,
          'application/json'
        )
        setMessage('Project file saved.', 2000)
      }
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : 'Failed to save project file',
        3000
      )
    }
  }

  const parseAndOpenProject = (raw: string, projectPath: string | null) => {
    const parsed = JSON.parse(raw) as unknown
    const isRecordContainer = (x: unknown): x is { record: unknown } =>
      Boolean(
        x && typeof x === 'object' && 'record' in (x as Record<string, unknown>)
      )
    const maybeRecord = isRecordContainer(parsed) ? parsed.record : parsed
    if (!maybeRecord || typeof maybeRecord !== 'object')
      throw new Error('Invalid project file (missing record)')
    const rObj = maybeRecord as Record<string, unknown>
    const t = rObj.type
    if (t !== 'visual' && t !== 'formula')
      throw new Error('Invalid project file (unknown type)')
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
    openDocument({
      id,
      type: record.type,
      name: record.name || 'Imported',
      pattern: record,
    })
    setMessage('Opened project file.', 2200)
  }

  const openImportedRecord = useCallback(
    (r: PatternRecord, sourcePath: string | null) => {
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
      openDocument({
        id,
        type: record.type,
        name: record.name || 'Imported',
        pattern: record,
      })
      setMessage('Imported bundle.', 2200)
    },
    [openDocument, setMessage]
  )

  const handleOpenFileTauri = useCallback(async () => {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({
        multiple: false,
        filters: [
          {
            name: 'PatternSoft project',
            extensions: ['json', 'patternsoft.json'],
          },
        ],
      })
      const path = Array.isArray(selected) ? selected[0] : selected
      if (!path || typeof path !== 'string') return
      const raw = await readProjectFile(path)
      parseAndOpenProject(raw, path)
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to open project file'
      setMessage(msg, 3500)
    }
  }, [openDocument, setMessage])

  const handleOpenBundleTauri = useCallback(async () => {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({
        multiple: false,
        filters: [
          {
            name: 'PatternSoft bundle',
            extensions: ['patternsoftbundle', 'zip'],
          },
        ],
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
          filters: [
            { name: 'PatternSoft bundle', extensions: ['patternsoftbundle'] },
          ],
          defaultPath: filename,
        })
        if (!path) return
        await tauriWriteBinaryFile(String(path), bytes)
        setMessage('Bundle exported.', 2000)
      } else {
        const ab = bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        ) as ArrayBuffer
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
      setMessage(
        e instanceof Error ? e.message : 'Failed to export bundle',
        3000
      )
    }
  }

  const openVisualFromTemplate = async (
    template: TemplateManifestEntry,
    size?: string
  ) => {
    const svg = await loadTemplateSvg(template, size)
    const { pieces } = svgStringToPieces(svg)
    if (!pieces.length || pieces.every((p) => p.points.length === 0))
      throw new Error('Template SVG contains no usable paths')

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
        openHelp()
        return
      }
      if (!mod) return

      if (e.key.toLowerCase() === 's') {
        e.preventDefault()
        requestSave()
      }
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        setNewDocumentModalOpen(true)
      }
      if (e.key.toLowerCase() === 'o') {
        e.preventDefault()
        if (isTauri()) void handleOpenFileTauri()
        else openFileRef.current?.click()
      }
      if (e.key.toLowerCase() === 'p') {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent('patternsoft-request-print'))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [requestSave, handleOpenFileTauri])

  useEffect(() => {
    const onOpenFile = () => {
      if (isTauri()) void handleOpenFileTauri()
      else openFileRef.current?.click()
    }
    window.addEventListener('patternsoft-open-file', onOpenFile)
    return () => window.removeEventListener('patternsoft-open-file', onOpenFile)
  }, [handleOpenFileTauri])

  useEffect(() => {
    const onOpenTemplatePicker = () => setTemplateOpen(true)
    window.addEventListener(
      'patternsoft-open-template-picker',
      onOpenTemplatePicker
    )
    return () =>
      window.removeEventListener(
        'patternsoft-open-template-picker',
        onOpenTemplatePicker
      )
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as Node
      if (target && document.getElementById('main-content')?.contains(target))
        return
      if (
        target &&
        typeof (target as Element).closest === 'function' &&
        (target as Element).closest('input, textarea, [contenteditable="true"]')
      )
        return
      const isMac = navigator.platform.toLowerCase().includes('mac')
      const mod = isMac ? e.metaKey : e.ctrlKey
      if (!mod) return
      if ((e.key === 'z' || e.key === 'Z') && docUndo) {
        e.preventDefault()
        if (e.shiftKey) docUndo.onRedo()
        else docUndo.onUndo()
      } else if (e.key === 'y' && docUndo) {
        e.preventDefault()
        docUndo.onRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [docUndo])

  const helpTriggerRef = useRef<HTMLButtonElement>(null)

  return (
    <header
      className="no-print flex flex-col shrink-0"
      style={{
        background: 'var(--color-surface)',
        borderColor: 'var(--color-border-subtle)',
        borderBottom: '1px solid var(--color-border-subtle)',
      }}
    >
      {/* CommandBar: brand, app menu, search/command trigger, mode tabs, undo/redo, save — one row */}
      <div
        className="flex items-center gap-2 h-11 px-2.5"
        style={{ gap: 'var(--space-2)' }}
      >
        <div
          className="flex items-center gap-2 pr-2.5 shrink-0"
          style={{ borderRight: '1px solid var(--color-border-subtle)' }}
        >
          <img
            src="/patternsoft_icon_v5.svg"
            alt="PatternSoft"
            className="h-6 w-auto"
          />
        </div>

        {/* App menu: everything from the old File/Edit/View/Tools/Help menus, consolidated */}
        <details ref={openMenuRef} className="relative shrink-0">
          <summary
            className="list-none cursor-pointer w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-outline"
            style={{ color: 'var(--color-text)' }}
            title="Menu"
            aria-label="Menu"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </summary>
          <div
            className="absolute left-0 top-full z-50 mt-1 w-60 panel-chrome dropdown-menu"
            role="menu"
          >
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => setNewDocumentModalOpen(true)}
              role="menuitem"
            >
              New (Ctrl/Cmd+N)
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                setActiveDocument('repository')
                if (openMenuRef.current) openMenuRef.current.open = false
                const el = document.getElementById(
                  'projects-search'
                ) as HTMLInputElement | null
                el?.focus()
              }}
              role="menuitem"
            >
              Open from repository
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                if (isTauri()) void handleOpenFileTauri()
                else openFileRef.current?.click()
              }}
              role="menuitem"
            >
              Open from file… (Ctrl/Cmd+O)
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                if (isTauri()) void handleOpenBundleTauri()
                else openBundleRef.current?.click()
              }}
              role="menuitem"
            >
              Open from bundle…
            </button>
            <div
              className="border-t my-1"
              style={{ borderColor: 'var(--color-border-subtle)' }}
            />
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-50"
              disabled={!canSave || saving}
              onClick={() => requestSave()}
              role="menuitem"
            >
              Save (Ctrl/Cmd+S)
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-50"
              disabled={!canSave || saving}
              onClick={() => void handleSaveAsFile()}
              role="menuitem"
            >
              Save as file…
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-50"
              disabled={!canSave || saving}
              onClick={() => void handleSaveAsBundle()}
              role="menuitem"
            >
              Export bundle…
            </button>
            <div
              className="border-t my-1"
              style={{ borderColor: 'var(--color-border-subtle)' }}
            />
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-50"
              disabled={!docUndo?.canUndo}
              onClick={() => docUndo?.onUndo()}
              role="menuitem"
            >
              Undo (Ctrl/Cmd+Z)
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-50"
              disabled={!docUndo?.canRedo}
              onClick={() => docUndo?.onRedo()}
              role="menuitem"
            >
              Redo (Ctrl/Cmd+Shift+Z)
            </button>
            <div
              className="border-t my-1"
              style={{ borderColor: 'var(--color-border-subtle)' }}
            />
            {isPatternEditorDocument(activeDocument?.type) && (
              <>
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
                  onClick={toggleTimelinePanel}
                  role="menuitem"
                >
                  Toggle timeline panel
                </button>
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
                  onClick={toggleInspectorPanel}
                  role="menuitem"
                >
                  Toggle inspector panel
                </button>
              </>
            )}
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                setKioskMode(!kioskMode)
                if (!kioskMode && document.documentElement.requestFullscreen)
                  document.documentElement.requestFullscreen().catch(() => {})
                else if (kioskMode && document.exitFullscreen)
                  document.exitFullscreen().catch(() => {})
              }}
              role="menuitem"
            >
              {kioskMode ? 'Exit fullscreen' : 'Fullscreen'}
            </button>
            <div
              className="border-t my-1"
              style={{ borderColor: 'var(--color-border-subtle)' }}
            />
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() =>
                openDocument({
                  id: 'measurement-manager',
                  type: 'measurementManager',
                  name: 'Measurement Manager',
                })
              }
              role="menuitem"
            >
              Measurements
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() =>
                openDocument({
                  id: 'settings',
                  type: 'settings',
                  name: 'Settings',
                })
              }
              role="menuitem"
            >
              Settings
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => setBiasCalcOpen(true)}
              role="menuitem"
            >
              Bias strip calculator
            </button>
            <div
              className="border-t my-1"
              style={{ borderColor: 'var(--color-border-subtle)' }}
            />
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => openHelp()}
              role="menuitem"
            >
              Help (?)
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => {
                setHelpOpen(false)
                setTutorialOpen(true)
              }}
              role="menuitem"
            >
              First pattern tutorial
            </button>
          </div>
        </details>

        {/* Search / command trigger — the always-visible affordance for the same fuzzy command search Ctrl/Cmd+K already opens */}
        <button
          type="button"
          className="cmdbar-search"
          onClick={() => setCommandPaletteOpen(true)}
          title="Search commands (Ctrl/Cmd+K)"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <span className="label">Search commands, tools, patterns…</span>
          <kbd>⌘K</kbd>
        </button>

        {/*
          The one true canvasViewMode control (InspectorSlotsContext) — used to live duplicated
          here AND inline in VisualView's own toolbar; now it only lives here, and VisualView's
          copy was deleted rather than left as a second simultaneously-visible control for the
          same state. Only meaningful for pattern-editor documents (visual/formula/layout) —
          hidden entirely elsewhere rather than left disabled, so Repository/Settings/Generator/
          Measurement Manager don't show dead chrome.
        */}
        {isPatternEditorDocument(activeDocument?.type) && (
          <nav
            className="flex items-center shrink-0"
            aria-label="Mode"
            style={{ marginLeft: 'var(--space-1)' }}
          >
            <button
              type="button"
              className="mode-tab"
              disabled={activeDocument?.type !== 'visual'}
              aria-pressed={canvasViewMode === 'draft'}
              onClick={() => setCanvasViewMode('draft')}
            >
              Draft
            </button>
            <button
              type="button"
              className="mode-tab"
              disabled={activeDocument?.type !== 'visual'}
              aria-pressed={canvasViewMode === 'detail'}
              onClick={() => setCanvasViewMode('detail')}
            >
              Detail
            </button>
            <button
              type="button"
              className="mode-tab"
              disabled={activeDocument?.type !== 'visual'}
              aria-pressed={canvasViewMode === 'grade'}
              onClick={() => setCanvasViewMode('grade')}
            >
              Grade
            </button>
            <button
              type="button"
              className="mode-tab"
              disabled={activeDocument?.type !== 'visual'}
              aria-pressed={canvasViewMode === 'layout'}
              onClick={() => setCanvasViewMode('layout')}
            >
              Layout
            </button>
            <details className="relative shrink-0">
              <summary className="mode-tab list-none">Export</summary>
              <div
                className="absolute left-0 top-full z-50 mt-0.5 w-52 panel-chrome dropdown-menu"
                role="menu"
              >
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent('patternsoft-request-print')
                    )
                  }
                  role="menuitem"
                >
                  Print… (Ctrl/Cmd+P)
                </button>
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent('patternsoft-request-export')
                    )
                  }
                  role="menuitem"
                >
                  Export…
                </button>
              </div>
            </details>
          </nav>
        )}

        <div className="flex-1" />

        {activeDocument?.type === 'visual' && (
          <button
            type="button"
            className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
            style={{ color: 'var(--color-text-muted)' }}
            title="Version history — a per-pattern timeline, not a property of the current selection"
            aria-label="Version history"
            onClick={() => setHistoryDrawerOpen(true)}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
              <path d="M12 7v5l4 2" />
            </svg>
          </button>
        )}
        <button
          type="button"
          className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ color: 'var(--color-text-muted)' }}
          title="Undo (Ctrl/Cmd+Z)"
          aria-label="Undo"
          disabled={!docUndo?.canUndo}
          onClick={() => docUndo?.onUndo()}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M3 7v6h6" />
            <path d="M21 17a9 9 0 0 0-15-6.7L3 13" />
          </svg>
        </button>
        <button
          type="button"
          className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ color: 'var(--color-text-muted)' }}
          title="Redo (Ctrl/Cmd+Shift+Z)"
          aria-label="Redo"
          disabled={!docUndo?.canRedo}
          onClick={() => docUndo?.onRedo()}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M21 7v6h-6" />
            <path d="M3 17a9 9 0 0 1 15-6.7L21 13" />
          </svg>
        </button>

        {isPatternEditorDocument(activeDocument?.type) && (
          <>
            <span
              className="w-px h-5 mx-0.5 bg-[var(--color-border)] shrink-0"
              aria-hidden
            />
            <button
              type="button"
              onClick={toggleTimelinePanel}
              className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              style={{ color: 'var(--color-text-muted)' }}
              title={timelinePanelOpen ? 'Hide timeline panel' : 'Show timeline panel'}
              aria-label={
                timelinePanelOpen ? 'Hide timeline panel' : 'Show timeline panel'
              }
              aria-expanded={timelinePanelOpen}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                {timelinePanelOpen ? (
                  <path d="M15 18l-6-6 6-6" />
                ) : (
                  <path d="M9 18l6-6-6-6" />
                )}
              </svg>
            </button>
            <button
              type="button"
              onClick={toggleInspectorPanel}
              className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              style={{ color: 'var(--color-text-muted)' }}
              title={
                inspectorPanelOpen ? 'Hide inspector panel' : 'Show inspector panel'
              }
              aria-label={
                inspectorPanelOpen ? 'Hide inspector panel' : 'Show inspector panel'
              }
              aria-expanded={inspectorPanelOpen}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                {inspectorPanelOpen ? (
                  <path d="M9 18l6-6-6-6" />
                ) : (
                  <path d="M15 18l-6-6 6-6" />
                )}
              </svg>
            </button>
          </>
        )}
        <button
          ref={helpTriggerRef}
          type="button"
          className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
          style={{ color: 'var(--color-text-muted)' }}
          title="Keyboard shortcuts (?)"
          aria-label="Help"
          onClick={() => openHelp()}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2-2.4 3.7" />
            <path d="M12 17h.01" />
          </svg>
        </button>

        {dirty && !saving && (
          <span
            className="text-small shrink-0"
            style={{ color: 'var(--color-text-muted)' }}
            aria-live="polite"
          >
            Unsaved
          </span>
        )}
        <button
          type="button"
          className="btn-primary px-3 py-1.5 text-small shrink-0"
          title="Save"
          disabled={!canSave || saving}
          onClick={() => requestSave()}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>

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
              const msg =
                err instanceof Error
                  ? err.message
                  : 'Failed to open project file'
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
              const msg =
                err instanceof Error ? err.message : 'Failed to open bundle'
              setMessage(msg, 3500)
            }
          }
          reader.readAsArrayBuffer(file)
          e.target.value = ''
        }}
      />

      <BiasStripCalculator
        open={biasCalcOpen}
        onClose={() => setBiasCalcOpen(false)}
      />
      <FirstPatternTutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onOpenNewDocument={() => {
          setTutorialOpen(false)
          setNewDocumentModalOpen(true)
        }}
      />
      <NewDocumentModal
        open={newDocumentModalOpen}
        onClose={() => setNewDocumentModalOpen(false)}
        onPick={(type) => {
          setNewDocumentModalOpen(false)
          if (type === 'visual') {
            setTemplateOpen(true)
            return
          }
          if (type === 'block') {
            setBlockModalOpen(true)
            return
          }
          newDocument(type)
        }}
      />
      <BlockTemplateModal
        open={blockModalOpen}
        onClose={() => setBlockModalOpen(false)}
        createId={createId}
      />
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
            const msg =
              e instanceof Error ? e.message : 'Template failed to load'
            setMessage(`${msg}. Opened a blank canvas instead.`, 3500)
            newDocument('visual')
          })
        }}
      />
    </header>
  )
}
