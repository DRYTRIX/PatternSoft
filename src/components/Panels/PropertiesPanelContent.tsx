import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { dartPositionMm, dartTAtMm } from '../../services/darts'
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
  getBounds,
  flattenPoints,
  getEffectiveSeamAllowance,
  setSegmentLengthMm,
  setAngleAtVertexDeg,
  joinSegments,
  setSegmentAsArc,
  setSegmentAsLine,
} from '../../services/visualEngine'
import type { NotchType, PatternPiece } from '../../types/visual'
import { useVisualValidation } from '../../hooks/useVisualValidation'
import { LengthInput } from '../../ui/LengthInput'
import { addFullness, lengthenLines, lengthenPiece, type FullnessKind } from '../../services/fitAdjustments'
import { translatePiece } from '../../services/blocks/draftKit'
import { edgeLabelOf } from '../../services/facing'
import { openingSegment } from '../../services/opening'

function Card({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="panel-chrome flex flex-col" style={{ padding: 'var(--space-3)', gap: 'var(--space-3)' }}>
      <div className="flex items-center justify-between" style={{ gap: 'var(--space-2)' }}>
        <h3 className="section-label">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Row({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex items-center justify-between" style={{ gap: 'var(--space-2)', minHeight: 30 }}>
      <label htmlFor={htmlFor} className="text-small" style={{ color: 'var(--color-text-muted)' }}>
        {label}
      </label>
      <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
        {children}
      </div>
    </div>
  )
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs" style={{ color: 'var(--color-text-muted)', lineHeight: 1.45 }}>
      {children}
    </p>
  )
}

/** Text field that commits on blur/Enter (one undo step), not per keystroke. */
function CommitText({
  value,
  onCommit,
  ariaLabel,
  placeholder,
  width = '100%',
}: {
  value: string
  onCommit: (v: string) => void
  ariaLabel: string
  placeholder?: string
  width?: number | string
}) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <input
      className="input-base text-small"
      style={{ padding: '4px 8px', width }}
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text !== value) onCommit(text)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') {
          setText(value)
          e.stopPropagation()
        }
      }}
    />
  )
}

function SmallButton({ children, onClick, title, danger }: { children: ReactNode; onClick: () => void; title?: string; danger?: boolean }) {
  return (
    <button
      type="button"
      className="btn-secondary text-small"
      style={{ padding: '3px 10px', borderRadius: 'var(--input-radius)', color: danger ? 'var(--color-error)' : undefined }}
      onClick={onClick}
      title={title}
    >
      {children}
    </button>
  )
}

/** "Lengthen or shorten": cut-and-spread at a named line, optionally on every piece that has it. */
function LengthCard({
  piece,
  units,
  actions,
  onDone,
}: {
  piece: PatternPiece
  units: 'mm' | 'cm' | 'in'
  actions: NonNullable<ReturnType<typeof useVisualActions>['actions']>
  onDone: (message: string) => void
}) {
  const lines = useMemo(() => lengthenLines(piece), [piece])
  const [lineKey, setLineKey] = useState(lines[0]?.key ?? 'middle')
  const [amount, setAmount] = useState(0)
  const [allPieces, setAllPieces] = useState(true)
  const line = lines.find((l) => l.key === lineKey) ?? lines[0]
  const named = line && line.key !== 'middle'
  const others = named
    ? actions.pieces.filter((p) => p.id !== piece.id && lengthenLines(p).some((l) => l.label === line.label))
    : []
  useEffect(() => {
    if (!lines.some((l) => l.key === lineKey)) setLineKey(lines[0]?.key ?? 'middle')
  }, [lines, lineKey])
  if (!line) return null

  const apply = () => {
    if (!amount) return
    const targets = new Set([piece.id, ...(allPieces ? others.map((p) => p.id) : [])])
    actions.updatePieces((prev) => {
      const grown = prev.filter((p) => targets.has(p.id)).map((p) => getBounds(p))
      return prev.map((p) => {
        if (targets.has(p.id)) {
          const l = p.id === piece.id ? line : lengthenLines(p).find((x) => x.label === line.label)
          return l ? lengthenPiece(p, l.y, amount) : p
        }
        // Keep pieces laid out below a lengthened piece clear of its new hem.
        if (amount > 0) {
          const pb = getBounds(p)
          const sitsBelow = grown.some((g) => pb.minY >= g.maxY - 1 && pb.minX < g.maxX && pb.maxX > g.minX)
          if (sitsBelow) return translatePiece(p, 0, amount)
        }
        return p
      })
    })
    const what = amount > 0 ? 'Lengthened' : 'Shortened'
    onDone(`${what} ${targets.size === 1 ? (piece.name || 'piece') : `${targets.size} pieces`} at the ${line.label.toLowerCase()}.`)
    setAmount(0)
  }

  return (
    <Card title="Lengthen or shorten">
      <Row label="By" htmlFor="pp-len">
        <LengthInput id="pp-len" valueMm={amount} units={units} allowNegative ariaLabel="Lengthen by" onCommit={setAmount} />
      </Row>
      <Row label="At" htmlFor="pp-len-line">
        <select
          id="pp-len-line"
          className="input-base text-small"
          style={{ padding: '4px 8px', maxWidth: 160 }}
          value={line.key}
          onChange={(e) => setLineKey(e.target.value)}
        >
          {lines.map((l) => (
            <option key={l.key} value={l.key}>
              {l.label}
            </option>
          ))}
        </select>
      </Row>
      {others.length > 0 && (
        <label className="flex items-center text-small" style={{ gap: 6 }}>
          <input type="checkbox" checked={allPieces} onChange={(e) => setAllPieces(e.target.checked)} />
          Also {others.map((p) => p.name || 'piece').join(', ')}
        </label>
      )}
      <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
        <SmallButton onClick={apply} title="Cut across the line and spread (or overlap) the pattern">
          {amount < 0 ? 'Shorten' : 'Lengthen'}
        </SmallButton>
        <Hint>Negative shortens.</Hint>
      </div>
    </Card>
  )
}

