import { useEffect, useMemo, useState } from 'react'
import { DialogShell } from './DialogShell'
import { Button } from '../ui/Button'
import { LengthInput } from '../ui/LengthInput'
import { useSettings } from '../context/SettingsContext'
import type { GradingTable, PatternPiece } from '../types/visual'
import { DEFAULT_OPENING, applyOpening, openingSegment, opensAtFold, type OpeningOptions, type OpeningResult } from '../services/opening'
import { getBounds, pieceToSvgPathData } from '../services/visualEngine'
import { formatLengthMm } from '../utils/units'

export interface OpeningDialogProps {
  open: boolean
  piece: PatternPiece | null
  grading: GradingTable
  onClose: () => void
  onApply: (result: OpeningResult, message: string) => void
}

/** "Opening…": a fold edge or centre seam becomes a buttoned or zipped opening. */
export function OpeningDialog({ open, piece, grading, onClose, onApply }: OpeningDialogProps) {
  const { settings } = useSettings()
  const units = settings.units
  const atFold = piece ? opensAtFold(piece) : true
  const seg = piece ? openingSegment(piece) : null
  const seamName = `${(seg != null && piece ? piece.edgeLabels?.[piece.points[seg].id] : null) ?? 'centre'} seam`.toLowerCase()
  const [opts, setOpts] = useState<OpeningOptions>(DEFAULT_OPENING)
  useEffect(() => {
    // A back with a centre seam usually gets a zip; a front on the fold, buttons.
    if (open) setOpts({ ...DEFAULT_OPENING, kind: atFold ? 'buttons' : 'zip' })
  }, [open, atFold])

  const result = useMemo<OpeningResult | { error: string } | null>(() => {
    if (!piece) return null
    try {
      return applyOpening(piece, grading, opts)
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  }, [piece, grading, opts])

  if (!open || !piece) return null
  const ok = result && 'piece' in result ? result : null
  const shown = ok?.piece ?? piece
  const b = getBounds(shown)
  const pad = Math.max(20, Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.06)
  const vb = `${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + pad * 2} ${b.maxY - b.minY + pad * 2}`
  const px = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 300
  const fmt = (mm: number) => formatLengthMm(mm, units, units === 'in' ? 2 : 1)
  const set = (patch: Partial<OpeningOptions>) => setOpts((o) => ({ ...o, ...patch }))
  const where = /back/i.test(piece.name) ? 'back' : 'front'

  const apply = () => {
    if (!ok) return
    const msg =
      opts.kind === 'buttons'
        ? `${piece.name} now opens at the ${where} with ${opts.count} buttons. Cut 2. Tip: add a facing to the opening and neckline (Facing…).`
        : `${piece.name} now opens at the ${where} for a ${fmt(opts.zipMm)} zip. Cut 2.`
    onApply(ok, msg)
    onClose()
  }

  const row = 'flex items-center justify-between text-small'
  return (
    <DialogShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      titleId="opening-dialog-title"
      header={
        <div className="min-w-0">
          <h3 id="opening-dialog-title" className="text-panel-title">
            Make an opening · {piece.name || 'Piece'}
          </h3>
          <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
            {atFold
              ? 'The fold becomes an opening: the piece is cut twice, as a left and a right half.'
              : `The ${seamName} becomes an opening, with a button extension or a zip.`}
          </p>
        </div>
      }
    >
      <div className="grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" style={{ gap: 'var(--space-5)' }}>
        <div
          style={{
            border: '1px solid var(--color-border-subtle)',
            borderRadius: 'var(--input-radius)',
            background: 'var(--color-app-bg)',
            height: 'min(52vh, 400px)',
          }}
        >
          <svg viewBox={vb} className="w-full h-full" role="img" aria-label="Preview of the piece with its opening">
            <path d={pieceToSvgPathData(shown.points, true)} fill="var(--color-surface)" stroke="var(--color-text)" strokeWidth={px * 1.4} />
            {ok &&
              (ok.piece.internalPaths ?? []).slice(piece.internalPaths?.length ?? 0).map((path, i) => (
                <path
                  key={i}
                  d={pieceToSvgPathData(path, false)}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth={px * (i === 0 ? 1 : 2.6)}
                  strokeDasharray={i === 0 ? `${px * 5} ${px * 3}` : undefined}
                  strokeLinecap="round"
                />
              ))}
            {ok && opts.kind === 'zip' && (
              <circle
                cx={ok.plan.top.x + (ok.plan.bottom.x - ok.plan.top.x) * Math.min(1, opts.zipMm / ok.plan.lengthMm)}
                cy={ok.plan.top.y + (ok.plan.bottom.y - ok.plan.top.y) * Math.min(1, opts.zipMm / ok.plan.lengthMm)}
                r={px * 5}
                fill="var(--color-accent)"
              />
            )}
          </svg>
        </div>

        <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
          <div className="flex" role="radiogroup" aria-label="Kind of opening" style={{ gap: 'var(--space-2)' }}>
            {(['buttons', 'zip'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={opts.kind === k}
                className="toggle-chip"
                aria-pressed={opts.kind === k}
                onClick={() => set({ kind: k })}
              >
                {k === 'buttons' ? 'Buttons' : 'Zip'}
              </button>
            ))}
          </div>
          {opts.kind === 'buttons' ? (
            <>
              <label className={row}>
                <span>Button size</span>
                <LengthInput valueMm={opts.buttonMm} minMm={5} units={units} ariaLabel="Button size" onCommit={(v) => set({ buttonMm: Math.max(5, v) })} />
              </label>
              <label className={row}>
                <span>Number of buttons</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  className="input-base text-small"
                  style={{ width: 96, padding: '4px 8px' }}
                  value={opts.count}
                  onChange={(e) => set({ count: Math.max(1, Math.min(30, Math.round(Number(e.target.value) || 1))) })}
                />
              </label>
              <label className={row}>
                <span>First button from the top</span>
                <LengthInput valueMm={opts.firstMm} units={units} ariaLabel="First button from the top" onCommit={(v) => set({ firstMm: v })} />
              </label>
              <label className={row}>
                <span>Last button from the bottom</span>
                <LengthInput valueMm={opts.lastFromBottomMm} units={units} ariaLabel="Last button from the bottom" onCommit={(v) => set({ lastFromBottomMm: v })} />
              </label>
              {ok && ok.plan.buttons.length > 1 && (
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  Buttons {fmt(Math.hypot(ok.plan.buttons[1].x - ok.plan.buttons[0].x, ok.plan.buttons[1].y - ok.plan.buttons[0].y))} apart.
                  The edge grows by the button size ({fmt(opts.buttonMm)}) so the halves overlap; buttonholes are{' '}
                  {fmt(opts.buttonMm + 3)} long, across the {where === 'back' ? 'CB' : 'CF'} line.
                </p>
              )}
            </>
          ) : (
            <>
              <label className={row}>
                <span>Zip length</span>
                <LengthInput valueMm={opts.zipMm} minMm={20} units={units} ariaLabel="Zip length" onCommit={(v) => set({ zipMm: v })} />
              </label>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                {atFold ? 'The fold gets a seam allowance and a' : `The ${seamName} gets a`} notch where the zip ends. Sew the seam below the notch, then put the zip in above it.
              </p>
            </>
          )}
          {result && 'error' in result && (
            <p className="text-small" style={{ color: 'var(--color-error)' }}>
              {result.error}
            </p>
          )}
          {ok && opts.kind === 'buttons' && piece.draftRef && (
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              The extension adds two points, so “Measurements…” will leave this piece as it is from now on.
            </p>
          )}
        </div>
      </div>
      <div className="flex justify-end flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-5)' }}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!ok} onClick={apply}>
          {opts.kind === 'buttons' ? 'Add button opening' : 'Add zip opening'}
        </Button>
      </div>
    </DialogShell>
  )
}
