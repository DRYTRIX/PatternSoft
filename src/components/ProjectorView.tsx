import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PatternPiece } from '../types/visual'
import { getBoundsForPieces } from '../services/visualEngine'
import { piecesSvg } from '../services/printPattern'
import {
  calibratedPxPerMm,
  calibrationSquareMm,
  loadProjectorSettings,
  projectorFilter,
  saveProjectorSettings,
  type ProjectorSettings,
} from '../services/projector'
import { pieceDisplayName } from '../utils/pieceLabel'
import { decimal, t } from '../i18n'

const MARGIN_MM = 25
const LINE_K: Record<ProjectorSettings['lineWeight'], number> = { 1: 1.5, 2: 2.5, 3: 4 }

/**
 * Full-screen projector mode: the pattern at true size, bright on black, for cutting straight
 * from a projection on the cutting table. Calibrated once with a square of known size.
 */
export function ProjectorView({
  pieces,
  units,
  onClose,
}: {
  pieces: PatternPiece[]
  units: 'mm' | 'cm' | 'in'
  onClose: () => void
}) {
  const [settings, setSettings] = useState<ProjectorSettings>(loadProjectorSettings)
  const [calibrating, setCalibrating] = useState(() => !loadProjectorSettings().calibrated)
  const [measured, setMeasured] = useState('')
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [turns, setTurns] = useState(0)
  const [mirror, setMirror] = useState(false)
  const [toolbar, setToolbar] = useState(true)
  const rootRef = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  const update = useCallback((patch: Partial<ProjectorSettings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch }
      saveProjectorSettings(next)
      return next
    })
  }, [])

  const [only, setOnly] = useState<number | null>(null)
  const all = useMemo(() => pieces.filter((p) => p.points?.length), [pieces])
  const drawable = useMemo(() => (only != null && all[only] ? [all[only]] : all), [all, only])
  const bounds = useMemo(() => {
    const b = getBoundsForPieces(drawable)
    return { minX: b.minX - MARGIN_MM, minY: b.minY - MARGIN_MM, w: b.maxX - b.minX + 2 * MARGIN_MM, h: b.maxY - b.minY + 2 * MARGIN_MM }
  }, [drawable])
  const art = useMemo(
    () =>
      piecesSvg(drawable, {
        includeSeamAllowance: settings.showSeamAllowance,
        includeGrainlines: true,
        includeNotches: true,
        includePieceLabels: true,
        sizeLabel: '',
        baseSize: '',
        k: LINE_K[settings.lineWeight],
      }),
    [drawable, settings.showSeamAllowance, settings.lineWeight]
  )

  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {})
    onClose()
  }, [onClose])

  useEffect(() => {
    const el = rootRef.current
    if (el?.requestFullscreen) void el.requestFullscreen().catch(() => {})
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {})
    }
  }, [])

  const wake = useCallback(() => {
    setToolbar(true)
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setToolbar(false), 3000)
  }, [])
  useEffect(() => {
    wake()
    return () => window.clearTimeout(hideTimer.current)
  }, [wake])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The editor underneath has its own shortcuts (arrow keys move points): none of them
      // should fire while the projector covers it.
      if ((e.target as HTMLElement | null)?.tagName === 'INPUT') {
        if (e.key === 'Escape') (e.target as HTMLInputElement).blur()
        return
      }
      e.stopPropagation()
      const step = (e.shiftKey ? 100 : 10) * settings.pxPerMm
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
      if (moves[e.key]) {
        e.preventDefault()
        setOffset((o) => ({ x: o.x + moves[e.key][0], y: o.y + moves[e.key][1] }))
      } else if (e.key === 'Escape') {
        e.preventDefault()
        if (calibrating && settings.calibrated) setCalibrating(false)
        else close()
      } else if (e.key === 'r' || e.key === 'R') setTurns((n) => (n + 1) % 4)
      else if (e.key === 'm' || e.key === 'M') setMirror((m) => !m)
      else if (e.key === 'g' || e.key === 'G') update({ showGrid: !settings.showGrid })
      else if (e.key === '0') setOffset({ x: 0, y: 0 })
      else return
      wake()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [settings.pxPerMm, settings.showGrid, settings.calibrated, calibrating, close, update, wake])

  const squareMm = calibrationSquareMm(units)
  const squarePx = squareMm * settings.pxPerMm
  const unitLabel = units === 'in' ? 'in' : 'cm'
  const nominalLabel = units === 'in' ? '4 in' : '10 cm'
  const applyMeasured = () => {
    const v = Number(measured.replace(',', '.'))
    const mm = units === 'in' ? v * 25.4 : units === 'mm' ? v : v * 10
    const next = calibratedPxPerMm(settings.pxPerMm, squareMm, mm)
    if (next) {
      update({ pxPerMm: next })
      setMeasured('')
    }
  }
  const nudge = (f: number) => update({ pxPerMm: settings.pxPerMm * f })

  const chip = 'rounded px-3 py-1.5 text-small'
  const chipStyle = { background: '#222', color: '#eee', border: '1px solid #444' }
  const gridPx = 100 * settings.pxPerMm

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('Projector mode')}
      className="fixed inset-0 overflow-hidden select-none"
      style={{
        zIndex: 1000,
        background: '#000',
        cursor: calibrating ? 'default' : drag.current ? 'grabbing' : 'grab',
        backgroundImage: settings.showGrid && !calibrating
          ? `linear-gradient(#4a4a4a 1px, transparent 1px), linear-gradient(90deg, #4a4a4a 1px, transparent 1px)`
          : undefined,
        backgroundSize: settings.showGrid ? `${gridPx}px ${gridPx}px` : undefined,
        backgroundPosition: 'center center',
      }}
      onPointerMove={(e) => {
        wake()
        const d = drag.current
        if (d) setOffset({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y })
      }}
      onPointerDown={(e) => {
        if (calibrating || (e.target as HTMLElement).closest('button, input, [data-toolbar]')) return
        drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }
        ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
      }}
      onPointerUp={() => {
        drag.current = null
      }}
    >
      {calibrating ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ color: '#eee', gap: 24 }}>
          <div
            aria-label={t('Calibration square')}
            style={{ width: squarePx, height: squarePx, border: '2px solid #fff', position: 'relative', flex: 'none' }}
          >
            <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, borderLeft: '1px solid #888' }} />
            <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, borderTop: '1px solid #888' }} />
          </div>
          <div className="text-center" style={{ maxWidth: 560 }}>
            <h2 className="text-panel-title mb-2" style={{ color: '#fff' }}>
              {t('Calibrate the projector')}
            </h2>
            <p className="text-small mb-3" style={{ color: '#bbb' }}>
              {t('Point the projector at your cutting table and focus it. Measure the square on the table with a ruler: it should be {0} on each side. Type what it measures, or make it bigger or smaller until it is right.', nominalLabel)}
            </p>
            <div className="flex items-center justify-center flex-wrap" style={{ gap: 8 }}>
              <button type="button" className={chip} style={chipStyle} onClick={() => nudge(1 / 1.01)}>
                {t('Smaller')}
              </button>
              <button type="button" className={chip} style={chipStyle} onClick={() => nudge(1.01)}>
                {t('Bigger')}
              </button>
              <label className="flex items-center text-small" style={{ gap: 6 }}>
                {t('It measures')}
                <input
                  type="text"
                  inputMode="decimal"
                  value={measured}
                  onChange={(e) => setMeasured(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyMeasured()
                  }}
                  aria-label={t('What the square measures')}
                  placeholder={decimal(units === 'in' ? '4.0' : '10.0')}
                  className="rounded px-2 py-1"
                  style={{ width: 72, background: '#111', color: '#fff', border: '1px solid #555' }}
                />
                {unitLabel}
              </label>
              <button type="button" className={chip} style={chipStyle} onClick={applyMeasured} disabled={!measured.trim()}>
                {t('Correct')}
              </button>
            </div>
            <div className="flex items-center justify-center mt-4" style={{ gap: 8 }}>
              <button
                type="button"
                className={chip}
                style={{ ...chipStyle, background: 'var(--color-accent)', borderColor: 'var(--color-accent)', color: '#fff' }}
                onClick={() => {
                  update({ calibrated: true })
                  setCalibrating(false)
                }}
              >
                {t('The square is right')}
              </button>
              <button type="button" className={chip} style={chipStyle} onClick={close}>
                {t('Close')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            left: `calc(50% + ${offset.x}px)`,
            top: `calc(50% + ${offset.y}px)`,
            transform: `translate(-50%, -50%) rotate(${turns * 90}deg) scaleX(${mirror ? -1 : 1})`,
            filter: projectorFilter(settings.color),
            lineHeight: 0,
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width={bounds.w * settings.pxPerMm}
            height={bounds.h * settings.pxPerMm}
            viewBox={`${bounds.minX} ${bounds.minY} ${bounds.w} ${bounds.h}`}
            role="img"
            aria-label={t('Pattern at true size')}
            dangerouslySetInnerHTML={{ __html: art }}
          />
        </div>
      )}
      {!calibrating && (
        <div
          data-toolbar
          className="absolute left-0 right-0 top-0 flex items-center flex-wrap"
          style={{
            gap: 6,
            padding: 10,
            background: 'rgba(20,20,20,0.85)',
            opacity: toolbar ? 1 : 0,
            transition: 'opacity 300ms',
            pointerEvents: toolbar ? 'auto' : 'none',
          }}
        >
          <span className="text-small mr-2" style={{ color: '#aaa' }}>
            {t('Drag or use the arrow keys to move the pattern (Shift for 10 cm steps).')}
          </span>
          <button type="button" className={chip} style={chipStyle} onClick={() => setTurns((n) => (n + 1) % 4)} title={t('Turn a quarter (R)')}>
            {t('Turn')}
          </button>
          <button type="button" className={chip} style={chipStyle} onClick={() => setMirror((m) => !m)} aria-pressed={mirror} title={t('Flip, to cut the other side (M)')}>
            {t('Flip')}
          </button>
          <button type="button" className={chip} style={chipStyle} onClick={() => setOffset({ x: 0, y: 0 })} title="0">
            {t('Centre')}
          </button>
          <button
            type="button"
            className={chip}
            style={chipStyle}
            aria-pressed={settings.showGrid}
            onClick={() => update({ showGrid: !settings.showGrid })}
            title={t('A 10 cm grid to line up with your cutting mat (G)')}
          >
            {t('Grid')}
          </button>
          <button
            type="button"
            className={chip}
            style={chipStyle}
            aria-pressed={settings.showSeamAllowance}
            onClick={() => update({ showSeamAllowance: !settings.showSeamAllowance })}
          >
            {t('Seam allowance')}
          </button>
          {all.length > 1 && (
            <label className="flex items-center text-small" style={{ gap: 4, color: '#ccc' }}>
              {t('Show')}
              <select
                value={only ?? ''}
                onChange={(e) => {
                  setOnly(e.target.value === '' ? null : Number(e.target.value))
                  setOffset({ x: 0, y: 0 })
                }}
                className="rounded px-1 py-1"
                style={{ background: '#111', color: '#fff', border: '1px solid #555', maxWidth: 180 }}
              >
                <option value="">{t('All pieces')}</option>
                {all.map((p, i) => (
                  <option key={p.id ?? i} value={i}>
                    {pieceDisplayName(p.name)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-center text-small" style={{ gap: 4, color: '#ccc' }}>
            {t('Lines')}
            <select
              value={settings.lineWeight}
              onChange={(e) => update({ lineWeight: Number(e.target.value) as ProjectorSettings['lineWeight'] })}
              className="rounded px-1 py-1"
              style={{ background: '#111', color: '#fff', border: '1px solid #555' }}
            >
              <option value={1}>{t('Thin')}</option>
              <option value={2}>{t('Medium')}</option>
              <option value={3}>{t('Thick')}</option>
            </select>
          </label>
          <label className="flex items-center text-small" style={{ gap: 4, color: '#ccc' }}>
            {t('Colour')}
            <select
              value={settings.color}
              onChange={(e) => update({ color: e.target.value as ProjectorSettings['color'] })}
              className="rounded px-1 py-1"
              style={{ background: '#111', color: '#fff', border: '1px solid #555' }}
            >
              <option value="white">{t('White')}</option>
              <option value="yellow">{t('Yellow')}</option>
              <option value="green">{t('Green')}</option>
            </select>
          </label>
          <button type="button" className={chip} style={chipStyle} onClick={() => setCalibrating(true)}>
            {t('Calibrate…')}
          </button>
          <span className="flex-1" />
          <button type="button" className={chip} style={chipStyle} onClick={close}>
            {t('Close (Esc)')}
          </button>
        </div>
      )}
    </div>
  )
}