const RATIOS = [1.5, 2, 2.5, 3]

/** The same piece's other half: "Skirt front" ↔ "Skirt back". */
function partnerOf(piece: PatternPiece, pieces: PatternPiece[]): PatternPiece[] {
  const key = (p: PatternPiece) => (p.name || '').toLowerCase().replace(/\b(front|back)\b/g, '').trim()
  const k = key(piece)
  if (!k || !/\b(front|back)\b/i.test(piece.name || '')) return []
  return pieces.filter((p) => p.id !== piece.id && p.closed && key(p) === k && /\b(front|back)\b/i.test(p.name || ''))
}

/** "Add fullness": gathers (spread evenly) or flare (hem only), the paper way. */
function FullnessCard({
  piece,
  units,
  actions,
  onDone,
}: {
  piece: PatternPiece
  units: 'mm' | 'cm' | 'in'
  actions: NonNullable<ReturnType<typeof useVisualActions>['actions']>
  onDone: (message: string) => void
}) {
  const [kind, setKind] = useState<FullnessKind>('flare')
  const [ratio, setRatio] = useState(1.5)
  const [hemMm, setHemMm] = useState(200)
  const [slashes, setSlashes] = useState(3)
  const [both, setBoth] = useState(true)
  const others = partnerOf(piece, actions.pieces)

  const apply = () => {
    const targets = new Set([piece.id, ...(both ? others.map((p) => p.id) : [])])
    const opts = { kind, ratio, hemMm, slashes }
    actions.updatePieces((prev) => {
      const before = new Map(prev.filter((p) => targets.has(p.id)).map((p) => [p.id, getBounds(p)]))
      const next = prev.map((p) => (targets.has(p.id) ? addFullness(p, opts, (q) => flattenPoints(q.points, true)) : p))
      // Pieces laid to the right of a widened piece move over to stay clear of it.
      const grown = next
        .filter((p) => before.has(p.id))
        .map((p) => ({ id: p.id, was: before.get(p.id)!, now: getBounds(p) }))
        .filter((g) => g.now.maxX > g.was.maxX + 0.5)
      if (!grown.length) return next
      // Every piece (widened ones too) clears the growth of the pieces to its left.
      return next.map((p) => {
        const pb = before.get(p.id) ?? getBounds(p)
        const push = grown
          .filter((g) => g.id !== p.id && pb.minX >= g.was.maxX - 1 && pb.minY < g.now.maxY && pb.maxY > g.now.minY)
          .reduce((sum, g) => sum + (g.now.maxX - g.was.maxX), 0)
        return push > 0 ? translatePiece(p, push, 0) : p
      })
    })
    const who = targets.size === 1 ? piece.name || 'piece' : `${targets.size} pieces`
    onDone(
      kind === 'gather'
        ? `${who}: ×${ratio} wide, ready to gather. Undo with Ctrl+Z.`
        : kind === 'flare'
          ? `${who}: the hem flares out. Undo with Ctrl+Z.`
          : `${who}: the top is wider, ready to gather. Undo with Ctrl+Z.`,
    )
  }

  const chip = (k: FullnessKind, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={kind === k}
      onClick={() => setKind(k)}
      className="text-small focus-outline"
      style={{
        padding: '3px 10px',
        borderRadius: 999,
        border: `1px solid ${kind === k ? 'var(--color-accent)' : 'var(--color-border)'}`,
        background: kind === k ? 'var(--color-accent-subtle)' : 'transparent',
        color: 'var(--color-text)',
      }}
    >
      {label}
    </button>
  )

  return (
    <Card title="Add fullness">
      <div role="radiogroup" aria-label="Kind of fullness" className="flex" style={{ gap: 6 }}>
        {chip('flare', 'Flare')}
        {chip('puff', 'Puff')}
        {chip('gather', 'Gathers')}
      </div>
      {kind !== 'gather' ? (
        <>
          <Row label={kind === 'flare' ? 'Hem wider by' : 'Top wider by'} htmlFor="pp-flare">
            <LengthInput
              id="pp-flare"
              valueMm={hemMm}
              units={units}
              minMm={0}
              ariaLabel={kind === 'flare' ? 'Hem wider by' : 'Top wider by'}
              onCommit={setHemMm}
            />
          </Row>
          <Row label="Slashes" htmlFor="pp-slashes">
            <input
              id="pp-slashes"
              type="number"
              min={1}
              max={8}
              className="input-base px-2 py-1 text-small font-mono"
              style={{ width: 70 }}
              value={slashes}
              onChange={(e) => setSlashes(Math.max(1, Math.min(8, Math.round(Number(e.target.value) || 1))))}
            />
          </Row>
          <Hint>
            {kind === 'flare'
              ? 'Slashed from the hem up and opened at the hem: the waist stays the same. A curved hem turns up best narrow: 1–1.5 cm.'
              : 'Slashed from the top down and opened at the top, to gather back in: the hem stays the same. For puff sleeves and gathered tops.'}
          </Hint>
        </>
      ) : (
        <>
          <Row label="Width" htmlFor="pp-ratio">
            <select
              id="pp-ratio"
              className="input-base text-small"
              style={{ padding: '4px 8px' }}
              value={ratio}
              onChange={(e) => setRatio(Number(e.target.value))}
            >
              {RATIOS.map((r) => (
                <option key={r} value={r}>
                  ×{r} {r === 1.5 ? '(light)' : r === 2 ? '(full)' : r >= 2.5 ? '(very full)' : ''}
                </option>
              ))}
            </select>
          </Row>
          <Hint>Spread evenly, top and bottom; the top is gathered back to fit. Darts are dropped: the gathers take their place.</Hint>
        </>
      )}
      {others.length > 0 && (
        <label className="flex items-center text-small" style={{ gap: 6 }}>
          <input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} />
          Also {others.map((p) => p.name || 'piece').join(', ')}
        </label>
      )}
      <div>
        <SmallButton onClick={apply} title={kind === 'flare' ? 'Slash and spread at the hem' : kind === 'puff' ? 'Slash and spread at the top' : 'Spread the piece evenly'}>
          Add {kind === 'flare' ? 'flare' : kind === 'puff' ? 'puff' : 'gathers'}
        </SmallButton>
      </div>
    </Card>
  )
}

