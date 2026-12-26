import { UpdateBadge } from '../UpdateNotice'
import { setGeneratorPreset } from '../../views/generatorPreset'
import { useAppLayout, isPatternEditorDocument } from '../../context/AppLayoutContext'
import { useSave } from '../../context/SaveContext'
import { useUndoRedoContext } from '../../context/UndoRedoContext'
import { useLayoutUndoContext } from '../../context/LayoutUndoContext'
import { useCallback, useEffect, useRef, useState } from 'react'
import { TemplatePickerModal } from '../TemplatePickerModal'
import { NewDocumentModal } from '../NewDocumentModal'
import { DraftFromMeasurementsDialog } from '../DraftFromMeasurementsDialog'
import { START_EVENT, type StartDetail } from '../../services/startActions'
import { loadSamplePatternRecord } from '../../services/sampleProject'
import { createStandardSizedPattern, getBlock, STANDARD_SIZES, type BlockId } from '../../services/blocks'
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
import { markUsed } from '../../services/census'
import { safeFileStem } from '../../utils/fileName'
import { t as tr } from '../../i18n'
import { SeamlyImportDialog, type SeamlyImportRequest } from '../SeamlyImportDialog'
import { isSeamlyPatternName, SEAMLY_PATTERN_EXTENSIONS } from '../../services/seamly/openSeamly'

