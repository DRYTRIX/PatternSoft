import { useState, useCallback } from 'react'
import { DialogShell } from './DialogShell'
import { BlockMeasurementForm } from './BlockMeasurementForm'
import type { MeasurementProfile } from '../types/measurementProfile'
import { DEFAULT_MEASUREMENT_PROFILE } from '../types/measurementProfile'
import { generateSleeveBlock } from '../services/blockGenerators/sleeveBlock'
import { createEmptyGrading } from '../services/visualDefaults'
import type { PatternRecord } from '../services/repository'
import { useAppLayout } from '../context/AppLayoutContext'
import { useStatusBarActions } from '../context/StatusBarContext'

const BLOCK_KINDS = [{ id: 'sleeve' as const, label: 'Sleeve block' }]
type BlockKindId = (typeof BLOCK_KINDS)[number]['id']

export interface BlockTemplateModalProps {
  open: boolean
  onClose: () => void
  createId?: (prefix: string) => string
}

const SINGLE_SIZE_GRADING = createEmptyGrading(['One'], 'One')

export function BlockTemplateModal({
  open,
  onClose,
  createId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
}: BlockTemplateModalProps) {
  const { openDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const [blockKind, setBlockKind] = useState<BlockKindId>('sleeve')
  const [profile, setProfile] = useState<MeasurementProfile>(() => ({ ...DEFAULT_MEASUREMENT_PROFILE }))

  const handleGenerate = useCallback(() => {
    const piece = generateSleeveBlock(profile, {
      seamAllowanceMm: 10,
      name: blockKind === 'sleeve' ? 'Sleeve block' : 'Block',
    })
    const docId = createId('block')
    const name = blockKind === 'sleeve' ? 'Sleeve block' : 'Block'
    const now = new Date().toISOString()
    const record: PatternRecord = {
      id: docId,
      type: 'visual',
      name,
      description: 'Generated from block template',
      notes: '',
      tags: ['visual', 'block', blockKind],
      sizes: SINGLE_SIZE_GRADING.sizes,
      thumbnailPath: null,
      projectPath: null,
      createdAt: now,
      updatedAt: now,
      visual: { pieces: [piece], grading: SINGLE_SIZE_GRADING },
    }
    openDocument({ id: docId, type: 'visual', name, pattern: record })
    setMessage('Block opened in visual editor.', 2200)
    onClose()
  }, [profile, blockKind, createId, openDocument, onClose, setMessage])

  if (!open) return null

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      header="From block"
      maxWidth="max-w-md"
      ariaLabel="Create pattern from block template"
    >
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor="block-kind" className="block text-small font-medium mb-1">
            Block type
          </label>
          <select
            id="block-kind"
            className="input-base px-3 py-2 text-small w-full max-w-xs"
            value={blockKind}
            onChange={(e) => setBlockKind(e.target.value as BlockKindId)}
            aria-label="Block type"
          >
            {BLOCK_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </div>

        <BlockMeasurementForm
          profile={profile}
          onChange={setProfile}
          onGenerate={handleGenerate}
          showPreset={true}
          submitLabel="Generate and open in editor"
        />
      </div>
    </DialogShell>
  )
}
