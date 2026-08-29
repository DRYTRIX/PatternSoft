import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PatternRecord } from '../services/repository'
import type { PatternPiece, GradingTable } from '../types/visual'
import { getBounds, getPieceAreaMm, pieceToPathD } from '../services/visualEngine'
import { autoNestBest, type Placement } from '../services/layout/autoNest'
import { findOverlappingPieces } from '../services/layout/collision'
import { ExportDialog } from '../components/ExportDialog'
import { PrintPreviewDialog } from '../components/PrintPreviewDialog'
import { EmptyState } from '../components/EmptyState'
import { SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import { useSettings } from '../context/SettingsContext'
import { useLayoutUndoContext } from '../context/LayoutUndoContext'
import { mmToUnit, unitToMm } from '../utils/units'

const LAYOUT_UNDO_MAX_HISTORY = 20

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
  const mirror = (pt: XY) => (placement.mirror ? { x: 2 * c.x - pt.x, y: pt.y } : pt)
  const angle = placement.rotationDeg
  const rot = (pt: XY) => rotatePt(pt, c, angle)
  const transform = (pt: XY) => {
    const m = mirror(pt)
    const r = rot(m)
    return { x: r.x + placement.x, y: r.y + placement.y }
  }
  return {
    ...piece,
    points: piece.points.map((pt) => {
      const t = transform({ x: pt.x, y: pt.y })
      const curve = pt.curve ? { in: transform(pt.curve.in), out: transform(pt.curve.out) } : undefined
      return { ...pt, x: t.x, y: t.y, curve }
    }),
    grainLine: piece.grainLine
      ? { from: transform(piece.grainLine.from), to: transform(piece.grainLine.to) }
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
  const [rotationAllowed, setRotationAllowed] = useState(true)
  const [mirrorAllowed, setMirrorAllowed] = useState(false)
  const [snapToFabricEdge, setSnapToFabricEdge] = useState(true)
  const SNAP_EDGE_THRESHOLD_MM = 20
  const [placements, setPlacements] = useState<Placement[]>([])
  const [lockedPieceIds, setLockedPieceIds] = useState<Set<string>>(() => new Set())
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null)
  const [dragging, setDragging] = useState<null | { id: string; start: XY; initial: Placement }>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)

  const [exportOpen, setExportOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)

  const { setLayoutUndoRedo } = useLayoutUndoContext()
  const placementsRef = useRef<Placement[]>(placements)
  useEffect(() => {
    placementsRef.current = placements
  }, [placements])
  const undoStackRef = useRef<Placement[][]>([])
  const redoStackRef = useRef<Placement[][]>([])
  const [layoutCanUndo, setLayoutCanUndo] = useState(false)
  const [layoutCanRedo, setLayoutCanRedo] = useState(false)

  const pushLayoutSnapshot = useCallback(() => {
    undoStackRef.current.push(JSON.parse(JSON.stringify(placementsRef.current)))
    if (undoStackRef.current.length > LAYOUT_UNDO_MAX_HISTORY) undoStackRef.current.shift()
    redoStackRef.current = []
    setLayoutCanUndo(true)
    setLayoutCanRedo(false)
  }, [])

  const layoutUndo = useCallback(() => {
    const prev = undoStackRef.current.pop()
    if (!prev) return
    redoStackRef.current.push(JSON.parse(JSON.stringify(placementsRef.current)))
    setPlacements(prev)
    setLayoutCanUndo(undoStackRef.current.length > 0)
    setLayoutCanRedo(true)
  }, [])

  const layoutRedo = useCallback(() => {
    const prev = redoStackRef.current.pop()
    if (!prev) return
    undoStackRef.current.push(JSON.parse(JSON.stringify(placementsRef.current)))
    setPlacements(prev)
    setLayoutCanUndo(true)
    setLayoutCanRedo(redoStackRef.current.length > 0)
  }, [])

  const clearLayoutHistory = useCallback(() => {
    undoStackRef.current = []
    redoStackRef.current = []
    setLayoutCanUndo(false)
    setLayoutCanRedo(false)
  }, [])

  const setPlacementsWithUndo = useCallback((updater: Placement[] | ((prev: Placement[]) => Placement[])) => {
    pushLayoutSnapshot()
    setPlacements(updater)
  }, [pushLayoutSnapshot])

  useEffect(() => {
    setLayoutUndoRedo({
      canUndo: layoutCanUndo,
      canRedo: layoutCanRedo,
      onUndo: layoutUndo,
      onRedo: layoutRedo,
    })
    return () => setLayoutUndoRedo(null)
  }, [layoutCanUndo, layoutCanRedo, layoutUndo, layoutRedo, setLayoutUndoRedo])

  useEffect(() => {
    if (openedPattern?.id) clearLayoutHistory()
  }, [openedPattern?.id, clearLayoutHistory])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as Node
      if (target && typeof (target as Element).closest === 'function' && (target as Element).closest('input, textarea, [contenteditable="true"]')) return
      const isMac = navigator.platform.toLowerCase().includes('mac')
      const mod = isMac ? e.metaKey : e.ctrlKey
      if (!mod) return
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault()
        if (e.shiftKey) layoutRedo()
        else layoutUndo()
      } else if (e.key === 'y') {
        e.preventDefault()
        layoutRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [layoutUndo, layoutRedo])

  useEffect(() => {
    const onRequestPrint = () => setPrintOpen(true)
    window.addEventListener('patternsoft-request-print', onRequestPrint)
    return () => window.removeEventListener('patternsoft-request-print', onRequestPrint)
  }, [])

  const runAutoPlace = useCallback(() => {
    if (!visiblePieces.length) {
      clearLayoutHistory()
      setPlacements([])
      return
    }
    clearLayoutHistory()
    setPlacements((prev) => {
      const result = autoNestBest({
        pieces: visiblePieces,
        sheetWidthMm,
        gapMm,
        rotationAllowed,
        mirrorAllowed,
      })
      return result.map((np) => {
        if (lockedPieceIds.has(np.pieceId)) {
          const old = prev.find((p) => p.pieceId === np.pieceId)
          if (old) return old
        }
        return np
      })
    })
  }, [gapMm, visiblePieces, sheetWidthMm, lockedPieceIds, clearLayoutHistory, rotationAllowed, mirrorAllowed])

  useEffect(() => {
    if (!visiblePieces.length) {
      setPlacements([])
      return
    }
    setPlacements((prev) => {
      const result = autoNestBest({
        pieces: visiblePieces,
        sheetWidthMm,
        gapMm,
        rotationAllowed,
        mirrorAllowed,
      })
      return result.map((np) => {
        if (lockedPieceIds.has(np.pieceId)) {
          const old = prev.find((p) => p.pieceId === np.pieceId)
          if (old) return old
        }
        return np
      })
    })
  }, [gapMm, visiblePieces, sheetWidthMm, rotationAllowed, mirrorAllowed])

  const placementById = useMemo(() => {
    const m = new Map<string, Placement>()
    for (const p of placements) m.set(p.pieceId, p)
    return m
  }, [placements])

  const placedPieces = useMemo(() => {
    return visiblePieces.map((p) => {
      const pl = placementById.get(p.id) ?? { pieceId: p.id, x: 0, y: 0, rotationDeg: 0 }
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
    // True polygon area (rotation/mirror-invariant), not each piece's bounding-box
    // area — bbox area overstates fabric usage for anything that isn't a rectangle.
    let piecesArea = 0
    for (const p of placedPieces) {
      piecesArea += getPieceAreaMm(p)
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

  // Auto-nest can't produce overlaps (shelf packing avoids them by construction),
  // but manual dragging can — surface it so a bad manual placement doesn't
  // silently make it into an export.
  const overlappingPieceIds = useMemo(() => findOverlappingPieces(placedPieces), [placedPieces])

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
    pushLayoutSnapshot()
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
    let newX = dragging.initial.x + dx
    let newY = dragging.initial.y + dy
    if (snapToFabricEdge) {
      const piece = placedPieces.find((p) => p.id === dragging.id)
      if (piece) {
        const b = getBounds(piece)
        const left = b.minX + newX
        const right = b.maxX + newX
        const top = b.minY + newY
        const bottom = b.maxY + newY
        if (Math.abs(left) <= SNAP_EDGE_THRESHOLD_MM) newX = -b.minX
        else if (Math.abs(right - sheetWidthMm) <= SNAP_EDGE_THRESHOLD_MM) newX = sheetWidthMm - b.maxX
        if (Math.abs(top) <= SNAP_EDGE_THRESHOLD_MM) newY = -b.minY
        else if (Math.abs(bottom - usedHeight) <= SNAP_EDGE_THRESHOLD_MM) newY = usedHeight - b.maxY
      }
    }
    setPlacements((prev) => prev.map((pl) => (pl.pieceId === dragging.id ? { ...pl, x: newX, y: newY } : pl)))
  }

  const onPointerUp = () => {
    if (dragging && snapToFabricEdge) {
      const piece = placedPieces.find((p) => p.id === dragging.id)
      const pl = placementById.get(dragging.id)
      if (piece && pl) {
        const b = getBounds(piece)
        let x = pl.x
        let y = pl.y
        const left = b.minX + x
        const right = b.maxX + x
        const top = b.minY + y
        const bottom = b.maxY + y
        if (Math.abs(left) <= SNAP_EDGE_THRESHOLD_MM) x = -b.minX
        else if (Math.abs(right - sheetWidthMm) <= SNAP_EDGE_THRESHOLD_MM) x = sheetWidthMm - b.maxX
        if (Math.abs(top) <= SNAP_EDGE_THRESHOLD_MM) y = -b.minY
        else if (Math.abs(bottom - usedHeight) <= SNAP_EDGE_THRESHOLD_MM) y = usedHeight - b.maxY
        if (x !== pl.x || y !== pl.y) {
          setPlacements((prev) => prev.map((p) => (p.pieceId === dragging.id ? { ...p, x, y } : p)))
        }
      }
    }
    setDragging(null)
  }

  const selectedPlacement = selectedPieceId ? (placementById.get(selectedPieceId) ?? null) : null

  if (!openedPattern || openedPattern.type !== 'visual') {
    return (
      <div className="panel-chrome" style={{ padding: 'var(--space-4)' }}>
        <EmptyState
          compact
          title="Layout currently supports visual patterns only. Open a visual pattern to arrange pieces for print."
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full min-h-0" style={{ gap: 'var(--space-3)' }}>
      <div className="flex items-center justify-between flex-wrap" style={{ gap: 'var(--space-3)' }}>
        <div>
          <h2 className="text-window-title" style={{ color: 'var(--color-text)' }}>Layout / Marker</h2>
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Sheet width: {mmToUnit(sheetWidthMm, settings.units).toFixed(settings.units === 'in' ? 2 : 0)} {settings.units} · Used height: {mmToUnit(usedHeight, settings.units).toFixed(settings.units === 'in' ? 2 : 0)} {settings.units} · Utilization: {(utilization * 100).toFixed(0)}%
          </p>
          {outOfBoundPieceIds.size > 0 && (
            <p className="text-small" style={{ color: 'var(--color-warning)', marginTop: 'var(--space-1)' }}>
              {outOfBoundPieceIds.size} piece(s) extend outside sheet bounds. Adjust position or sheet width.
            </p>
          )}
          {overlappingPieceIds.size > 0 && (
            <p className="text-small" role="alert" style={{ color: 'var(--color-error)', marginTop: 'var(--space-1)' }}>
              {overlappingPieceIds.size} piece(s) overlap. Move them apart before exporting.
            </p>
          )}
        </div>
        <div className="flex items-center flex-wrap" style={{ gap: 'var(--space-2)' }}>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small focus-outline"
            disabled={!layoutCanUndo}
            onClick={layoutUndo}
            title="Undo (Ctrl/Cmd+Z)"
            aria-label="Undo"
          >
            Undo
          </button>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small focus-outline"
            disabled={!layoutCanRedo}
            onClick={layoutRedo}
            title="Redo (Ctrl/Cmd+Shift+Z)"
            aria-label="Redo"
          >
            Redo
          </button>
          <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => setExportOpen(true)} aria-label="Export">
            Export…
          </button>
          <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => setPrintOpen(true)} aria-label="Print">
            Print…
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]" style={{ gap: 'var(--space-3)' }}>
        <div className="panel-chrome overflow-auto flex flex-col" style={{ padding: 'var(--space-4)', gap: 'var(--space-3)' }}>
          <section>
            <h3 className="text-small font-medium" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-2)' }}>Fabric setup</h3>
            <div className="grid grid-cols-2" style={{ gap: 'var(--space-2)' }}>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Width ({settings.units})</span>
                <input
                  type="number"
                  min={1}
                  step={settings.units === 'in' ? 0.5 : 1}
                  value={mmToUnit(sheetWidthMm, settings.units)}
                  onChange={(e) => setSheetWidthMm(Math.max(1, unitToMm(Number(e.target.value) || 0, settings.units)))}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  aria-label={`Sheet width in ${settings.units}`}
                />
              </label>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Buffer ({settings.units})</span>
                <input
                  type="number"
                  min={0}
                  step={settings.units === 'in' ? 0.1 : 1}
                  value={mmToUnit(gapMm, settings.units)}
                  onChange={(e) => setGapMm(Math.max(0, unitToMm(Number(e.target.value) || 0, settings.units)))}
                  className="input-base w-full px-3 py-2 text-small font-mono focus-outline"
                  aria-label={`Gap/buffer in ${settings.units}`}
                />
              </label>
            </div>
            <div className="flex flex-col" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={rotationAllowed} onChange={(e) => setRotationAllowed(e.target.checked)} aria-label="Rotation allowed" />
                Rotation allowed
              </label>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={mirrorAllowed} onChange={(e) => setMirrorAllowed(e.target.checked)} aria-label="Mirror allowed" />
                Mirror allowed
              </label>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={snapToFabricEdge} onChange={(e) => setSnapToFabricEdge(e.target.checked)} aria-label="Snap to fabric edge" />
                Snap to fabric edge
              </label>
            </div>
            <button type="button" className="btn-primary w-full px-3 py-2 text-small focus-outline" style={{ marginTop: 'var(--space-2)' }} onClick={runAutoPlace} aria-label="Auto place pieces">
              Auto Place
            </button>
          </section>
          <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            <div className="text-small font-medium" style={{ color: 'var(--color-text)' }}>Pieces</div>
            {pieces.map((p) => (
              <div key={p.id} className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <span className="text-small truncate flex-1 min-w-0">{p.name || p.id}</span>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setLockedPieceIds((prev) => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}
                  title={lockedPieceIds.has(p.id) ? 'Unlock piece' : 'Lock piece (excluded from Auto Place)'}
                  aria-label={lockedPieceIds.has(p.id) ? 'Unlock piece' : 'Lock piece'}
                >
                  {lockedPieceIds.has(p.id) ? 'Locked' : 'Lock'}
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setHiddenPieceIds((prev) => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}
                  title={hiddenPieceIds.has(p.id) ? 'Show piece' : 'Hide piece'}
                  aria-label={hiddenPieceIds.has(p.id) ? 'Show piece' : 'Hide piece'}
                >
                  {hiddenPieceIds.has(p.id) ? 'Show' : 'Hide'}
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small w-full focus-outline"
            onClick={runAutoPlace}
            aria-label="Re-nest pieces"
          >
            Re-nest
          </button>

          {selectedPlacement && (
            <div className="panel-chrome flex flex-col" style={{ padding: 'var(--space-3)', gap: 'var(--space-2)' }}>
              <div className="text-small font-medium" style={{ color: 'var(--color-text)' }}>Selected</div>
              <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, rotationDeg: (pl.rotationDeg - 1 + 360) % 360 } : pl)))}
                  title="Rotate −1°"
                >
                  −1°
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, rotationDeg: (pl.rotationDeg + 1) % 360 } : pl)))}
                  title="Rotate +1°"
                  aria-label="Rotate plus 1 degree"
                >
                  +1°
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, rotationDeg: (pl.rotationDeg + 90) % 360 } : pl)))}
                  aria-label="Rotate 90 degrees"
                >
                  Rotate 90°
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, x: gapMm, y: gapMm } : pl)))}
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
              const isOverlapping = overlappingPieceIds.has(p.id)
              return (
                <g
                  key={p.id}
                  transform={`translate(${pl.x} ${pl.y})`}
                  onPointerDown={(e) => onPointerDown(e, p.id)}
                  style={{ cursor: 'grab' }}
                >
                  <g transform={`rotate(${pl.rotationDeg} ${cx} ${cy})`}>
                    <path
                      d={pieceToPathD(p)}
                      fill={isOverlapping ? 'var(--color-error)' : 'none'}
                      fillOpacity={isOverlapping ? 0.12 : undefined}
                      stroke={isOverlapping ? 'var(--color-error)' : isSel ? 'var(--color-accent)' : 'var(--color-ink)'}
                      strokeWidth={isOverlapping ? 2 : 1.2}
                    />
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
        grading={(visual as { grading?: GradingTable })?.grading ?? SINGLE_SIZE_GRADING}
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
        defaultIncludeSeamAllowance={true}
        sheetWidthMm={sheetWidthMm}
        gapMm={gapMm}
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

