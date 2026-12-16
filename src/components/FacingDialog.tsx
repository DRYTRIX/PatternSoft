import { useEffect, useMemo, useState } from 'react'
import { DialogShell } from './DialogShell'
import { Button } from '../ui/Button'
import { LengthInput } from '../ui/LengthInput'
import { useSettings } from '../context/SettingsContext'
import type { PatternPiece } from '../types/visual'
import { buildFacing, edgeLabelOf, edgeRunFromSegments, facingEdgeLengthMm, facingNameFor, type FacingEdge, type FacingResult } from '../services/facing'
import { getBounds, getSegmentLengthMm, pieceToSvgPathData } from '../services/visualEngine'
import { formatLengthMm } from '../utils/units'
import { t, tName } from '../i18n'

export interface FacingDialogProps {
  open: boolean
  piece: PatternPiece | null
  /** Edges selected in the editor, to start with. */
  initialSegments?: number[]
  onClose: () => void
  onCreate: (facing: FacingResult, edge: FacingEdge, widthMm: number) => void
}

const DEFAULT_WIDTH_MM = 50


/** "Facing…": click the edges to face, choose a width, get a new piece. */
export function FacingDialog({ open, piece, initialSegments, onClose, onCreate }: FacingDialogProps) {
  const { settings } = useSettings()
  const units = settings.units
  const [selected, setSelected] = useState<number[]>([])
  const [widthMm, setWidthMm] = useState(DEFAULT_WIDTH_MM)
  const [name, setName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    if (!open) return
    setSelected((initialSegments ?? []).filter((i) => i >= 0))
    setNameTouched(false)
    setName('')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the dialog opens
  }, [open, piece?.id])

  const n = piece?.points.length ?? 0
  const run = useMemo(() => (piece ? edgeRunFromSegments(n, selected) : null), [piece, n, selected])

  const result = useMemo<FacingResult | { error: string } | null>(() => {
    if (!piece || !run) return null
    try {
      return buildFacing(piece, run, widthMm)
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  }, [piece, run, widthMm])

  const autoName = useMemo(() => (piece && run ? facingNameFor(piece, run) : ''), [piece, run])

  if (!open || !piece) return null

  const b = getBounds(piece)
  const pad = Math.max(20, Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.06)
  const vb = `${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + pad * 2} ${b.maxY - b.minY + pad * 2}`
  const scale = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 300 // ≈ mm per screen pixel in the preview
  const segs = piece.closed ? n : n - 1
  const toggle = (i: number) =>
    setSelected((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]))

  const facing = result && 'piece' in result ? result : null
  const error = result && 'error' in result ? result.error : null
  const fmt = (mm: number) => formatLengthMm(mm, units, units === 'in' ? 2 : 1)

  let status: string
  if (!selected.length) status = t('Click the edges the facing should follow: a neckline, an armhole, a hem. Click again to take one away.')
  else if (!run) status = selected.length >= n ? t('Leave at least one edge out.') : t('The edges have to join up. Click edges next to each other.')
  else status = `${run.count === 1 ? '1 edge' : `${run.count} edges`}, ${fmt(facingEdgeLengthMm(piece, run))} long.`

  const create = () => {
    if (!facing || !run) return
    const finalName = (nameTouched && name.trim()) || autoName
    onCreate({ ...facing, piece: { ...facing.piece, name: finalName } }, run, widthMm)
    onClose()
  }

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      titleId="facing-dialog-title"
      header={
        <div className="min-w-0">
          <h3 id="facing-dialog-title" className="text-panel-title">
            {t('Make a facing ·')}{' '}{piece.name || t('Piece')}
          </h3>
          <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
            {t('A facing finishes an edge from the inside. It copies the edge exactly, runs along the seams at its ends, and becomes a new piece.')}
          </p>
        </div>
      }
    >
      <div className="grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" style={{ gap: 'var(--space-5)' }}>
        <div
          style={{
            border: '1px solid var(--color-border-subtle)',
            borderRadius: 'var(--input-radius)',
            background: 'var(--color-app-bg)',
            height: 'min(52vh, 400px)',
          }}
        >
          <svg viewBox={vb} className="w-full h-full" role="group" aria-label={t('Edges of {0}', piece.name || 'the piece')}>
            <path d={pieceToSvgPathData(piece.points, piece.closed)} fill="var(--color-surface)" stroke="none" />
            {facing && (
              <path
                d={pieceToSvgPathData(facing.piece.points, true)}
                fill="var(--color-accent)"
                fillOpacity={0.22}
                stroke="var(--color-accent)"
                strokeWidth={scale * 1.2}
                strokeDasharray={`${scale * 4} ${scale * 3}`}
              />
            )}
            {Array.from({ length: segs }, (_, i) => {
              const a = piece.points[i]
              const c = piece.points[(i + 1) % n]
              const d = pieceToSvgPathData([a, c], false)
              const on = selected.includes(i)
              const own = edgeLabelOf(piece, i)
              const label = `${own ? tName(own) : t('Edge {0}', i + 1)}, ${fmt(getSegmentLengthMm(piece, i))}`
              return (
                <g key={i}>
                  <path
                    d={d}
                    fill="none"
                    stroke={on ? 'var(--color-accent)' : hover === i ? 'var(--color-text-muted)' : 'var(--color-text)'}
                    strokeWidth={scale * (on ? 3.5 : hover === i ? 2.5 : 1.4)}
                    strokeLinecap="round"
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={scale * 16}
                    style={{ cursor: 'pointer' }}
                    role="checkbox"
                    aria-checked={on}
                    aria-label={label}
                    tabIndex={0}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover((h) => (h === i ? null : h))}
                    onClick={() => toggle(i)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        toggle(i)
                      }
                    }}
                  >
                    <title>{label}</title>
                  </path>
                </g>
              )
            })}
          </svg>
        </div>

        <div className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
          <p className="text-small" aria-live="polite" style={{ color: run ? 'var(--color-text)' : 'var(--color-text-muted)' }}>
            {status}
          </p>
          <label className="flex items-center justify-between text-small" style={{ gap: 'var(--space-3)' }}>
            <span style={{ color: 'var(--color-text)' }}>{t('Width')}</span>
            <LengthInput valueMm={widthMm} minMm={5} units={units} ariaLabel={t('Facing width')} onCommit={(v) => setWidthMm(Math.max(5, v))} />
          </label>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginTop: -8 }}>
            {t('Usually 5–7 cm (2–2¾ in) for necklines and armholes, 5–8 cm for hems.')}
          </p>
          <label className="flex flex-col text-small" style={{ gap: 4 }}>
            <span style={{ color: 'var(--color-text)' }}>{t('Name')}</span>
            <input
              className="input-base text-small"
              style={{ padding: '6px 10px' }}
              value={nameTouched ? name : autoName}
              placeholder={t('{0} facing', piece.name || 'Piece')}
              onChange={(e) => {
                setNameTouched(true)
                setName(e.target.value)
              }}
            />
          </label>
          {facing && (
            <ul className="text-xs flex flex-col" style={{ gap: 4, color: 'var(--color-text-muted)' }}>
              <li>
                {t('Cut')}{' '}{facing.piece.cutCount ?? 1}
                {facing.piece.cutOnFold ? t(' on the fold') : ''}{t(', like the')}{' '}{piece.name || t('piece')}{t('. Cut the same from interfacing (marked on the piece) for a crisp edge.')}
              </li>
              <li>{t('The inner edge has no seam allowance: overlock or turn it under.')}</li>
              {facing.notes?.map((w) => <li key={w}>{w}</li>)}
              {facing.warnings.map((w) => (
                <li key={w} style={{ color: 'var(--color-warning)' }}>
                  {w}
                </li>
              ))}
            </ul>
          )}
          {error && (
            <p className="text-small" style={{ color: 'var(--color-error)' }}>
              {error}
            </p>
          )}
        </div>
      </div>
      <div className="flex justify-end flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-5)' }}>
        <Button variant="secondary" onClick={onClose}>
          {t('Cancel')}
        </Button>
        <Button variant="primary" disabled={!facing} onClick={create}>
          {t('Add facing')}
        </Button>
      </div>
    </DialogShell>
  )
}