export function CommandBar() {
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
  const printMenuRef = useRef<HTMLDetailsElement | null>(null)
  const openFileRef = useRef<HTMLInputElement | null>(null)
  const openBundleRef = useRef<HTMLInputElement | null>(null)
  const { openHelp, setHelpOpen, setOnStartTutorial } = useHelp()
  const { setOpen: setCommandPaletteOpen } = useCommandPalette()
  const [templateOpen, setTemplateOpen] = useState(false)
  const [seamlyRequest, setSeamlyRequest] = useState<SeamlyImportRequest | null>(null)
  const [blockModalOpen, setBlockModalOpen] = useState(false)
  const [blockPreset, setBlockPreset] = useState<BlockId | undefined>(undefined)
  const [profilePreset, setProfilePreset] = useState<string | undefined>(undefined)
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
      setMessage(tr('Nothing to save — open a pattern first.'), 2500)
      return
    }
    const result = await requestSave()
    const record = result?.record ?? activeDocument?.pattern ?? null
    if (!record) {
      setMessage(tr('Save failed — no pattern data available.'), 3000)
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
          defaultPath: `${safeFileStem(record.name)}.patternsoft.json`,
        })
        if (path) {
          await writeProjectFile(path, content)
          if (activeDocument?.id === record.id) {
            updateDocument(record.id, {
              pattern: { ...record, projectPath: path },
            })
          }
          setMessage(tr('Project file saved.'), 2000)
        }
      } else {
        downloadTextFile(
          `${safeFileStem(record.name)}.patternsoft.json`,
          content,
          'application/json'
        )
        setMessage(tr('Project file saved.'), 2000)
      }
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : tr('Failed to save project file'),
        3000
      )
    }
  }

  const parseAndOpenProject = useCallback((raw: string, projectPath: string | null) => {
    const parsed = JSON.parse(raw) as unknown
    const isRecordContainer = (x: unknown): x is { record: unknown } =>
      Boolean(
        x && typeof x === 'object' && 'record' in (x as Record<string, unknown>)
      )
    const maybeRecord = isRecordContainer(parsed) ? parsed.record : parsed
    if (!maybeRecord || typeof maybeRecord !== 'object')
      throw new Error(tr('Invalid project file (missing record)'))
    const rObj = maybeRecord as Record<string, unknown>
    const t = rObj.type
    if (t !== 'visual' && t !== 'formula')
      throw new Error(tr('Invalid project file (unknown type)'))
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
    setMessage(tr('Opened project file.'), 2200)
  }, [openDocument, setMessage])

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
      setMessage(tr('Imported bundle.'), 2200)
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
          {
            name: tr('Seamly2D or Valentina pattern'),
            extensions: [...SEAMLY_PATTERN_EXTENSIONS],
          },
        ],
      })
      const path = Array.isArray(selected) ? selected[0] : selected
      if (!path || typeof path !== 'string') return
      const raw = await readProjectFile(path)
      if (isSeamlyPatternName(path)) setSeamlyRequest({ xml: raw, fileName: path, path })
      else parseAndOpenProject(raw, path)
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : tr('Failed to open project file')
      setMessage(msg, 3500)
    }
  }, [parseAndOpenProject, setMessage])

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
      const msg = err instanceof Error ? err.message : tr('Failed to open bundle')
      setMessage(msg, 3500)
    }
  }, [openImportedRecord, setMessage])

  const handleSaveAsBundle = async () => {
    if (!canSave) {
      setMessage(tr('Nothing to export — open a pattern first.'), 2500)
      return
    }
    const result = await requestSave()
    const record = result?.record ?? activeDocument?.pattern ?? null
    if (!record) {
      setMessage(tr('Export failed — no pattern data available.'), 3000)
      return
    }
    try {
      const bytes = await exportPatternBundle(record)
      const filename = `${safeFileStem(record.name)}.patternsoftbundle`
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
        setMessage(tr('Bundle exported.'), 2000)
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
        setMessage(tr('Bundle exported.'), 2000)
      }
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : tr('Failed to export bundle'),
        3000
      )
    }
  }

  const openVisualFromTemplate = async (
    template: TemplateManifestEntry,
    size?: string
  ) => {
    const svg = await loadTemplateSvg(template, size)
    const raw = svgStringToPieces(svg).pieces.filter((p) => p.points.length >= 2)
    if (!raw.length) throw new Error('Template SVG contains no usable paths')
    // Simple shapes come as bare outlines: give them a name, a seam allowance and a grainline
    // so they print and cut like any other piece.
    const pieces = raw.map((p, i) => {
      const xs = p.points.map((q) => q.x)
      const ys = p.points.map((q) => q.y)
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2
      const top = Math.min(...ys)
      const h = Math.max(...ys) - top
      const generic = !p.name || /^(piece|path)\s*\d*$/i.test(p.name.trim())
      return {
        ...p,
        name: generic ? (raw.length === 1 ? template.name.replace(/\s*\(.*\)$/, '') : `${template.name.replace(/\s*\(.*\)$/, '')} ${i + 1}`) : p.name,
        seamAllowance: p.seamAllowance ?? (p.closed ? { defaultMm: 10, perSegment: {} } : undefined),
        grainLine: p.grainLine ?? (p.closed ? { from: { x: cx, y: top + h * 0.25 }, to: { x: cx, y: top + h * 0.75 } } : undefined),
        labelSize: size,
      }
    })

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
  }, [requestSave, handleOpenFileTauri, openHelp, setNewDocumentModalOpen])

  useEffect(() => {
    const onOpenFile = () => {
      if (isTauri()) void handleOpenFileTauri()
      else openFileRef.current?.click()
    }
    window.addEventListener('patternsoft-open-file', onOpenFile)
    return () => window.removeEventListener('patternsoft-open-file', onOpenFile)
  }, [handleOpenFileTauri])

  useEffect(() => {
    const onStart = (e: Event) => {
      const detail = (e as CustomEvent<StartDetail>).detail
      if (!detail) return
      switch (detail.kind) {
        case 'chooser':
          setNewDocumentModalOpen(true)
          break
        case 'measurements':
          setBlockPreset(detail.block)
          setProfilePreset(detail.profileId)
          setBlockModalOpen(true)
          break
        case 'template':
          setTemplateOpen(true)
          break
        case 'generator':
          newDocument('generator')
          break
        case 'blank':
          markUsed('garments', 'drawn')
          newDocument('visual')
          break
        case 'sample':
          loadSamplePatternRecord()
            .then((record) =>
              openDocument({ id: record.id, type: 'visual', name: record.name, pattern: record })
            )
            .catch((err) => setMessage(err instanceof Error ? err.message : tr('Failed to load example'), 4000))
          break
      }
    }
    window.addEventListener(START_EVENT, onStart)
    return () => window.removeEventListener(START_EVENT, onStart)
  }, [newDocument, openDocument, setMessage, setNewDocumentModalOpen])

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
            src={`${import.meta.env.BASE_URL}patternsoft-icon.svg`}
            alt="PatternSoft"
            className="h-6 w-auto"
          />
        </div>

        {/* App menu: everything from the old File/Edit/View/Tools/Help menus, consolidated */}
        <details ref={openMenuRef} className="relative shrink-0">
          <summary
            className="list-none cursor-pointer w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 focus-outline"
            style={{ color: 'var(--color-text)' }}
            title={tr('Menu')}
            aria-label={tr('Menu')}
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
              {tr('New (Ctrl/Cmd+N)')}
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
              {tr('My patterns (Home)')}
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
              {tr('Open from file… (Ctrl/Cmd+O)')}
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
              {tr('Open from bundle…')}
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
              {tr('Save (Ctrl/Cmd+S)')}
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-50"
              disabled={!canSave || saving}
              onClick={() => void handleSaveAsFile()}
              role="menuitem"
            >
              {tr('Save as file…')}
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-50"
              disabled={!canSave || saving}
              onClick={() => void handleSaveAsBundle()}
              role="menuitem"
            >
              {tr('Export bundle…')}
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
              {tr('Undo (Ctrl/Cmd+Z)')}
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10 disabled:opacity-50"
              disabled={!docUndo?.canRedo}
              onClick={() => docUndo?.onRedo()}
              role="menuitem"
            >
              {tr('Redo (Ctrl/Cmd+Shift+Z)')}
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
                  {tr('Toggle timeline panel')}
                </button>
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
                  onClick={toggleInspectorPanel}
                  role="menuitem"
                >
                  {tr('Toggle inspector panel')}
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
              {kioskMode ? tr('Exit fullscreen') : tr('Fullscreen')}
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
                  name: 'My measurements',
                })
              }
              role="menuitem"
            >
              {tr('Measurements')}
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
              {tr('Settings')}
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 rounded text-small hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              onClick={() => setBiasCalcOpen(true)}
              role="menuitem"
            >
              {tr('Bias strip calculator')}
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
              {tr('Help (?)')}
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
              {tr('Take the tour')}
            </button>
          </div>
        </details>

        {/* Search / command trigger — the always-visible affordance for the same fuzzy command search Ctrl/Cmd+K already opens */}
        <button
          type="button"
          className="cmdbar-search"
          onClick={() => setCommandPaletteOpen(true)}
          title={tr('Search commands (Ctrl/Cmd+K)')}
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
          <span className="label">{tr('Search commands, tools, patterns…')}</span>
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
            aria-label={tr('Mode')}
            style={{ marginLeft: 'var(--space-1)' }}
          >
            {(
              [
                { mode: 'draft', label: tr('Draft'), title: tr('Draw and edit your pattern pieces') },
                { mode: 'grade', label: tr('Sizes'), title: tr('Compare and grade sizes side by side') },
                { mode: 'layout', label: tr('Cutting layout'), title: tr('Arrange pieces on your fabric width to see how much fabric you need') },
              ] as const
            ).map((t) => (
              <button
                key={t.mode}
                type="button"
                className="mode-tab"
                title={t.title}
                disabled={activeDocument?.type !== 'visual'}
                aria-pressed={canvasViewMode === t.mode || (t.mode === 'draft' && canvasViewMode === 'detail')}
                onClick={() => setCanvasViewMode(t.mode)}
              >
                {t.label}
              </button>
            ))}
          </nav>
        )}

        <div className="flex-1" />

        {activeDocument?.type === 'visual' && (
          <button
            type="button"
            className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
            style={{ color: 'var(--color-text-muted)' }}
            title={tr('Version history — a per-pattern timeline, not a property of the current selection')}
            aria-label={tr('Version history')}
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
          title={tr('Undo (Ctrl/Cmd+Z)')}
          aria-label={tr('Undo')}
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
          title={tr('Redo (Ctrl/Cmd+Shift+Z)')}
          aria-label={tr('Redo')}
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
              title={timelinePanelOpen ? tr('Hide pieces panel') : tr('Show pieces panel')}
              aria-label={
                timelinePanelOpen ? tr('Hide pieces panel') : tr('Show pieces panel')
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
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M9 4v16" />
                {timelinePanelOpen && <path d="M5.5 8h1.5M5.5 11h1.5M5.5 14h1.5" />}
              </svg>
            </button>
            <button
              type="button"
              onClick={toggleInspectorPanel}
              className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
              style={{ color: 'var(--color-text-muted)' }}
              title={
                inspectorPanelOpen ? tr('Hide properties panel') : tr('Show properties panel')
              }
              aria-label={
                inspectorPanelOpen ? tr('Hide properties panel') : tr('Show properties panel')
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
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M15 4v16" />
                {inspectorPanelOpen && <path d="M17 8h1.5M17 11h1.5M17 14h1.5" />}
              </svg>
            </button>
          </>
        )}
        <button
          ref={helpTriggerRef}
          type="button"
          className="shrink-0 w-8 h-8 rounded flex items-center justify-center hover:bg-[var(--color-gray-200)] dark:hover:bg-white/10"
          style={{ color: 'var(--color-text-muted)' }}
          title={tr('Keyboard shortcuts (?)')}
          aria-label={tr('Help')}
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

        {activeDocument?.type === 'visual' && (
          <details ref={printMenuRef} className="relative shrink-0">
            <summary
              className="list-none cursor-pointer btn-secondary flex items-center text-small focus-outline"
              style={{ gap: 6, padding: '5px 10px', borderRadius: 'var(--input-radius)' }}
              title={tr('Print at home or export for a print shop / cutting machine')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M6 9V3h12v6" />
                <rect x="3" y="9" width="18" height="8" rx="2" />
                <path d="M6 14h12v7H6z" />
              </svg>
              {tr('Print & export')}
            </summary>
            <div className="absolute right-0 top-full z-50 mt-1 panel-chrome dropdown-menu" role="menu" style={{ width: 280 }}>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                style={{ padding: '8px 12px' }}
                onClick={() => {
                  if (printMenuRef.current) printMenuRef.current.open = false
                  window.dispatchEvent(new CustomEvent('patternsoft-request-print'))
                }}
              >
                <span className="block font-medium">{tr('Print at home…')}</span>
                <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  {tr('Tiled pages for A4 or Letter, with a test square to check the scale.')}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                style={{ padding: '8px 12px' }}
                onClick={() => {
                  if (printMenuRef.current) printMenuRef.current.open = false
                  window.dispatchEvent(new CustomEvent('patternsoft-request-export'))
                }}
              >
                <span className="block font-medium">{tr('Export file…')}</span>
                <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  {tr('PDF, SVG or DXF — for copy shops, projectors and cutting machines.')}
                </span>
              </button>
            </div>
          </details>
        )}

        <UpdateBadge />

        {dirty && !saving && (
          <span
            className="text-small shrink-0"
            style={{ color: 'var(--color-text-muted)' }}
            aria-live="polite"
          >
            {tr('Unsaved')}
          </span>
        )}
        {(canSave || dirty || isPatternEditorDocument(activeDocument?.type)) && (
          <button
            type="button"
            className="btn-primary px-3 py-1.5 text-small shrink-0"
            title={tr('Save (Ctrl/Cmd+S)')}
            disabled={!canSave || saving}
            onClick={() => requestSave()}
          >
            {saving ? tr('Saving…') : tr('Save')}
          </button>
        )}
      </div>

      <input
        ref={openFileRef}
        type="file"
        accept=".json,.patternsoft.json,application/json,.sm2d,.val"
        className="sr-only"
        aria-label={tr('Open PatternSoft project file')}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (!file) return
          const reader = new FileReader()
          reader.onload = () => {
            try {
              if (isSeamlyPatternName(file.name)) setSeamlyRequest({ xml: String(reader.result ?? ''), fileName: file.name, path: null })
              else parseAndOpenProject(String(reader.result ?? ''), null)
            } catch (err) {
              const msg =
                err instanceof Error
                  ? err.message
                  : tr('Failed to open project file')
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
        aria-label={tr('Open PatternSoft bundle')}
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
                err instanceof Error ? err.message : tr('Failed to open bundle')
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
            setBlockPreset(undefined)
            setBlockModalOpen(true)
            return
          }
          if (type === 'blank') {
            newDocument('visual')
            return
          }
          newDocument(type)
        }}
      />
      <DraftFromMeasurementsDialog
        open={blockModalOpen}
        initialBlock={blockPreset}
        initialProfileId={profilePreset}
        onClose={() => {
          setBlockModalOpen(false)
          setProfilePreset(undefined)
        }}
      />
      <SeamlyImportDialog
        request={seamlyRequest}
        onClose={() => setSeamlyRequest(null)}
        createId={() => createId('seamly')}
        onOpen={(record, doc) => {
          setSeamlyRequest(null)
          openDocument({ id: record.id, type: 'visual', name: record.name, pattern: record })
          const skipped = doc.result.skippedPieces.length
          setMessage(
            skipped
              ? tr('Opened {0} pieces from {1}; {2} could not be drafted.', doc.result.pieces.length, record.name, skipped)
              : tr('Opened {0} pieces from {1}.', doc.result.pieces.length, record.name),
            4000
          )
        }}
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
          if (choice.kind === 'shape') {
            setGeneratorPreset(choice.shape)
            newDocument('generator')
            return
          }
          if (choice.kind === 'garment') {
            const block = getBlock(choice.blockId)
            const { pieces, grading } = createStandardSizedPattern(block.id)
            const docId = createId('garment')
            const name = tr('{0} — sizes {1}–{2}', block.name, STANDARD_SIZES[0].id, STANDARD_SIZES[STANDARD_SIZES.length - 1].id)
            const now = new Date().toISOString()
            openDocument({
              id: docId,
              type: 'visual',
              name,
              pattern: {
                id: docId,
                type: 'visual',
                name,
                description: block.description,
                notes: '',
                tags: ['visual', 'multi-size', block.id],
                sizes: grading.sizes,
                thumbnailPath: null,
                projectPath: null,
                createdAt: now,
                updatedAt: now,
                visual: { pieces, grading },
              },
            })
            return
          }
          openVisualFromTemplate(choice.template, choice.size).catch((e) => {
            // If a template fails to load, keep UX simple and fall back to blank.
            const msg =
              e instanceof Error ? e.message : tr('Template failed to load')
            setMessage(tr('{0}. Opened a blank canvas instead.', msg), 3500)
            newDocument('visual')
          })
        }}
      />
    </header>
  )
}
