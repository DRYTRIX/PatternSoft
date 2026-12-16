import { useMemo } from 'react'
import type { PatternPiece } from '../types/visual'
import { getBoundsForPieces, pieceToPathD, pieceToSeamAllowancePathD } from '../services/visualEngine'
import { dartWedge, notchPath, pieceLabelPlacement, pieceMarkings } from '../services/pieceRendering'
import { formatPieceLabel } from '../utils/pieceLabel'
import { t } from '../i18n'

export interface PatternPreviewProps {
  pieces: PatternPiece[]
  /** Show seam allowance, notches, darts, grainlines and labels (off for tiny thumbnails). */
  detailed?: boolean
  className?: string
  style?: React.CSSProperties
  /** Accessible description, e.g. "A-line skirt preview". */
  label?: string
}

/**
 * Read-only SVG rendering of pattern pieces — the same visual language as the canvas
 * (ink outline, dashed seam allowance, coral notches, green grainline) at thumbnail scale.
 */
export function PatternPreview({ pieces, detailed = true, className, style, label }: PatternPreviewProps) {
  const content = useMemo(() => {
    const drawable = pieces.filter((p) => p.points.length >= 2)
    if (!drawable.length) return null
    const b = getBoundsForPieces(drawable)
    const pad = detailed ? 30 : 12
    const vb = {
      x: b.minX - pad,
      y: b.minY - pad,
      w: Math.max(1, b.maxX - b.minX + pad * 2),
      h: Math.max(1, b.maxY - b.minY + pad * 2),
    }
    // Keep strokes visually constant regardless of piece size.
    const unit = Math.max(vb.w, vb.h) / 400
    return { drawable, vb, unit }
  }, [pieces, detailed])

  if (!content) {
    return (
      <div className={className} style={{ ...style, display: 'grid', placeItems: 'center', color: 'var(--color-text-muted)' }}>
        <span className="text-small">{t('Nothing to preview')}</span>
      </div>
    )
  }
  const { drawable, vb, unit } = content

  return (
    <svg
      className={className}
      style={style}
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label ?? t('Pattern preview')}
    >
      {drawable.map((p) => {
        const sa = detailed ? pieceToSeamAllowancePathD(p) : ''
        const b = getBoundsForPieces([p])
        const g = p.grainLine
        return (
          <g key={p.id}>
            {sa && (
              <path d={sa} fill="none" stroke="var(--pattern-seam-stroke)" strokeWidth={unit * 0.9} strokeDasharray={`${unit * 4} ${unit * 3}`} />
            )}
            <path d={pieceToPathD(p)} fill="var(--color-mark-soft)" fillOpacity={0.35} stroke="var(--pattern-boundary-stroke)" strokeWidth={unit * 1.4} strokeLinejoin="round" />
            {/* Darts even on thumbnails: they're what tells a fitted piece from a plain one. */}
            {(p.darts ?? []).map((d) => {
                const w = dartWedge(p, d)
                if (!w) return null
                return (
                  <path
                    key={d.id}
                    d={`M ${w.leg1.x} ${w.leg1.y} L ${w.dartPoint.x} ${w.dartPoint.y} L ${w.leg2.x} ${w.leg2.y}`}
                    fill="none"
                    stroke="var(--pattern-boundary-stroke)"
                    strokeWidth={unit * 0.9}
                  />
                )
              })}
            {detailed &&
              pieceMarkings(p).lines.map((d, i) => (
                <path key={`m${i}`} d={d} fill="none" stroke="var(--pattern-boundary-stroke)" strokeWidth={unit * 0.7} strokeDasharray={`${unit * 4} ${unit * 3}`} />
              ))}
            {detailed &&
              p.notches.map((n) => {
                const d = notchPath(p, n)
                return d ? <path key={n.id} d={d} fill="none" stroke="var(--pattern-notch)" strokeWidth={unit * 1.2} /> : null
              })}
            {detailed && g && (
              <line
                x1={g.from.x}
                y1={g.from.y}
                x2={g.to.x}
                y2={g.to.y}
                stroke="var(--pattern-grainline)"
                strokeWidth={unit * 1.1}
                markerStart="url(#pp-arrow)"
                markerEnd="url(#pp-arrow)"
              />
            )}
            {detailed &&
              (() => {
                // Name over a smaller "Cut 2" line, shrunk to fit inside the piece.
                const [name, ...rest] = formatPieceLabel(p).split(' · ')
                const sub = rest.join(' · ')
                const pw = b.maxX - b.minX
                const longest = Math.max(name.length, sub.length * 0.8, 1)
                // Clear of the grainline, darts and internal lines; a narrow piece gets smaller
                // text rather than text across its lines.
                const fs0 = Math.max(unit * 4, Math.min(unit * 11, (pw * 0.8) / (longest * 0.56)))
                let fs = fs0
                let spot = { x: 0, y: 0, clear: false }
                for (const k of [1, 0.85, 0.7, 0.58]) {
                  fs = Math.max(unit * 3.2, fs0 * k)
                  const boxW = Math.max(name.length * fs * 0.6, sub.length * fs * 0.8 * 0.58) + fs * 0.4
                  const boxH = sub ? fs * 2.4 : fs * 1.3
                  spot = pieceLabelPlacement(p, boxW, boxH)
                  if (spot.clear) break
                }
                const cx = spot.x
                // Name cap height to the small line's descenders spans ~2.2 em; centre that on the spot.
                const cy = sub ? spot.y - fs * 0.35 : spot.y + fs * 0.35
                const halo = { stroke: 'var(--color-surface)', strokeWidth: fs * 0.28, paintOrder: 'stroke' as const }
                return (
                  <text x={cx} y={cy} textAnchor="middle" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
                    <tspan x={cx} fontSize={fs} fontWeight={600} fill="var(--color-text)" {...halo}>
                      {name}
                    </tspan>
                    {sub && (
                      <tspan x={cx} dy={fs * 1.2} fontSize={fs * 0.8} fill="var(--color-text-muted)" {...halo}>
                        {sub}
                      </tspan>
                    )}
                  </text>
                )
              })()}
          </g>
        )
      })}
      <defs>
        <marker id="pp-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--pattern-grainline)" />
        </marker>
      </defs>
    </svg>
  )
}
