import { useEffect, useMemo, useState } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import { useStatusBarActions } from '../../context/StatusBarContext'
import { useVisualSelection } from '../../context/VisualSelectionContext'
import { useSettings } from '../../context/SettingsContext'
import { updatePattern } from '../../services/repository'
import { getSegmentLengthMm, angleAtPointDeg } from '../../services/visualEngine'
import { formatLengthMm } from '../../utils/units'

export function PropertiesPanelContent() {
  const { activeDocument, updateDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const { selection } = useVisualSelection()
  const { settings } = useSettings()

  const pattern = activeDocument?.pattern ?? null
  const canEditNotes = Boolean(pattern?.id)
  const isVisual = activeDocument?.type === 'visual'

  const initialNotes = useMemo(() => pattern?.notes ?? '', [pattern?.id, pattern?.notes])
  const initialTags = useMemo(() => (pattern?.tags ?? []).join(', '), [pattern?.id, pattern?.tags])
  const [notesDraft, setNotesDraft] = useState(initialNotes)
  const [tagsDraft, setTagsDraft] = useState(initialTags)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setNotesDraft(initialNotes)
    setTagsDraft(initialTags)
  }, [initialNotes, initialTags])

  const segmentLength = useMemo(() => {
    if (!isVisual || selection.selectedSegmentIndex == null || !selection.piece) return null
    return getSegmentLengthMm(selection.piece, selection.selectedSegmentIndex)
  }, [isVisual, selection.piece, selection.selectedSegmentIndex])

  const pointAngle = useMemo(() => {
    if (!isVisual || selection.selectedPointIds.length !== 1 || !selection.piece) return null
    const idx = selection.piece.points.findIndex((p) => p.id === selection.selectedPointIds[0])
    if (idx < 0) return null
    return angleAtPointDeg(selection.piece.points, selection.piece.closed ?? false, idx)
  }, [isVisual, selection.piece, selection.selectedPointIds])

  const selectedPoint = useMemo(() => {
    if (!isVisual || selection.selectedPointIds.length !== 1 || !selection.piece) return null
    return selection.piece.points.find((p) => p.id === selection.selectedPointIds[0]) ?? null
  }, [isVisual, selection.piece, selection.selectedPointIds])

  if (!canEditNotes && !(isVisual && (segmentLength != null || pointAngle != null || selectedPoint))) {
    return (
      <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
        Select an object to view properties, grading, or curve handles.
      </p>
    )
  }

  const parseTags = (input: string): string[] => {
    const raw = (input ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    const seen = new Set<string>()
    const out: string[] = []
    for (const t of raw) {
      const key = t.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push(t)
    }
    return out
  }

  const currentTags = pattern?.tags ?? []
  const nextTags = parseTags(tagsDraft ?? '')
  const tagsChanged = currentTags.join('\u0000') !== nextTags.join('\u0000')
  const notesChanged = (notesDraft ?? '') !== (pattern?.notes ?? '')
  const changed = notesChanged || tagsChanged

  return (
    <div className="flex flex-col gap-3">
      {isVisual && (segmentLength != null || pointAngle != null || selectedPoint) && (
        <div className="panel-chrome p-3 space-y-2">
          <h3 className="text-panel-title">Selection</h3>
          {segmentLength != null && (
            <p className="text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>Segment length: </span>
              <span className="font-mono">{formatLengthMm(segmentLength, settings.units)}</span>
            </p>
          )}
          {selectedPoint && (
            <p className="text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>Point: </span>
              <span className="font-mono">
                x = {formatLengthMm(selectedPoint.x, settings.units)}, y = {formatLengthMm(selectedPoint.y, settings.units)}
              </span>
            </p>
          )}
          {pointAngle != null && (
            <p className="text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>Angle at point: </span>
              <span className="font-mono">{pointAngle.toFixed(1)}°</span>
            </p>
          )}
        </div>
      )}
      {canEditNotes && (
        <>
      <div>
        <h3 className="text-panel-title">Pattern metadata</h3>
        <p className="text-small mt-1" style={{ color: 'var(--color-text-muted)' }}>
          Saved with this pattern in the repository.
        </p>
      </div>

      <label className="block">
        <span className="block text-small font-medium mb-1">Tags</span>
        <input
          className="input-base w-full px-3 py-2 text-small"
          value={tagsDraft}
          onChange={(e) => setTagsDraft(e.target.value)}
          placeholder="e.g. blouse, woven, test"
          aria-label="Pattern tags"
        />
        <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
          Comma-separated. Used by search.
        </p>
      </label>

      <textarea
        className="input-base w-full px-3 py-2 text-small"
        rows={8}
        value={notesDraft}
        onChange={(e) => setNotesDraft(e.target.value)}
        placeholder="Add notes for this pattern…"
        aria-label="Pattern notes"
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn-primary px-3 py-2 text-small"
          disabled={!changed || saving}
          onClick={async () => {
            if (!pattern?.id || saving) return
            setSaving(true)
            try {
              const nextNotes = notesDraft ?? ''
              const nextTags2 = parseTags(tagsDraft ?? '')
              await updatePattern(pattern.id, { notes: nextNotes, tags: nextTags2 })
              if (activeDocument?.id) {
                updateDocument(activeDocument.id, { pattern: { ...pattern, notes: nextNotes, tags: nextTags2 } })
              }
              setMessage('Saved.', 2000)
            } catch (e) {
              const msg = e instanceof Error ? e.message : 'Failed to save'
              setMessage(msg, 3500)
            } finally {
              setSaving(false)
            }
          }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          className="btn-secondary px-3 py-2 text-small"
          disabled={!changed || saving}
          onClick={() => {
            setNotesDraft(pattern?.notes ?? '')
            setTagsDraft((pattern?.tags ?? []).join(', '))
          }}
        >
          Revert
        </button>
      </div>
        </>
      )}
    </div>
  )
}

