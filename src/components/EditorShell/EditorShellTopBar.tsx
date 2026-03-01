import { useAppLayout } from '../../context/AppLayoutContext'
import { useUndoRedoContext } from '../../context/UndoRedoContext'
import { useLayoutUndoContext } from '../../context/LayoutUndoContext'
import { useSave } from '../../context/SaveContext'

export interface EditorShellTopBarProps {
  /** Command palette trigger (e.g. button or no-op for PR#3) */
  onCommandPalette?: () => void
}

export function EditorShellTopBar({ onCommandPalette }: EditorShellTopBarProps) {
  const { activeDocument, toggleLeftPanel, toggleRightPanel } = useAppLayout()
  const { undoRedo } = useUndoRedoContext()
  const { layoutUndoRedo } = useLayoutUndoContext()
  const { requestSave, canSave, saving } = useSave()

  const docUndo =
    activeDocument?.type === 'visual'
      ? undoRedo
      : activeDocument?.type === 'layout'
        ? layoutUndoRedo
        : null

  return (
    <div
      className="flex items-center gap-2 shrink-0 h-[var(--top-bar-height)] px-3 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
      role="toolbar"
      aria-label="Editor actions"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="btn-secondary px-2 py-1.5 text-[var(--text-xs)]"
          disabled={!docUndo?.canUndo}
          onClick={() => docUndo?.onUndo()}
          title="Undo (Ctrl/Cmd+Z)"
          aria-label="Undo"
        >
          Undo
        </button>
        <button
          type="button"
          className="btn-secondary px-2 py-1.5 text-[var(--text-xs)]"
          disabled={!docUndo?.canRedo}
          onClick={() => docUndo?.onRedo()}
          title="Redo (Ctrl/Cmd+Shift+Z)"
          aria-label="Redo"
        >
          Redo
        </button>
      </div>
      <span className="w-px h-4 bg-[var(--color-border)]" aria-hidden />
      <button
        type="button"
        className="btn-primary px-3 py-1.5 text-[var(--text-xs)]"
        disabled={!canSave || saving}
        onClick={() => requestSave()}
        aria-label="Save"
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
      <span className="w-px h-4 bg-[var(--color-border)]" aria-hidden />
      <button
        type="button"
        className="btn-secondary px-2 py-1.5 text-[var(--text-xs)]"
        onClick={() => window.dispatchEvent(new CustomEvent('patternsoft-request-export'))}
        title="Export…"
        aria-label="Export"
      >
        Export…
      </button>
      <button
        type="button"
        className="btn-secondary px-2 py-1.5 text-[var(--text-xs)]"
        onClick={() => window.dispatchEvent(new CustomEvent('patternsoft-request-print'))}
        title="Print… (Ctrl/Cmd+P)"
        aria-label="Print"
      >
        Print…
      </button>
      {onCommandPalette && (
        <>
          <span className="flex-1" />
          <button
            type="button"
            className="btn-secondary px-2 py-1.5 text-[var(--text-xs)]"
            onClick={onCommandPalette}
            title="Command palette (Ctrl/Cmd+K)"
            aria-label="Command palette"
          >
            ⌘K
          </button>
        </>
      )}
      <span className="flex-1" />
      <button
        type="button"
        className="btn-secondary px-2 py-1.5 text-[var(--text-xs)]"
        onClick={toggleLeftPanel}
        aria-label="Toggle tools panel"
        title="Toggle left panel"
      >
        Tools
      </button>
      <button
        type="button"
        className="btn-secondary px-2 py-1.5 text-[var(--text-xs)]"
        onClick={toggleRightPanel}
        aria-label="Toggle inspector"
        title="Toggle right panel"
      >
        Inspector
      </button>
    </div>
  )
}
