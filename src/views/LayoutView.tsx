import { useEffect, useMemo, useRef, useState } from 'react'
import type { PatternRecord } from '../services/repository'
import type { PatternPiece } from '../types/visual'
import { getBounds, pieceToPathD } from '../services/visualEngine'
import { autoNestBottomLeft, type Placement } from '../services/layout/autoNest'
import { ExportDialog } from '../components/ExportDialog'
import { PrintPreviewDialog } from '../components/PrintPreviewDialog'
import { SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import { useSettings } from '../context/SettingsContext'
import { mmToUnit, unitToMm } from '../utils/units'

type XY = { x: number; y: number }

function rotatePt(p: XY, c: XY, angleDeg: number): XY {
  const a = (angleDeg * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos }
}

function applyPlacement(piece: PatternPiece, placement: Placement): PatternPiece {
  const b = getBounds(piece)
  const c = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
  const angle = placement.rotationDeg
  const rot = (pt: XY) => rotatePt(pt, c, angle)
  return {
    ...piece,
    points: piece.points.map((pt) => {
      const r = rot({ x: pt.x, y: pt.y })
      const curve = pt.curve ? { in: rot(pt.curve.in), out: rot(pt.curve.out) } : undefined
      return { ...pt, x: r.x + placement.x, y: r.y + placement.y, curve }
    }),
    grainLine: piece.grainLine
      ? { from: { ...rot(piece.grainLine.from), x: rot(piece.grainLine.from).x + placement.x, y: rot(piece.grainLine.from).y + placement.y }, to: { ...rot(piece.grainLine.to), x: rot(piece.grainLine.to).x + placement.x, y: rot(piece.grainLine.to).y + placement.y } }
      : piece.grainLine,
  }
}

export function LayoutView({ openedPattern }: { openedPattern: PatternRecord | null }) {
  const { settings } = useSettings()
  const visual = (openedPattern?.visual ?? null) as { pieces?: unknown } | null
  const pieces = useMemo<PatternPiece[]>(() => (Array.isArray(visual?.pieces) ? (visual?.pieces as PatternPiece[]) : []), [visual?.pieces])
  const [hiddenPieceIds, setHiddenPieceIds] = useState<Set<string>>(() => new Set())
  const visiblePieces = useMemo(() => pieces.filter((p) => !hiddenPieceIds.has(p.id)), [pieces, hiddenPieceIds])

  const [sheetWidthMm, setSheetWidthMm] = useState<number>(1400)
  const [gapMm, setGapMm] = useState<number>(10)
  const [placements, setPlacements] = useState<Placement[]>([])
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null)
  const [dragging, setDragging] = useState<null | { id: string; start: XY; initial: Placement }>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)

  const [exportOpen, setExportOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    const onRequestPrint = () => setPrintOpen(true)
    window.addEventListener('patternsoft-request-print', onRequestPrint)
    return () => window.removeEventListener('patternsoft-request-print', onRequestPrint)
  }, [])

  useEffect(() => {
    if (!visiblePieces.length) {
      setPlacements([])
      return
    }
    setPlacements(autoNestBottomLeft({ pieces: visiblePieces, sheetWidthMm, gapMm }))
  }, [gapMm, visiblePieces, sheetWidthMm])

  const placementById = useMemo(() => {
    const m = new Map<string, Placement>()
    for (const p of placements) m.set(p.pieceId, p)
    return m
  }, [placements])

  const placedPieces = useMemo(() => {
    return visiblePieces.map((p) => {
      const pl = placementById.get(p.id) ?? { pieceId: p.id, x: 0, y: 0, rotationDeg: 0 as const }
      return applyPlacement(p, pl)
    })
  }, [visiblePieces, placementById])

  const layoutBounds = useMemo(() => {
    let minX = 0
    let minY = 0
    let maxX = sheetWidthMm
    let maxY = 500
    for (const p of placedPieces) {
      const b = getBounds(p)
      minX = Math.min(minX, b.minX)
      minY = Math.min(minY, b.minY)
      maxX = Math.max(maxX, b.maxX)
      maxY = Math.max(maxY, b.maxY)
    }
    return { minX, minY, maxX, maxY }
  }, [placedPieces, sheetWidthMm])

  const usedHeight = useMemo(() => {
    let maxY = 0
    for (const p of placedPieces) {
      const b = getBounds(p)
      maxY = Math.max(maxY, b.maxY)
    }
    return Math.max(1, maxY + gapMm)
  }, [gapMm, placedPieces])

  const utilization = useMemo(() => {
    const sheetArea = sheetWidthMm * usedHeight
    let piecesArea = 0
    for (const p of placedPieces) {
      const b = getBounds(p)
      piecesArea += (b.maxX - b.minX) * (b.maxY - b.minY)
    }
    if (sheetArea <= 0) return 0
    return Math.max(0, Math.min(1, piecesArea / sheetArea))
  }, [placedPieces, sheetWidthMm, usedHeight])

  const outOfBoundPieceIds = useMemo(() => {
    const ids: string[] = []
    for (const p of placedPieces) {
      const b = getBounds(p)
      if (b.minX < 0 || b.maxX > sheetWidthMm || b.minY < 0) ids.push(p.id)
    }
    return new Set(ids)
  }, [placedPieces, sheetWidthMm])

  const onPointerDown = (e: React.PointerEvent<SVGElement>, pieceId: string) => {
    const svg = svgRef.current
    if (!svg) return
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const ctm = svg.getScreenCTM()
    if (!ctm) return
    const p = pt.matrixTransform(ctm.inverse())
    const pl = placementById.get(pieceId)
    if (!pl) return
    setSelectedPieceId(pieceId)
    setDragging({ id: pieceId, start: { x: p.x, y: p.y }, initial: pl })
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return
    const svg = svgRef.current
    if (!svg) return
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const ctm = svg.getScreenCTM()
    if (!ctm) return
    const p = pt.matrixTransform(ctm.inverse())
    const dx = p.x - dragging.start.x
    const dy = p.y - dragging.start.y
    setPlacements((prev) => prev.map((pl) => (pl.pieceId === dragging.id ? { ...pl, x: dragging.initial.x + dx, y: dragging.initial.y + dy } : pl)))
  }

  const onPointerUp = () => {
    setDragging(null)
  }

  const selectedPlacement = selectedPieceId ? (placementById.get(selectedPieceId) ?? null) : null

  if (!openedPattern || openedPattern.type !== 'visual') {
    return (
      <div className="panel-chrome p-4">
        <h2 className="text-window-title">Layout</h2>
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          Layout currently supports visual patterns only.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="text-window-title">Layout / Marker</h2>
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Sheet width: {mmToUnit(sheetWidthMm, settings.units).toFixed(settings.units === 'in' ? 2 : 0)} {settings.units} · Used height: {mmToUnit(usedHeight, settings.units).toFixed(settings.units === 'in' ? 2 : 0)} {settings.units} · Utilization: {(utilization * 100).toFixed(0)}%
          </p>
          {outOfBoundPieceIds.size > 0 && (
            <p className="text-small mt-1" style={{ color: 'var(--color-warning, #b45309)' }}>
              {outOfBoundPieceIds.size} piece(s) extend outside sheet bounds. Adjust position or sheet width.
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-secondary px-3 py-2 text-small" onClick={() => setExportOpen(true)}>
            Export…
          </button>
          <button type="button" className="btn-secondary px-3 py-2 text-small" onClick={() => setPrintOpen(true)}>
            Print…
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-3">
        <div className="panel-chrome p-4 space-y-3 overflow-auto">
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Sheet width ({settings.units})</span>
              <input
                type="number"
                min={1}
                step={settings.units === 'in' ? 0.5 : 1}
                value={mmToUnit(sheetWidthMm, settings.units)}
                onChange={(e) => setSheetWidthMm(Math.max(1, unitToMm(Number(e.target.value) || 0, settings.units)))}
                className="input-base w-full px-3 py-2 text-small font-mono"
              />
            </label>
            <label className="block text-small">
              <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Gap ({settings.units})</span>
              <input
                type="number"
                min={0}
                step={settings.units === 'in' ? 0.1 : 1}
                value={mmToUnit(gapMm, settings.units)}
                onChange={(e) => setGapMm(Math.max(0, unitToMm(Number(e.target.value) || 0, settings.units)))}
                className="input-base w-full px-3 py-2 text-small font-mono"
              />
            </label>
          </div>
          <div className="space-y-2">
            <div className="text-small font-medium">Pieces</div>
            {pieces.map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                <span className="text-small truncate flex-1 min-w-0">{p.name || p.id}</span>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small"
                  onClick={() => setHiddenPieceIds((prev) => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}
                  title={hiddenPieceIds.has(p.id) ? 'Show piece' : 'Hide piece'}
                >
                  {hiddenPieceIds.has(p.id) ? 'Show' : 'Hide'}
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small w-full"
            onClick={() => setPlacements(autoNestBottomLeft({ pieces: visiblePieces, sheetWidthMm, gapMm }))}
          >
            Re-nest
          </button>

          {selectedPlacement && (
            <div className="panel-chrome p-3 space-y-2">
              <div className="text-small font-medium">Selected</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small"
                  onClick={() => setPlacements((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, rotationDeg: ((pl.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270 } : pl)))}
                >
                  Rotate 90°
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small"
                  onClick={() => setPlacements((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, x: gapMm, y: gapMm } : pl)))}
                >
                  Move to origin
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="panel-chrome p-2 overflow-hidden">
          <svg
            ref={svgRef}
            className="w-full h-full"
            viewBox={`${layoutBounds.minX - 20} ${layoutBounds.minY - 20} ${(layoutBounds.maxX - layoutBounds.minX) + 40} ${(layoutBounds.maxY - layoutBounds.minY) + 40}`}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{ touchAction: 'none' }}
          >
            <rect x={0} y={0} width={sheetWidthMm} height={usedHeight} fill="none" stroke="var(--color-border)" strokeWidth={1} />
            {placedPieces.map((p) => {
              const pl = placementById.get(p.id)
              if (!pl) return null
              const b = getBounds(p)
              const cx = (b.minX + b.maxX) / 2
              const cy = (b.minY + b.maxY) / 2
              const isSel = selectedPieceId === p.id
              return (
                <g
                  key={p.id}
                  transform={`translate(${pl.x} ${pl.y})`}
                  onPointerDown={(e) => onPointerDown(e, p.id)}
                  style={{ cursor: 'grab' }}
                >
                  <g transform={`rotate(${pl.rotationDeg} ${cx} ${cy})`}>
                    <path d={pieceToPathD(p)} fill="none" stroke={isSel ? 'var(--color-accent)' : 'var(--color-ink)'} strokeWidth={1.2} />
                  </g>
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={`${openedPattern.name} layout`}
        pieces={placedPieces}
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
        defaultIncludeSeamAllowance={true}
      />
      <PrintPreviewDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={`${openedPattern.name} layout`}
        pieces={placedPieces}
        grading={SINGLE_SIZE_GRADING}
        sizeName="One"
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
      />
    </div>
  )
}

