import { useEffect, useMemo } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import { useSave } from '../../context/SaveContext'
import { useUndoRedoContext } from '../../context/UndoRedoContext'
import { useLayoutUndoContext } from '../../context/LayoutUndoContext'
import { useCommandPalette } from '../../context/CommandPaletteContext'
import { useHelp } from '../../context/HelpContext'

export function CommandPaletteCommands() {
  const { registerCommands } = useCommandPalette()
  const {
    setNewDocumentModalOpen,
    setLeftPanelOpen,
    setActiveDocument,
    toggleLeftPanel,
    toggleRightPanel,
    activeDocument,
  } = useAppLayout()
  const { requestSave } = useSave()
  const { undoRedo } = useUndoRedoContext()
  const { layoutUndoRedo } = useLayoutUndoContext()
  const { openHelp } = useHelp()

  const docUndo =
    activeDocument?.type === 'visual'
      ? undoRedo
      : activeDocument?.type === 'layout'
        ? layoutUndoRedo
        : null

  const commands = useMemo(
    () => [
      {
        id: 'new',
        label: 'New document',
        shortcut: 'Ctrl+N',
        keywords: ['new', 'create'],
        run: () => setNewDocumentModalOpen(true),
      },
      {
        id: 'open-repo',
        label: 'Open from repository',
        keywords: ['open', 'repository', 'projects'],
        run: () => {
          setLeftPanelOpen(true)
          setActiveDocument('repository')
          setTimeout(() => document.getElementById('projects-search')?.focus(), 0)
        },
      },
      {
        id: 'open-file',
        label: 'Open from file…',
        shortcut: 'Ctrl+O',
        keywords: ['open', 'file'],
        run: () => window.dispatchEvent(new CustomEvent('patternsoft-open-file')),
      },
      {
        id: 'save',
        label: 'Save',
        shortcut: 'Ctrl+S',
        keywords: ['save'],
        run: () => requestSave(),
      },
      {
        id: 'export',
        label: 'Export…',
        keywords: ['export', 'pdf', 'svg'],
        run: () => window.dispatchEvent(new CustomEvent('patternsoft-request-export')),
      },
      {
        id: 'print',
        label: 'Print…',
        shortcut: 'Ctrl+P',
        keywords: ['print'],
        run: () => window.dispatchEvent(new CustomEvent('patternsoft-request-print')),
      },
      {
        id: 'undo',
        label: 'Undo',
        shortcut: 'Ctrl+Z',
        keywords: ['undo'],
        run: () => docUndo?.onUndo(),
      },
      {
        id: 'redo',
        label: 'Redo',
        shortcut: 'Ctrl+Shift+Z',
        keywords: ['redo'],
        run: () => docUndo?.onRedo(),
      },
      {
        id: 'toggle-left',
        label: 'Toggle left panel',
        keywords: ['panel', 'tools', 'projects'],
        run: toggleLeftPanel,
      },
      {
        id: 'toggle-right',
        label: 'Toggle right panel',
        keywords: ['panel', 'inspector', 'properties'],
        run: toggleRightPanel,
      },
      {
        id: 'help',
        label: 'Help',
        shortcut: '?',
        keywords: ['help', 'shortcuts'],
        run: () => openHelp(),
      },
    ],
    [
      setNewDocumentModalOpen,
      setLeftPanelOpen,
      setActiveDocument,
      toggleLeftPanel,
      toggleRightPanel,
      requestSave,
      docUndo,
      openHelp,
    ]
  )

  useEffect(() => {
    registerCommands(commands)
  }, [registerCommands, commands])

  return null
}
