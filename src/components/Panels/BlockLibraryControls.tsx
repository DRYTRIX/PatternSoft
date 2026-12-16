/**
 * "Save as block" / "Insert block" controls for the Visual editor's piece
 * toolbar — extracted out of VisualView.tsx (see the project's code-health
 * pass) since it's a small, fully self-contained slice: it only touches the
 * block library and piece-insertion, not drafting-tool state.
 */
import type { Dispatch, SetStateAction } from 'react'
import type { GradingTable, PatternPiece } from '../../types/visual'
import { addBlock, createBlockId, listBlocks, type BlockLibraryRecord } from '../../services/blockLibraryRepository'
import { clonePieceWithNewIds } from '../../services/pieceClone'
import type { PromptState } from '../../views/VisualView'
import { t } from '../../i18n'

export interface BlockLibraryControlsProps {
  piece: PatternPiece | undefined
  pieces: PatternPiece[]
  activePieceIndex: number
  grading: GradingTable
  blockLibrary: BlockLibraryRecord[]
  setBlockLibrary: Dispatch<SetStateAction<BlockLibraryRecord[]>>
  pushSnapshot: (pieces: PatternPiece[], grading: GradingTable) => void
  setPieces: Dispatch<SetStateAction<PatternPiece[]>>
  setActivePieceIndex: Dispatch<SetStateAction<number>>
  setMessage: (message: string | null, durationMs?: number) => void
  setPromptState: Dispatch<SetStateAction<PromptState | null>>
}

export function BlockLibraryControls({
  piece,
  pieces,
  activePieceIndex,
  grading,
  blockLibrary,
  setBlockLibrary,
  pushSnapshot,
  setPieces,
  setActivePieceIndex,
  setMessage,
  setPromptState,
}: BlockLibraryControlsProps) {
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!piece) return
          setPromptState({
            title: t('Save as block'),
            message: t('Saves the active piece’s current shape to your block library for reuse in other projects.'),
            defaultValue: piece.name || 'Block',
            submitLabel: t('Save'),
            validate: (v) => (v.trim() ? null : t('Name is required')),
            onSubmit: async (value) => {
              setPromptState(null)
              if (!value?.trim()) return
              const now = new Date().toISOString()
              await addBlock({
                id: createBlockId(),
                name: value.trim(),
                createdAt: now,
                updatedAt: now,
                piece: clonePieceWithNewIds(piece, { name: value.trim() }),
              })
              setBlockLibrary(await listBlocks())
              setMessage(t('Saved "{0}" to block library.', value.trim()), 2200)
            },
            onCancel: () => setPromptState(null),
          })
        }}
        className="btn-secondary px-2 py-1 text-small"
        title={t('Save active piece to your block library')}
      >
        {t('Save as block')}
      </button>
      <select
        className="input-base px-2 py-1 text-small"
        style={{ maxWidth: '160px' }}
        aria-label={t('Insert block from library')}
        value=""
        disabled={!blockLibrary.length}
        title={blockLibrary.length ? t('Insert a saved block as a new piece') : t('No saved blocks — use "Save as block" first')}
        onChange={(e) => {
          const id = e.target.value
          if (!id) return
          e.target.value = ''
          const block = blockLibrary.find((b) => b.id === id)
          if (!block) return
          pushSnapshot(pieces, grading)
          const copy = clonePieceWithNewIds(block.piece)
          setPieces((prev) => {
            const next = [...prev]
            next.splice(activePieceIndex + 1, 0, copy)
            return next
          })
          setActivePieceIndex((i) => i + 1)
          setMessage(t('Inserted block "{0}".', block.name), 1800)
        }}
      >
        <option value="">{t('Insert block…')}</option>
        {blockLibrary.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </>
  )
}
