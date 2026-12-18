import { useEffect, useMemo } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import { useSave } from '../../context/SaveContext'
import { useUndoRedoContext } from '../../context/UndoRedoContext'
import { useLayoutUndoContext } from '../../context/LayoutUndoContext'
import { useCommandPalette } from '../../context/CommandPaletteContext'
import { useHelp } from '../../context/HelpContext'
import { useInspectorSlots } from '../../context/InspectorSlotsContext'
import { useSettings } from '../../context/SettingsContext'
import { checkForUpdates, openUpdateDialog } from '../../services/updates'
import { VISUAL_TOOL_HINTS, VISUAL_TOOL_LABELS, type VisualTool } from '../../context/VisualEditorContext'
import { t } from '../../i18n'

/** Words a sewist might type for each tool, besides its name. */
const TOOL_WORDS: Partial<Record<VisualTool, string[]>> = {
  grainline: ['grain', 'straight of grain', 'selvedge'],
  notch: ['notch', 'balance mark', 'match'],
  dart: ['dart', 'shaping', 'suppression'],
  offset: ['seam allowance', 'sa', 'allowance', 'hem'],
  measure: ['measure', 'tape', 'length', 'distance'],
  annotate: ['note', 'text', 'label'],
  curve: ['curve', 'shape', 'round'],
  addPoint: ['point', 'split edge'],
  rectangle: ['rectangle', 'waistband', 'tie', 'pocket'],
  line: ['line', 'straight'],
  compass: ['circle', 'radius', 'arc'],
}
const PALETTE_TOOLS: VisualTool[] = ['select', 'addPoint', 'curve', 'line', 'rectangle', 'grainline', 'notch', 'dart', 'offset', 'measure', 'annotate', 'constrainedPoint', 'perpendicular', 'bisect', 'compass']

