import { useEffect, useMemo, useState } from 'react'
import { useAppLayout } from '../../context/AppLayoutContext'
import { useStatusBarActions } from '../../context/StatusBarContext'
import { useVisualSelection } from '../../context/VisualSelectionContext'
import { useVisualActions } from '../../context/VisualActionsContext'
import { useSettings } from '../../context/SettingsContext'
import { updatePattern } from '../../services/repository'
import {
  getSegmentLengthMm,
  angleAtPointDeg,
  getSegmentRadiusMm,
  getEffectiveSeamAllowance,
  setSegmentLengthMm,
  setAngleAtVertexDeg,
  getPieceAreaMm,
  joinSegments,
  setSegmentAsArc,
  setSegmentAsLine,
} from '../../services/visualEngine'
import { formatLengthMm } from '../../utils/units'
import { formatPieceLabel } from '../../utils/pieceLabel'
import { validateForProduction } from '../../services/validation'
import type { NotchType, PatternPiece, GradingTable } from '../../types/visual'
import { ValidationPanel } from '../ValidationPanel'
import { EmptyState } from '../EmptyState'
import { labelForMeasurementKey } from '../../services/measurements/labels'
import type { Pattern } from '../../types/pattern'

export function PropertiesPanelContent() {
  const { activeDocument, updateDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const { selection } = useVisualSelection()
  const { actions: visualActions } = useVisualActions()
  const { settings } = useSettings()

  const pattern = activeDocument?.pattern ?? null
  const canEditNotes = Boolean(pattern?.id)
  const isVisual = activeDocument?.type === 'visual'
  const isParametric = activeDocument?.type === 'parametric'
  const parametricData = pattern?.type === 'parametric' ? (pattern as Pattern).parametric : null
  const measurementSets = parametricData?.measurementSets ?? []

  const initialNotes = useMemo(() => pattern?.notes ?? '', [pattern?.id, pattern?.notes])
  const initialTags = useMemo(() => (pattern?.tags ?? []).join(', '), [pattern?.id, pattern?.tags])
  const [notesDraft, setNotesDraft] = useState(initialNotes)
  const [tagsDraft, setTagsDraft] = useState(initialTags)
  const [saving, setSaving] = useState(false)
  const [moveDx, setMoveDx] = useState('')
  const [moveDy, setMoveDy] = useState('')
  const [rotateAngle, setRotateAngle] = useState('')

  useEffect(() => {
    setNotesDraft(initialNotes)
    setTagsDraft(initialTags)
  }, [initialNotes, initialTags])

  const segmentLength = useMemo(() => {
    if (!isVisual || selection.selectedSegmentIndex == null || !selection.piece) return null
    return getSegmentLengthMm(selection.piece, selection.selectedSegmentIndex)
  }, [isVisual, selection.piece, selection.selectedSegmentIndex])

  const segmentRadius = useMemo(() => {
    if (!isVisual || selection.selectedSegmentIndex == null || !selection.piece) return null
    return getSegmentRadiusMm(selection.piece, selection.selectedSegmentIndex)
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

  const selectedPointIndex = useMemo(() => {
    if (!selection.piece || selection.selectedPointIds.length !== 1) return null
    const idx = selection.piece.points.findIndex((p) => p.id === selection.selectedPointIds[0])
    return idx >= 0 ? idx : null
  }, [selection.piece, selection.selectedPointIds])

  const seamAllowanceStatus = useMemo(() => {
    if (!isVisual || !selection.piece) return null
    return getEffectiveSeamAllowance(selection.piece)
  }, [isVisual, selection.piece])

  const pieceArea = useMemo(() => {
    if (!isVisual || !selection.piece || !selection.piece.closed) return null
    return getPieceAreaMm(selection.piece)
  }, [isVisual, selection.piece])

  const validationResult = useMemo(() => {
    if (!isVisual || !pattern?.visual) return null
    const v = pattern.visual as { pieces?: PatternPiece[]; grading?: GradingTable }
    const pieces = Array.isArray(v.pieces) ? v.pieces : []
    const grading = v.grading ?? { sizes: [], baseSize: '', deltas: {}, rules: [] }
    return validateForProduction(pieces, grading)
  }, [isVisual, pattern?.visual])

  const hasSelection =
    isVisual &&
    (segmentLength != null ||
      segmentRadius != null ||
      pointAngle != null ||
      selectedPoint != null ||
      pieceArea != null ||
      (selection.selectedPointIds?.length ?? 0) > 0 ||
      (selection.selectedNotchIds?.length ?? 0) > 0)

  const hasParametricMeasurements = isParametric && measurementSets.length > 0

  if (!canEditNotes && !hasSelection && !hasParametricMeasurements) {
    return (
      <EmptyState
        compact
        title="Select an object to view properties, grading, or curve handles."
      />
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
      {isVisual && (
        <ValidationPanel
          result={validationResult}
          showValidateButton={false}
          onJumpToIssue={
            visualActions?.focusPiece
              ? (issue) => {
                  if (issue.pieceId) {
                    visualActions.focusPiece(issue.pieceId, {
                      segmentIndex: issue.segmentIndex,
                      pointId: issue.targetId ?? undefined,
                    })
                  }
                }
              : undefined
          }
        />
      )}
      {hasParametricMeasurements && (
        <div className="panel-chrome p-3 space-y-3">
          <h3 className="text-panel-title">Measurements</h3>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            Body measurements used by this parametric pattern. Edit in the parametric view; changing a value updates the draft and impacted points are highlighted.
          </p>
          {measurementSets.map((set: { name: string; measurements: Record<string, number> }, idx: number) => (
            <div key={idx} className="space-y-2">
              <p className="text-small font-medium">{set.name}</p>
              <ul className="space-y-1 text-small font-mono">
                {Object.entries(set.measurements ?? {}).map(([key, value]) => (
                  <li key={key} className="flex justify-between gap-2">
                    <span style={{ color: 'var(--color-text-muted)' }}>{labelForMeasurementKey(key)}</span>
                    <span>{formatLengthMm(Number(value), settings.units)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {hasSelection && selection.piece && (
        <div className="panel-chrome p-3 space-y-3">
          <h3 className="text-panel-title">Selection</h3>
          {segmentLength != null && (
            <div className="space-y-1">
              <p className="text-small">
                <span style={{ color: 'var(--color-text-muted)' }}>Segment length: </span>
                <span className="font-mono">{formatLengthMm(segmentLength, settings.units)}</span>
              </p>
              {visualActions && selection.selectedSegmentIndex != null && (
                <label className="flex items-center gap-2 text-small">
                  <span style={{ color: 'var(--color-text-muted)' }}>Set length:</span>
                  <input
                    type="number"
                    className="input-base w-20 px-2 py-1 text-small font-mono"
                    min={0}
                    step={1}
                    value={segmentLength.toFixed(1)}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (!Number.isFinite(v) || v < 0) return
                      visualActions.setPiece((p) =>
                        setSegmentLengthMm(p, selection.selectedSegmentIndex!, v)
                      )
                    }}
                    aria-label="Segment length"
                  />
                </label>
              )}
            </div>
          )}
          {segmentRadius != null && (
            <p className="text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>Radius: </span>
              <span className="font-mono">{formatLengthMm(segmentRadius, settings.units)}</span>
            </p>
          )}
          {visualActions && selection.piece && selection.selectedSegmentIndex != null && (() => {
            const segIdx = selection.selectedSegmentIndex
            const pts = selection.piece.points
            const n = pts.length
            const segCount = selection.piece.closed ? n : n - 1
            if (segIdx < 0 || segIdx >= segCount) return null
            const start = pts[segIdx]
            const isLine = !start.arc && !start.curve?.out
            const isArc = !!start.arc
            return (
              <div className="flex flex-wrap gap-2 text-small">
                {isArc || (start.curve?.out && pts[(segIdx + 1) % n]?.curve?.in) ? (
                  <button
                    type="button"
                    className="btn-secondary text-small px-2 py-1"
                    onClick={() => {
                      visualActions.setPiece((p) => setSegmentAsLine(p, segIdx))
                      setMessage?.('Segment converted to line.', 1500)
                    }}
                  >
                    Convert to line
                  </button>
                ) : null}
                {isLine && segmentLength != null && segmentLength > 0 ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      className="input-base w-16 px-2 py-1 text-small font-mono"
                      min={segmentLength / 2 + 0.1}
                      step={1}
                      placeholder="Radius"
                      aria-label="Arc radius (mm)"
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return
                        const v = Number((e.target as HTMLInputElement).value)
                        if (!Number.isFinite(v) || v < segmentLength! / 2) return
                        visualActions.setPiece((p) => setSegmentAsArc(p, segIdx, v, 'ccw'))
                        setMessage?.('Segment converted to arc.', 1500)
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary text-small px-2 py-1"
                      onClick={(e) => {
                        const input = (e.currentTarget.parentElement?.querySelector('input[type="number"]') as HTMLInputElement | undefined)
                        const v = input ? Number(input.value) : NaN
                        const r = Number.isFinite(v) && v >= (segmentLength ?? 0) / 2 ? v : (segmentLength ?? 10) * 0.6
                        visualActions.setPiece((p) => setSegmentAsArc(p, segIdx, r, 'ccw'))
                        setMessage?.('Segment converted to arc.', 1500)
                      }}
                    >
                      Convert to arc
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })()}
          {visualActions && selection.piece && selectedPointIndex != null && selection.piece.points.length >= 3 && (() => {
            const prevIdx = selectedPointIndex === 0 ? (selection.piece.closed ? selection.piece.points.length - 1 : -1) : selectedPointIndex - 1
            const nextIdx = selectedPointIndex === selection.piece.points.length - 1 ? (selection.piece.closed ? 0 : -1) : selectedPointIndex + 1
            if (prevIdx < 0 || nextIdx < 0) return null
            const prev = selection.piece.points[prevIdx]
            const curr = selection.piece.points[selectedPointIndex]
            const next = selection.piece.points[nextIdx]
            const prevIsLine = !prev.curve?.out && !curr.curve?.in && !prev.arc
            const nextIsLine = !curr.curve?.out && !next.curve?.in && !curr.arc
            if (!prevIsLine || !nextIsLine) return null
            return (
              <button
                type="button"
                className="btn-secondary text-small px-2 py-1"
                onClick={() => {
                  visualActions.setPiece((p) => joinSegments(p, selectedPointIndex))
                  setMessage?.('Segments joined.', 1500)
                }}
              >
                Join segments
              </button>
            )
          })()}
          {selectedPoint && (
            <div className="space-y-1">
              <p className="text-small">
                <span style={{ color: 'var(--color-text-muted)' }}>Point: </span>
                <span className="font-mono">
                  x = {formatLengthMm(selectedPoint.x, settings.units)}, y = {formatLengthMm(selectedPoint.y, settings.units)}
                </span>
              </p>
            </div>
          )}
          {pointAngle != null && selectedPointIndex != null && (
            <div className="space-y-1">
              <p className="text-small">
                <span style={{ color: 'var(--color-text-muted)' }}>Angle at point: </span>
                <span className="font-mono">{pointAngle.toFixed(1)}°</span>
              </p>
              {visualActions && (
                <label className="flex items-center gap-2 text-small">
                  <span style={{ color: 'var(--color-text-muted)' }}>Set angle:</span>
                  <input
                    type="number"
                    className="input-base w-16 px-2 py-1 text-small font-mono"
                    min={0}
                    max={360}
                    step={1}
                    value={pointAngle.toFixed(1)}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (!Number.isFinite(v)) return
                      visualActions.setPiece((p) =>
                        setAngleAtVertexDeg(p, selectedPointIndex, v)
                      )
                    }}
                    aria-label="Angle at point"
                  />
                </label>
              )}
            </div>
          )}
          {isVisual &&
            visualActions?.moveSelectionBy &&
            selection.piece &&
            selection.selectedPointIds.length >= 1 && (
              <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
                <p className="text-small font-medium" style={{ color: 'var(--color-text-muted)' }}>Transform</p>
                <div className="flex flex-wrap items-center gap-2 text-small">
                  <span style={{ color: 'var(--color-text-muted)' }}>Move by (mm):</span>
                  <input
                    type="number"
                    className="input-base w-16 px-2 py-1 text-small font-mono"
                    placeholder="dx"
                    value={moveDx}
                    onChange={(e) => setMoveDx(e.target.value)}
                    aria-label="Move X (mm)"
                  />
                  <input
                    type="number"
                    className="input-base w-16 px-2 py-1 text-small font-mono"
                    placeholder="dy"
                    value={moveDy}
                    onChange={(e) => setMoveDy(e.target.value)}
                    aria-label="Move Y (mm)"
                  />
                  <button
                    type="button"
                    className="btn-secondary text-small px-2 py-1"
                    onClick={() => {
                      const dx = Number(moveDx)
                      const dy = Number(moveDy)
                      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return
                      visualActions.moveSelectionBy(dx, dy)
                      setMessage?.('Selection moved.', 1500)
                    }}
                  >
                    Apply
                  </button>
                </div>
                {visualActions.rotateSelection && selection.selectedPointIds.length >= 2 && (
                  <div className="flex flex-wrap items-center gap-2 text-small">
                    <span style={{ color: 'var(--color-text-muted)' }}>Rotate by (°):</span>
                    <input
                      type="number"
                      className="input-base w-16 px-2 py-1 text-small font-mono"
                      placeholder="angle"
                      value={rotateAngle}
                      onChange={(e) => setRotateAngle(e.target.value)}
                      aria-label="Rotate angle (degrees)"
                    />
                    <button
                      type="button"
                      className="btn-secondary text-small px-2 py-1"
                      onClick={() => {
                        const angle = Number(rotateAngle)
                        if (!Number.isFinite(angle)) return
                        visualActions.rotateSelection(angle)
                        setMessage?.('Selection rotated.', 1500)
                      }}
                    >
                      Apply
                    </button>
                  </div>
                )}
              </div>
            )}
          {pieceArea != null && (
            <p className="text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>Piece area: </span>
              <span className="font-mono">{pieceArea.toFixed(1)} mm²</span>
            </p>
          )}
          {visualActions && selection.piece && (
            <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <p className="text-small font-medium" style={{ color: 'var(--color-text-muted)' }}>Piece label (export)</p>
              <label className="flex items-center gap-2 text-small">
                <span style={{ color: 'var(--color-text-muted)' }}>Label size:</span>
                <input
                  type="text"
                  className="input-base w-20 px-2 py-1 text-small font-mono"
                  placeholder="e.g. M"
                  value={selection.piece.labelSize ?? ''}
                  onChange={(e) => {
                    const v = e.target.value
                    visualActions.setPiece((p) => ({ ...p, labelSize: v || undefined }))
                  }}
                  aria-label="Label size"
                />
              </label>
              <label className="flex items-center gap-2 text-small">
                <span style={{ color: 'var(--color-text-muted)' }}>Cut count:</span>
                <input
                  type="number"
                  className="input-base w-16 px-2 py-1 text-small font-mono"
                  min={0}
                  step={1}
                  value={selection.piece.cutCount ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value
                    if (raw === '') {
                      visualActions.setPiece((p) => ({ ...p, cutCount: undefined }))
                      return
                    }
                    const v = Number(raw)
                    if (Number.isFinite(v) && v >= 0) visualActions.setPiece((p) => ({ ...p, cutCount: v }))
                  }}
                  placeholder="—"
                  aria-label="Cut count"
                />
              </label>
              {(selection.piece.labelSize != null || (selection.piece.cutCount != null && selection.piece.cutCount > 0)) && (
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  Export label: {formatPieceLabel(selection.piece)}
                </p>
              )}
            </div>
          )}
          {visualActions &&
            selection.piece &&
            selection.selectedNotchIds?.length === 1 && (() => {
              const notchId = selection.selectedNotchIds![0]
              const notch = selection.piece.notches?.find((n) => n.id === notchId)
              if (!notch) return null
              const type: NotchType = notch.type ?? 'v'
              const depthMm = notch.depthMm ?? 5
              return (
                <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
                  <p className="text-small font-medium" style={{ color: 'var(--color-text-muted)' }}>Notch</p>
                  <label className="flex items-center gap-2 text-small">
                    <span style={{ color: 'var(--color-text-muted)' }}>Type:</span>
                    <select
                      className="input-base px-2 py-1 text-small font-mono"
                      value={type}
                      onChange={(e) => {
                        const v = e.target.value as NotchType
                        visualActions.setPiece((p) => ({
                          ...p,
                          notches: (p.notches ?? []).map((n) =>
                            n.id === notchId ? { ...n, type: v } : n
                          ),
                        }))
                      }}
                      aria-label="Notch type"
                    >
                      <option value="v">V</option>
                      <option value="u">U</option>
                      <option value="diamond">Diamond</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-small">
                    <span style={{ color: 'var(--color-text-muted)' }}>Depth (mm):</span>
                    <input
                      type="number"
                      className="input-base w-16 px-2 py-1 text-small font-mono"
                      min={0.5}
                      step={1}
                      value={depthMm}
                      onChange={(e) => {
                        const v = Number(e.target.value)
                        if (!Number.isFinite(v) || v < 0) return
                        visualActions.setPiece((p) => ({
                          ...p,
                          notches: (p.notches ?? []).map((n) =>
                            n.id === notchId ? { ...n, depthMm: v } : n
                          ),
                        }))
                      }}
                      aria-label="Notch depth (mm)"
                    />
                  </label>
                </div>
              )
            })()}
          {seamAllowanceStatus != null && (
            <p className="text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>Seam allowance: </span>
              <span className="font-mono">{formatLengthMm(seamAllowanceStatus.defaultMm, settings.units)}</span>
              {seamAllowanceStatus.cornerMode && (
                <span className="ml-1" style={{ color: 'var(--color-text-muted)' }}>
                  ({seamAllowanceStatus.cornerMode})
                </span>
              )}
            </p>
          )}
          {selection.piece.layerId && (
            <p className="text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>Layer: </span>
              <span className="font-mono">{selection.piece.layerId}</span>
            </p>
          )}
          {visualActions && seamAllowanceStatus != null && (
            <label className="flex items-center gap-2 text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>Offset (SA):</span>
              <input
                type="number"
                className="input-base w-16 px-2 py-1 text-small font-mono"
                min={0}
                step={1}
                value={seamAllowanceStatus.defaultMm.toFixed(1)}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (!Number.isFinite(v) || v < 0) return
                  visualActions.setPiece((p) => {
                    if (p.seamAllowance) {
                      return { ...p, seamAllowance: { ...p.seamAllowance, defaultMm: v } }
                    }
                    return { ...p, seamAllowanceMm: v }
                  })
                }}
                aria-label="Seam allowance"
              />
            </label>
          )}
          {visualActions &&
            seamAllowanceStatus != null &&
            selection.selectedSegmentIndex != null &&
            selection.piece && (
              <div className="space-y-1 pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
                <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  Seam allowance (this segment)
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    type="number"
                    className="input-base w-16 px-2 py-1 text-small font-mono"
                    min={0}
                    step={1}
                    value={(
                      seamAllowanceStatus.perSegment[selection.selectedSegmentIndex] ??
                      seamAllowanceStatus.defaultMm
                    ).toFixed(1)}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (!Number.isFinite(v) || v < 0) return
                      const segIdx = selection.selectedSegmentIndex!
                      visualActions.setPiece((p) => {
                        const base = p.seamAllowance ?? {
                          defaultMm: typeof p.seamAllowanceMm === 'number' ? p.seamAllowanceMm : 0,
                          perSegment: {},
                        }
                        const perSegment = { ...(base.perSegment ?? {}), [segIdx]: v }
                        return { ...p, seamAllowance: { ...base, perSegment } }
                      })
                    }}
                    aria-label="Segment seam allowance (mm)"
                  />
                  <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>{settings.units}</span>
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-small"
                    onClick={() => {
                      const segIdx = selection.selectedSegmentIndex!
                      visualActions.setPiece((p) => {
                        if (!p.seamAllowance?.perSegment) return p
                        const perSegment = { ...p.seamAllowance.perSegment }
                        delete perSegment[segIdx]
                        const next =
                          Object.keys(perSegment).length === 0
                            ? (() => {
                                const { perSegment: _p, ...rest } = p.seamAllowance!
                                return rest
                              })()
                            : { ...p.seamAllowance, perSegment }
                        return { ...p, seamAllowance: next }
                      })
                    }}
                  >
                    Use default
                  </button>
                </div>
              </div>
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