export interface PropertiesPanelContentProps {
  /** Switch the inspector to its "Check" tab. */
  onShowCheck?: () => void
}

/**
 * The inspector's main tab: properties of the active piece and whatever is selected on it, in
 * the user's units, phrased for sewing (cut count, fold, seam allowance per edge).
 */
export function PropertiesPanelContent({ onShowCheck }: PropertiesPanelContentProps = {}) {
  const { activeDocument, updateDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const { selection } = useVisualSelection()
  const { actions } = useVisualActions()
  const { settings } = useSettings()
  const units = settings.units

  const pattern = activeDocument?.pattern ?? null
  const isVisual = activeDocument?.type === 'visual'
  const piece: PatternPiece | null = (selection.piece ?? actions?.piece ?? null) as PatternPiece | null
  const validation = useVisualValidation()

  const [notesDraft, setNotesDraft] = useState(pattern?.notes ?? '')
  const [tagsDraft, setTagsDraft] = useState((pattern?.tags ?? []).join(', '))
  const [savingNotes, setSavingNotes] = useState(false)
  const [moveDx, setMoveDx] = useState(0)
  const [moveDy, setMoveDy] = useState(0)
  const [rotateAngle, setRotateAngle] = useState('')
  useEffect(() => {
    setNotesDraft(pattern?.notes ?? '')
    setTagsDraft((pattern?.tags ?? []).join(', '))
  }, [pattern?.id, pattern?.notes, pattern?.tags])

  const segIdx = selection.selectedSegmentIndex
  const segmentLength = useMemo(
    () => (isVisual && segIdx != null && piece ? getSegmentLengthMm(piece, segIdx) : null),
    [isVisual, piece, segIdx]
  )
  const segmentRadius = useMemo(
    () => (isVisual && segIdx != null && piece ? getSegmentRadiusMm(piece, segIdx) : null),
    [isVisual, piece, segIdx]
  )
  const selectedPointIndex = useMemo(() => {
    if (!piece || selection.selectedPointIds.length !== 1) return null
    const idx = piece.points.findIndex((p) => p.id === selection.selectedPointIds[0])
    return idx >= 0 ? idx : null
  }, [piece, selection.selectedPointIds])
  const selectedPoint = selectedPointIndex != null && piece ? piece.points[selectedPointIndex] : null
  const pointAngle = useMemo(
    () => (piece && selectedPointIndex != null ? angleAtPointDeg(piece.points, piece.closed ?? false, selectedPointIndex) : null),
    [piece, selectedPointIndex]
  )
  const sa = piece ? getEffectiveSeamAllowance(piece) : null

  if (!isVisual) {
    return (
      <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
        Open a pattern to see its properties.
      </p>
    )
  }

  const setPiece = actions?.setPiece
  const issues = validation?.issues.length ?? 0

  const parseTags = (input: string): string[] => {
    const seen = new Set<string>()
    return input
      .split(',')
      .map((t) => t.trim())
      .filter((t) => {
        const k = t.toLowerCase()
        if (!t || seen.has(k)) return false
        seen.add(k)
        return true
      })
  }
  const notesChanged =
    (notesDraft ?? '') !== (pattern?.notes ?? '') ||
    parseTags(tagsDraft).join('\u0000') !== (pattern?.tags ?? []).join('\u0000')

  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
      {/* Pattern health, one line */}
      <button
        type="button"
        onClick={onShowCheck}
        className="flex items-center text-left text-small focus-outline"
        style={{
          gap: 'var(--space-2)',
          padding: '8px 10px',
          borderRadius: 'var(--input-radius)',
          border: '1px solid var(--color-border-subtle)',
          background: issues === 0 ? 'color-mix(in srgb, var(--color-success) 8%, transparent)' : 'color-mix(in srgb, var(--color-warning) 10%, transparent)',
          color: 'var(--color-text)',
        }}
      >
        <span
          aria-hidden
          className="inline-grid place-items-center shrink-0"
          style={{
            width: 18,
            height: 18,
            borderRadius: 999,
            background: issues === 0 ? 'var(--color-success)' : 'var(--color-warning)',
            color: 'white',
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          {issues === 0 ? '✓' : '!'}
        </span>
        <span className="flex-1">
          {issues === 0
            ? 'Pattern looks good'
            : `${issues} thing${issues === 1 ? '' : 's'} to check`}
        </span>
        {issues > 0 && <span style={{ color: 'var(--color-text-muted)' }}>Review →</span>}
      </button>

      {piece && setPiece && (
        <Card
          title="Piece"
          aside={
            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {piece.points.length} points
            </span>
          }
        >
          <CommitText
            value={piece.name ?? ''}
            ariaLabel="Piece name"
            placeholder="e.g. Front bodice"
            onCommit={(name) => setPiece((p) => ({ ...p, name: name.trim() || p.name }))}
          />
          <Row label="Cut" htmlFor="pp-cut">
            <input
              id="pp-cut"
              type="number"
              min={1}
              max={20}
              className="input-base text-small"
              style={{ width: 56, padding: '4px 8px', fontFamily: "'IBM Plex Mono', monospace" }}
              value={piece.cutCount ?? 1}
              onChange={(e) => {
                const v = Math.round(Number(e.target.value))
                if (Number.isFinite(v) && v >= 1) setPiece((p) => ({ ...p, cutCount: v }))
              }}
            />
            <label className="flex items-center text-small" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={!!piece.cutOnFold}
                onChange={(e) => setPiece((p) => ({ ...p, cutOnFold: e.target.checked || undefined }))}
              />
              on fold
            </label>
          </Row>
          <Row label="Interfacing" htmlFor="pp-interfacing">
            <input
              id="pp-interfacing"
              type="number"
              min={0}
              max={20}
              className="input-base text-small"
              style={{ width: 56, padding: '4px 8px', fontFamily: "'IBM Plex Mono', monospace" }}
              value={piece.interfacingCount ?? 0}
              title="How many to also cut from interfacing (facings, collars, waistbands, button bands)"
              onChange={(e) => {
                const v = Math.round(Number(e.target.value))
                if (Number.isFinite(v) && v >= 0) setPiece((p) => ({ ...p, interfacingCount: v || undefined }))
              }}
            />
            <span className="text-small" style={{ color: 'var(--color-text-muted)', minWidth: 62 }}>
              {piece.interfacingCount ? 'to cut' : 'none'}
            </span>
          </Row>
          {sa && (
            <Row label="Seam allowance" htmlFor="pp-sa">
              <LengthInput
                id="pp-sa"
                valueMm={sa.defaultMm}
                units={units}
                ariaLabel="Seam allowance"
                onCommit={(v) =>
                  setPiece((p) =>
                    p.seamAllowance
                      ? { ...p, seamAllowanceMm: v, seamAllowance: { ...p.seamAllowance, defaultMm: v } }
                      : { ...p, seamAllowanceMm: v }
                  )
                }
              />
            </Row>
          )}
          {sa && Object.keys(sa.perSegment).length > 0 && (
            <Hint>
              {Object.keys(sa.perSegment).length} edge{Object.keys(sa.perSegment).length === 1 ? ' has' : 's have'} a different
              allowance (hem or fold). Click an edge to change it.
            </Hint>
          )}
          <Row label="Size label">
            <CommitText
              value={piece.labelSize ?? ''}
              ariaLabel="Size label"
              placeholder="—"
              width={80}
              onCommit={(v) => setPiece((p) => ({ ...p, labelSize: v.trim() || undefined }))}
            />
          </Row>
          {actions && (
            <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
              <SmallButton onClick={() => actions.duplicatePiece(piece.id)} title="Add an identical copy">
                Duplicate
              </SmallButton>
              <SmallButton onClick={() => actions.duplicatePiece(piece.id, { mirror: true })} title="Add a mirror-image copy (left/right pairs)">
                Mirror copy
              </SmallButton>
              {piece.closed && piece.points.length >= 3 && (
                <SmallButton onClick={() => actions.requestFacing(piece.id)} title="Make a facing for a neckline, armhole or hem of this piece">
                  Facing…
                </SmallButton>
              )}
              {openingSegment(piece) != null && (
                <SmallButton onClick={() => actions.requestOpening(piece.id)} title="Open this piece at its fold, with buttons or a zip">
                  Opening…
                </SmallButton>
              )}
              <SmallButton danger onClick={() => actions.requestRemovePiece(piece.id)}>
                Delete
              </SmallButton>
            </div>
          )}
        </Card>
      )}

      {piece && actions && piece.closed && piece.points.length >= 3 && (
        <LengthCard piece={piece} units={units} actions={actions} onDone={(m) => setMessage(m, 2500)} />
      )}
      {piece && actions && piece.closed && piece.points.length >= 3 && (
        <FullnessCard piece={piece} units={units} actions={actions} onDone={(m) => setMessage(m, 3500)} />
      )}

      {piece && setPiece && segIdx != null && segmentLength != null && (
        <Card title={edgeLabelOf(piece, segIdx) ? `Selected edge · ${edgeLabelOf(piece, segIdx)}` : 'Selected edge'}>
          <Row label="Length" htmlFor="pp-seglen">
            <LengthInput
              id="pp-seglen"
              valueMm={segmentLength}
              units={units}
              ariaLabel="Edge length"
              minMm={0.1}
              onCommit={(v) => setPiece((p) => setSegmentLengthMm(p, segIdx, v))}
            />
          </Row>
          {segmentRadius != null && (
            <Row label="Radius">
              <span className="text-small" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                {(units === 'mm' ? segmentRadius : units === 'cm' ? segmentRadius / 10 : segmentRadius / 25.4).toFixed(units === 'mm' ? 0 : 1)} {units}
              </span>
            </Row>
          )}
          {sa && (
            <>
              <Row label="Seam allowance here" htmlFor="pp-segsa">
                <LengthInput
                  id="pp-segsa"
                  valueMm={sa.perSegment[segIdx] ?? sa.defaultMm}
                  units={units}
                  ariaLabel="Seam allowance on this edge"
                  onCommit={(v) =>
                    setPiece((p) => {
                      const base = p.seamAllowance ?? {
                        defaultMm: typeof p.seamAllowanceMm === 'number' ? p.seamAllowanceMm : 0,
                        perSegment: {},
                      }
                      return { ...p, seamAllowance: { ...base, perSegment: { ...(base.perSegment ?? {}), [segIdx]: v } } }
                    })
                  }
                />
              </Row>
              <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
                <SmallButton
                  title="This edge goes on the fabric fold: no seam allowance, piece is cut on the fold"
                  onClick={() => {
                    setPiece((p) => {
                      const base = p.seamAllowance ?? {
                        defaultMm: typeof p.seamAllowanceMm === 'number' ? p.seamAllowanceMm : 0,
                        perSegment: {},
                      }
                      return {
                        ...p,
                        cutOnFold: true,
                        seamAllowance: { ...base, perSegment: { ...(base.perSegment ?? {}), [segIdx]: 0 } },
                      }
                    })
                    setMessage('Edge set as fold line — no seam allowance, cut on fold.', 2200)
                  }}
                >
                  Place on fold
                </SmallButton>
                {sa.perSegment[segIdx] != null && (
                  <SmallButton
                    onClick={() =>
                      setPiece((p) => {
                        if (!p.seamAllowance?.perSegment) return p
                        const perSegment = { ...p.seamAllowance.perSegment }
                        delete perSegment[segIdx]
                        return { ...p, seamAllowance: { ...p.seamAllowance, perSegment } }
                      })
                    }
                  >
                    Same as piece
                  </SmallButton>
                )}
              </div>
            </>
          )}
          {(() => {
            const pts = piece.points
            const n = pts.length
            const segCount = piece.closed ? n : n - 1
            if (segIdx < 0 || segIdx >= segCount) return null
            const start = pts[segIdx]
            const isArc = !!start.arc
            const isCurve = !!(start.curve?.out && pts[(segIdx + 1) % n]?.curve?.in)
            return (
              <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {isArc ? 'Arc' : isCurve ? 'Curve' : 'Straight'}
                </span>
                {(isArc || isCurve) && (
                  <SmallButton onClick={() => setPiece((p) => setSegmentAsLine(p, segIdx))}>Make straight</SmallButton>
                )}
                {!isArc && !isCurve && segmentLength > 0 && (
                  <SmallButton
                    title="Turn this edge into a circular arc"
                    onClick={() => setPiece((p) => setSegmentAsArc(p, segIdx, segmentLength * 0.75, 'ccw'))}
                  >
                    Make arc
                  </SmallButton>
                )}
              </div>
            )
          })()}
        </Card>
      )}

      {piece && setPiece && selectedPoint && selectedPointIndex != null && (
        <Card title="Selected point">
          <Row label="Across (x)">
            <LengthInput
              valueMm={selectedPoint.x}
              units={units}
              allowNegative
              ariaLabel="Point x"
              onCommit={(v) =>
                setPiece((p) => ({
                  ...p,
                  points: p.points.map((pt, i) => {
                    if (i !== selectedPointIndex) return pt
                    const dx = v - pt.x
                    return {
                      ...pt,
                      x: v,
                      curve: pt.curve
                        ? { in: { ...pt.curve.in, x: pt.curve.in.x + dx }, out: { ...pt.curve.out, x: pt.curve.out.x + dx } }
                        : undefined,
                    }
                  }),
                }))
              }
            />
          </Row>
          <Row label="Down (y)">
            <LengthInput
              valueMm={selectedPoint.y}
              units={units}
              allowNegative
              ariaLabel="Point y"
              onCommit={(v) =>
                setPiece((p) => ({
                  ...p,
                  points: p.points.map((pt, i) => {
                    if (i !== selectedPointIndex) return pt
                    const dy = v - pt.y
                    return {
                      ...pt,
                      y: v,
                      curve: pt.curve
                        ? { in: { ...pt.curve.in, y: pt.curve.in.y + dy }, out: { ...pt.curve.out, y: pt.curve.out.y + dy } }
                        : undefined,
                    }
                  }),
                }))
              }
            />
          </Row>
          {pointAngle != null && (
            <Row label="Corner angle" htmlFor="pp-angle">
              <input
                id="pp-angle"
                type="number"
                className="input-base text-small"
                style={{ width: 80, padding: '4px 8px', fontFamily: "'IBM Plex Mono', monospace" }}
                min={1}
                max={359}
                step={1}
                defaultValue={pointAngle.toFixed(1)}
                key={`${selectedPoint.id}-${pointAngle.toFixed(1)}`}
                onBlur={(e) => {
                  const v = Number(e.target.value)
                  if (Number.isFinite(v) && Math.abs(v - pointAngle) > 0.05) setPiece((p) => setAngleAtVertexDeg(p, selectedPointIndex, v))
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
              <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>°</span>
            </Row>
          )}
          {(() => {
            const n = piece.points.length
            if (n < 3) return null
            const prevIdx = selectedPointIndex === 0 ? (piece.closed ? n - 1 : -1) : selectedPointIndex - 1
            const nextIdx = selectedPointIndex === n - 1 ? (piece.closed ? 0 : -1) : selectedPointIndex + 1
            if (prevIdx < 0 || nextIdx < 0) return null
            const prev = piece.points[prevIdx]
            const curr = piece.points[selectedPointIndex]
            const next = piece.points[nextIdx]
            const straightBoth = !prev.curve?.out && !curr.curve?.in && !prev.arc && !curr.curve?.out && !next.curve?.in && !curr.arc
            if (!straightBoth) return null
            return (
              <SmallButton
                title="Remove this point, joining the two edges into one straight edge"
                onClick={() => {
                  setPiece((p) => joinSegments(p, selectedPointIndex))
                  setMessage('Point removed — edges joined.', 1500)
                }}
              >
                Remove point (join edges)
              </SmallButton>
            )
          })()}
        </Card>
      )}

      {actions && piece && selection.selectedPointIds.length >= 1 && (
        <Card title={selection.selectedPointIds.length > 1 ? `Move ${selection.selectedPointIds.length} points` : 'Move point'}>
          <Row label="Right / left">
            <LengthInput valueMm={moveDx} units={units} allowNegative ariaLabel="Move across" onCommit={setMoveDx} />
          </Row>
          <Row label="Down / up">
            <LengthInput valueMm={moveDy} units={units} allowNegative ariaLabel="Move down" onCommit={setMoveDy} />
          </Row>
          <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
            <SmallButton
              onClick={() => {
                if (!moveDx && !moveDy) return
                actions.moveSelectionBy(moveDx, moveDy)
                setMessage('Moved.', 1200)
              }}
            >
              Move
            </SmallButton>
            <Hint>Negative values move left / up.</Hint>
          </div>
          {selection.selectedPointIds.length >= 2 && (
            <Row label="Rotate by" htmlFor="pp-rot">
              <input
                id="pp-rot"
                type="number"
                className="input-base text-small"
                style={{ width: 70, padding: '4px 8px', fontFamily: "'IBM Plex Mono', monospace" }}
                placeholder="0"
                value={rotateAngle}
                onChange={(e) => setRotateAngle(e.target.value)}
              />
              <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>°</span>
              <SmallButton
                onClick={() => {
                  const a = Number(rotateAngle)
                  if (!Number.isFinite(a) || a === 0) return
                  actions.rotateSelection(a)
                  setMessage('Rotated.', 1200)
                }}
              >
                Rotate
              </SmallButton>
            </Row>
          )}
        </Card>
      )}

      {piece && setPiece && selection.selectedNotchIds?.length === 1 && (() => {
        const notchId = selection.selectedNotchIds![0]
        const notch = piece.notches?.find((n) => n.id === notchId)
        if (!notch) return null
        const type: NotchType = notch.type ?? 'v'
        const updateNotch = (patch: Partial<typeof notch>) =>
          setPiece((p) => ({ ...p, notches: (p.notches ?? []).map((n) => (n.id === notchId ? { ...n, ...patch } : n)) }))
        return (
          <Card title="Notch">
            <Row label="Shape" htmlFor="pp-notch-type">
              <select
                id="pp-notch-type"
                className="input-base text-small"
                style={{ padding: '4px 8px' }}
                value={type}
                onChange={(e) => updateNotch({ type: e.target.value as NotchType })}
              >
                <option value="v">V (snip)</option>
                <option value="u">U (slot)</option>
                <option value="diamond">Diamond</option>
              </select>
            </Row>
            <Row label="Depth">
              <LengthInput valueMm={notch.depthMm ?? 5} units={units} ariaLabel="Notch depth" minMm={1} onCommit={(v) => updateNotch({ depthMm: v })} />
            </Row>
            <SmallButton
              danger
              onClick={() => setPiece((p) => ({ ...p, notches: (p.notches ?? []).filter((n) => n.id !== notchId) }))}
            >
              Delete notch
            </SmallButton>
          </Card>
        )
      })()}

      {piece && setPiece && selection.selectedDartIds?.length === 1 && (() => {
        const dartId = selection.selectedDartIds![0]
        const dart = piece.darts?.find((d) => d.id === dartId)
        if (!dart) return null
        const pos = dartPositionMm(piece, dart)
        const edgeName = piece.edgeLabels?.[dart.pointId] ?? 'edge'
        const updateDart = (patch: Partial<typeof dart>) =>
          setPiece((p) => ({ ...p, darts: (p.darts ?? []).map((d) => (d.id === dartId ? { ...d, ...patch } : d)) }))
        return (
          <Card title="Dart">
            <Row label="Width">
              <LengthInput valueMm={dart.widthMm} units={units} ariaLabel="Dart width" minMm={1} onCommit={(v) => updateDart({ widthMm: v })} />
            </Row>
            <Row label="Length">
              <LengthInput valueMm={dart.lengthMm} units={units} ariaLabel="Dart length" minMm={5} onCommit={(v) => updateDart({ lengthMm: v })} />
            </Row>
            {pos && (
              <Row label={`Along ${edgeName.toLowerCase()}`}>
                <LengthInput
                  valueMm={pos.atMm}
                  units={units}
                  ariaLabel="Dart position along its edge"
                  minMm={0}
                  onCommit={(v) => updateDart({ t: dartTAtMm(piece, dart, Math.min(pos.edgeMm, v)) })}
                />
              </Row>
            )}
            <Row label="Tilt" htmlFor="pp-dart-tilt">
              <input
                id="pp-dart-tilt"
                type="number"
                step={1}
                className="input-base text-small"
                style={{ width: 72, padding: '4px 8px' }}
                defaultValue={Math.round(dart.tiltDeg ?? 0)}
                key={`${dart.id}-${dart.tiltDeg ?? 0}`}
                onBlur={(e) => {
                  const v = Number(e.target.value)
                  if (Number.isFinite(v)) updateDart({ tiltDeg: Math.max(-60, Math.min(60, v)) || undefined })
                }}
                aria-label="Dart tilt in degrees"
              />
              <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>°</span>
            </Row>
            <Row label="Pressed" htmlFor="pp-dart-press">
              <select
                id="pp-dart-press"
                className="input-base text-small"
                style={{ padding: '4px 8px' }}
                value={dart.press ?? 'start'}
                onChange={(e) => updateDart({ press: e.target.value as 'start' | 'end' })}
              >
                <option value="start">Toward the start of the edge</option>
                <option value="end">Toward the end of the edge</option>
              </select>
            </Row>
            <Hint>The cutting line stands up in a small peak over the dart, so the edge is straight once the dart is sewn and pressed.</Hint>
            <div className="flex flex-wrap" style={{ gap: 6 }}>
              {actions?.startDartMove && <SmallButton onClick={() => actions.startDartMove!(dartId)}>Move dart…</SmallButton>}
              <SmallButton danger onClick={() => setPiece((p) => ({ ...p, darts: (p.darts ?? []).filter((d) => d.id !== dartId) }))}>
                Delete dart
              </SmallButton>
            </div>
          </Card>
        )
      })()}

      {!selection.piece && !actions?.piece && (
        <Hint>Click a piece on the canvas to see and change its properties.</Hint>
      )}

      {pattern?.id && (
        <Card title="Notes">
          <textarea
            className="input-base w-full text-small"
            style={{ padding: '6px 8px' }}
            rows={4}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            placeholder="Fabric, fit changes, what to do differently next time…"
            aria-label="Pattern notes"
          />
          <input
            className="input-base w-full text-small"
            style={{ padding: '4px 8px' }}
            value={tagsDraft}
            onChange={(e) => setTagsDraft(e.target.value)}
            placeholder="Tags, comma-separated"
            aria-label="Pattern tags"
          />
          {notesChanged && (
            <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
              <button
                type="button"
                className="btn-primary text-small"
                style={{ padding: '4px 12px', borderRadius: 'var(--input-radius)' }}
                disabled={savingNotes}
                onClick={async () => {
                  if (!pattern?.id) return
                  setSavingNotes(true)
                  try {
                    const notes = notesDraft ?? ''
                    const tags = parseTags(tagsDraft)
                    await updatePattern(pattern.id, { notes, tags })
                    if (activeDocument?.id) updateDocument(activeDocument.id, { pattern: { ...pattern, notes, tags } })
                    setMessage('Notes saved.', 1800)
                  } catch (e) {
                    setMessage(e instanceof Error ? e.message : 'Failed to save notes', 3500)
                  } finally {
                    setSavingNotes(false)
                  }
                }}
              >
                {savingNotes ? 'Saving…' : 'Save notes'}
              </button>
              <SmallButton
                onClick={() => {
                  setNotesDraft(pattern?.notes ?? '')
                  setTagsDraft((pattern?.tags ?? []).join(', '))
                }}
              >
                Discard
              </SmallButton>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