export function CommandPaletteCommands() {
  const { registerCommands } = useCommandPalette()
  const {
    setNewDocumentModalOpen,
    setActiveDocument,
    toggleTimelinePanel,
    toggleInspectorPanel,
    activeDocument,
    openDocument,
  } = useAppLayout()
  const { requestSave } = useSave()
  const { undoRedo } = useUndoRedoContext()
  const { layoutUndoRedo } = useLayoutUndoContext()
  const { openHelp } = useHelp()
  const { canvasViewMode, setCanvasViewMode, setHistoryDrawerOpen } = useInspectorSlots()
  const { settings, updateSettings } = useSettings()
  const isPattern = activeDocument?.type === 'visual'

  // Layout is a mode within the visual editor now, not a separate document type, so its undo
  // stack is selected by canvasViewMode rather than activeDocument.type.
  const docUndo =
    activeDocument?.type === 'visual'
      ? (canvasViewMode === 'layout' ? layoutUndoRedo : undoRedo)
      : null

  const commands = useMemo(
    () => [
      {
        id: 'new',
        label: t('New pattern…'),
        shortcut: 'Ctrl+N',
        keywords: ['new', 'create'],
        run: () => setNewDocumentModalOpen(true),
      },
      {
        id: 'open-repo',
        label: t('Go to my patterns (Home)'),
        keywords: ['open', 'repository', 'projects'],
        run: () => {
          setActiveDocument('repository')
          setTimeout(() => document.getElementById('projects-search')?.focus(), 0)
        },
      },
      {
        id: 'open-file',
        label: t('Open from file…'),
        shortcut: 'Ctrl+O',
        keywords: ['open', 'file'],
        run: () => window.dispatchEvent(new CustomEvent('patternsoft-open-file')),
      },
      {
        id: 'save',
        label: t('Save'),
        shortcut: 'Ctrl+S',
        keywords: ['save'],
        run: () => requestSave(),
      },
      {
        id: 'export',
        label: t('Export file…'),
        keywords: ['export', 'pdf', 'svg'],
        run: () => window.dispatchEvent(new CustomEvent('patternsoft-request-export')),
      },
      ...(isPattern
        ? [
            {
              id: 'change-measurements',
              label: t('Change measurements…'),
              keywords: ['measurements', 'redraft', 'waist', 'hip', 'bust', 'resize', 'my size', 'fit'],
              run: () => window.dispatchEvent(new CustomEvent('patternsoft-request-change-measurements')),
            },
          ]
        : []),
      ...(isPattern
        ? [
            {
              id: 'add-piece',
              label: t('Add a piece…'),
              keywords: ['new piece', 'waistband', 'binding', 'bias', 'pocket', 'flounce', 'ruffle', 'sleeve', 'circle skirt'],
              run: () => window.dispatchEvent(new CustomEvent('patternsoft-request-add-piece')),
            },
            {
              id: 'make-facing',
              label: t('Make a facing for this piece…'),
              keywords: ['facing', 'neckline', 'armhole', 'all-in-one', 'finish edge'],
              run: () => window.dispatchEvent(new CustomEvent('patternsoft-request-facing')),
            },
            {
              id: 'make-opening',
              label: t('Buttons or zip on this piece…'),
              keywords: ['opening', 'buttons', 'buttonholes', 'zip', 'zipper', 'closure', 'placket'],
              run: () => window.dispatchEvent(new CustomEvent('patternsoft-request-opening')),
            },
          ]
        : []),
      {
        id: 'print',
        label: t('Print at home…'),
        shortcut: 'Ctrl+P',
        keywords: ['print'],
        run: () => window.dispatchEvent(new CustomEvent('patternsoft-request-print')),
      },
      {
        id: 'undo',
        label: t('Undo'),
        shortcut: 'Ctrl+Z',
        keywords: ['undo'],
        run: () => docUndo?.onUndo(),
      },
      {
        id: 'redo',
        label: t('Redo'),
        shortcut: 'Ctrl+Shift+Z',
        keywords: ['redo'],
        run: () => docUndo?.onRedo(),
      },
      {
        id: 'toggle-left',
        label: t('Show / hide pieces panel'),
        keywords: ['panel', 'timeline', 'history'],
        run: toggleTimelinePanel,
      },
      {
        id: 'toggle-right',
        label: t('Show / hide properties panel'),
        keywords: ['panel', 'inspector', 'properties'],
        run: toggleInspectorPanel,
      },
      {
        id: 'help',
        label: t('Help'),
        shortcut: '?',
        keywords: ['help', 'shortcuts'],
        run: () => openHelp(),
      },
      {
        id: 'measurement-manager',
        label: t('Measurement sets (advanced)'),
        keywords: ['measurements', 'library', 'sizes'],
        run: () => openDocument({ id: 'measurement-manager', type: 'measurementManager', name: 'My measurements' }),
      },
      {
        id: 'settings',
        label: t('Settings'),
        keywords: ['preferences', 'options', 'privacy', 'usage statistics', 'paper size', 'grid'],
        run: () => openDocument({ id: 'settings', type: 'settings', name: 'Settings' }),
      },
      {
        id: 'check-updates',
        label: t('Check for updates'),
        keywords: ['update', 'new version', 'upgrade', 'download', 'what\'s new', 'release notes', 'about'],
        run: () => {
          // The result shows under Settings → About; a newer version opens its notes straight away.
          openDocument({ id: 'settings', type: 'settings', name: 'Settings' })
          void checkForUpdates({ manual: true }).then((st) => {
            if (st.info) openUpdateDialog()
          })
        },
      },
      {
        id: 'units',
        label: settings.units === 'in' ? t('Show lengths in centimetres') : t('Show lengths in inches'),
        keywords: ['units', 'inches', 'cm', 'centimetres', 'metric', 'imperial'],
        run: () => updateSettings({ units: settings.units === 'in' ? 'cm' : 'in' }),
      },
      {
        id: 'theme',
        label: t('Switch light / dark look'),
        keywords: ['dark mode', 'light mode', 'theme', 'night'],
        run: () => {
          const dark = settings.theme === 'dark' || settings.theme === 'dark-dim' || (settings.theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
          updateSettings({ theme: dark ? 'light' : 'dark' })
        },
      },
      // Only listed while a visual pattern is open — its content is rendered by VisualView,
      // so the drawer has nothing to attach to otherwise.
      ...(isPattern
        ? PALETTE_TOOLS.map((tool) => ({
            id: `tool-${tool}`,
            label: t('Tool: {0}', VISUAL_TOOL_LABELS[tool]),
            hint: VISUAL_TOOL_HINTS[tool],
            keywords: ['tool', ...(TOOL_WORDS[tool] ?? [])],
            run: () => {
              setCanvasViewMode('draft')
              window.dispatchEvent(new CustomEvent('patternsoft-set-tool', { detail: tool }))
            },
          }))
        : []),
      ...(isPattern
        ? [
            { id: 'view-draft', label: t('Go to Draft (edit the pieces)'), keywords: ['draft', 'edit', 'pieces'], run: () => setCanvasViewMode('draft') },
            { id: 'view-sizes', label: t('Go to Sizes (all sizes nested)'), keywords: ['sizes', 'grade', 'grading', 'nest'], run: () => setCanvasViewMode('grade') },
            { id: 'view-layout', label: t('Go to Cutting layout'), keywords: ['cutting', 'layout', 'fabric', 'yardage', 'how much fabric'], run: () => setCanvasViewMode('layout') },
            { id: 'add-sizes', label: t('Add or remove sizes…'), keywords: ['sizes', 'grade', 'grading', 'size'], run: () => window.dispatchEvent(new CustomEvent('patternsoft-open-sizes')) },
          ]
        : []),
      ...(isPattern
        ? [
            {
              id: 'version-history',
              label: t('Open version history'),
              keywords: ['history', 'versions', 'snapshots', 'restore'],
              run: () => setHistoryDrawerOpen(true),
            },
          ]
        : []),
    ],
    [
      setNewDocumentModalOpen,
      setActiveDocument,
      toggleTimelinePanel,
      toggleInspectorPanel,
      requestSave,
      docUndo,
      openHelp,
      openDocument,
      setHistoryDrawerOpen,
      isPattern,
      setCanvasViewMode,
      settings.units,
      settings.theme,
      updateSettings,
    ]
  )

  useEffect(() => {
    registerCommands(commands)
  }, [registerCommands, commands])

  return null
}
