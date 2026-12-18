import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PatternRecord } from '../services/repository'
import type { PatternPiece, GradingTable } from '../types/visual'
import { getBounds, getPieceAreaMm, pieceToPathD } from '../services/visualEngine'
import { pieceLabelPlacement } from '../services/pieceRendering'
import { cutText, pieceDisplayName } from '../utils/pieceLabel'
import { applyPlacement, centerOf } from '../services/layout/placement'
import { type Placement } from '../services/layout/autoNest'
import { INTERFACING_WIDTH_MM, estimateInterfacingMm, formatFabricLength, layoutCopies, layoutWidthMm, nestForCutting, sourceIdOf } from '../services/layout/cutting'
import { findOverlappingPieces } from '../services/layout/collision'
import { ExportDialog } from '../components/ExportDialog'
import { PrintPreviewDialog } from '../components/PrintPreviewDialog'
import { EmptyState } from '../components/EmptyState'
import { SINGLE_SIZE_GRADING } from '../services/visualDefaults'
import { useSettings } from '../context/SettingsContext'
import { useLayoutUndoContext } from '../context/LayoutUndoContext'
import { mmToUnit } from '../utils/units'
import { LengthInput } from '../ui/LengthInput'
import { markUsed } from '../services/census'
import { t as tr } from '../i18n'

const LAYOUT_UNDO_MAX_HISTORY = 20

type XY = { x: number; y: number }

export function LayoutView({ openedPattern }: { openedPattern: PatternRecord | null }) {
  const { settings } = useSettings()
  useEffect(() => markUsed('features', 'cutting_layout'), [])
  const visual = (openedPattern?.visual ?? null) as { pieces?: unknown } | null
  const pieces = useMemo<PatternPiece[]>(() => (Array.isArray(visual?.pieces) ? (visual?.pieces as PatternPiece[]) : []), [visual?.pieces])
  const [hiddenPieceIds, setHiddenPieceIds] = useState<Set<string>>(() => new Set())
  const visiblePieces = useMemo(() => pieces.filter((p) => !hiddenPieceIds.has(p.id)), [pieces, hiddenPieceIds])
  // Folded selvedge to selvedge (the usual way) or a single layer.
  const [folded, setFolded] = useState(true)
  const copies = useMemo(() => layoutCopies(visiblePieces, folded), [visiblePieces, folded])
  const interfacingMm = useMemo(() => estimateInterfacingMm(visiblePieces), [visiblePieces])
  const cutPieces = useMemo(() => copies.map((c) => c.cut), [copies])
  const cutCenterById = useMemo(() => {
    const m = new Map<string, XY>()
    for (const c of cutPieces) m.set(c.id, centerOf(c))
    return m
  }, [cutPieces])

  // Typical home-sewing fabric: 60″ in imperial regions, 150 cm elsewhere.
  const [sheetWidthMm, setSheetWidthMm] = useState<number>(() => (settings.units === 'in' ? 1524 : 1500))
  /** Width pieces are laid on: half the fabric when it is folded (x = 0 is the fold). */
  const layWidth = layoutWidthMm(sheetWidthMm, folded)
  const [gapMm, setGapMm] = useState<number>(10)
  const [rotationAllowed, setRotationAllowed] = useState(true)
  const [mirrorAllowed, setMirrorAllowed] = useState(false)
  const [respectGrain, setRespectGrain] = useState(true)
  const [snapToFabricEdge, setSnapToFabricEdge] = useState(true)
  const SNAP_EDGE_THRESHOLD_MM = 20
  const [placements, setPlacements] = useState<Placement[]>([])
  const [lockedPieceIds, setLockedPieceIds] = useState<Set<string>>(() => new Set())
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null)
  const [dragging, setDragging] = useState<null | { id: string; start: XY; initial: Placement }>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const movedRef = useRef(false)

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
    if (!cutPieces.length) {
      clearLayoutHistory()
      setPlacements([])
      return
    }
    clearLayoutHistory()
    setPlacements((prev) => {
      const result = nestForCutting(copies, { widthMm: layWidth, gapMm, rotationAllowed, mirrorAllowed, respectGrain })
      return result.map((np) => {
        if (lockedPieceIds.has(sourceIdOf(np.pieceId))) {
          const old = prev.find((p) => p.pieceId === np.pieceId)
          if (old) return old
        }
        return np
      })
    })
  }, [gapMm, cutPieces, copies, layWidth, lockedPieceIds, clearLayoutHistory, rotationAllowed, mirrorAllowed, respectGrain])

  useEffect(() => {
    if (!cutPieces.length) {
      setPlacements([])
      return
    }
    setPlacements((prev) => {
      const result = nestForCutting(copies, { widthMm: layWidth, gapMm, rotationAllowed, mirrorAllowed, respectGrain })
      return result.map((np) => {
        if (lockedPieceIds.has(sourceIdOf(np.pieceId))) {
          const old = prev.find((p) => p.pieceId === np.pieceId)
          if (old) return old
        }
        return np
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- locks only matter on a manual re-nest
  }, [gapMm, cutPieces, copies, layWidth, rotationAllowed, mirrorAllowed, respectGrain])

  const placementById = useMemo(() => {
    const m = new Map<string, Placement>()
    for (const p of placements) m.set(p.pieceId, p)
    return m
  }, [placements])

  /** Real pieces (stitch line, notches, grain…) in layout coordinates — what gets exported/printed. */
  const placedPieces = useMemo(() => {
    return copies.map((c) => {
      const pl = placementById.get(c.id) ?? { pieceId: c.id, x: 0, y: 0, rotationDeg: 0 }
      return applyPlacement(c.piece, pl, cutCenterById.get(c.id))
    })
  }, [copies, placementById, cutCenterById])

  /** Other halves of fold pieces laid out unfolded (single layer). */
  const placedOtherHalves = useMemo(() => {
    const out: PatternPiece[] = []
    for (const c of copies) {
      if (!c.otherHalf) continue
      const pl = placementById.get(c.id) ?? { pieceId: c.id, x: 0, y: 0, rotationDeg: 0 }
      out.push(applyPlacement(c.otherHalf, pl, cutCenterById.get(c.id)))
    }
    return out
  }, [copies, placementById, cutCenterById])

  /** Cutting outlines in layout coordinates — used for bounds, overlap and fabric usage. */
  const placedCut = useMemo(() => {
    return cutPieces.map((p) => {
      const pl = placementById.get(p.id) ?? { pieceId: p.id, x: 0, y: 0, rotationDeg: 0 }
      return applyPlacement(p, pl, cutCenterById.get(p.id))
    })
  }, [cutPieces, placementById, cutCenterById])

  const layoutBounds = useMemo(() => {
    let minX = 0
    let minY = 0
    let maxX = layWidth
    let maxY = 500
    for (const p of placedCut) {
      const b = getBounds(p)
      minX = Math.min(minX, b.minX)
      minY = Math.min(minY, b.minY)
      maxX = Math.max(maxX, b.maxX)
      maxY = Math.max(maxY, b.maxY)
    }
    return { minX, minY, maxX, maxY }
  }, [placedCut, layWidth])

  const usedHeight = useMemo(() => {
    let maxY = 0
    for (const p of placedCut) {
      const b = getBounds(p)
      maxY = Math.max(maxY, b.maxY)
    }
    return Math.max(1, maxY + gapMm)
  }, [gapMm, placedCut])

  const utilization = useMemo(() => {
    const sheetArea = layWidth * usedHeight
    // True polygon area (rotation/mirror-invariant), not each piece's bounding-box
    // area — bbox area overstates fabric usage for anything that isn't a rectangle.
    let piecesArea = 0
    for (const p of placedCut) {
      piecesArea += getPieceAreaMm(p)
    }
    if (sheetArea <= 0) return 0
    return Math.max(0, Math.min(1, piecesArea / sheetArea))
  }, [placedCut, layWidth, usedHeight])

  const outOfBoundPieceIds = useMemo(() => {
    const ids: string[] = []
    for (const p of placedCut) {
      const b = getBounds(p)
      if (b.minX < -1.5 || b.maxX > layWidth + 0.5 || b.minY < -0.5) ids.push(p.id)
    }
    return new Set(ids)
  }, [placedCut, layWidth])

  // Auto-nest can't produce overlaps (shelf packing avoids them by construction),
  // but manual dragging can — surface it so a bad manual placement doesn't
  // silently make it into an export.
  const overlappingPieceIds = useMemo(() => findOverlappingPieces(placedCut), [placedCut])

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
    // The undo step is taken on the first real move, so a click that only selects adds none.
    movedRef.current = false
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
    if (!movedRef.current) {
      if (Math.hypot(dx, dy) < 1) return
      movedRef.current = true
      pushLayoutSnapshot()
    }
    let newX = dragging.initial.x + dx
    let newY = dragging.initial.y + dy
    if (snapToFabricEdge) {
      const piece = placedCut.find((p) => p.id === dragging.id)
      const cur = placementById.get(dragging.id)
      if (piece && cur) {
        // Bounds with the translation taken out, so `b + newX` is where the piece would land.
        const pb = getBounds(piece)
        const b = { minX: pb.minX - cur.x, maxX: pb.maxX - cur.x, minY: pb.minY - cur.y, maxY: pb.maxY - cur.y }
        const left = b.minX + newX
        const right = b.maxX + newX
        const top = b.minY + newY
        const bottom = b.maxY + newY
        if (Math.abs(left) <= SNAP_EDGE_THRESHOLD_MM) newX = -b.minX
        else if (Math.abs(right - layWidth) <= SNAP_EDGE_THRESHOLD_MM) newX = layWidth - b.maxX
        if (Math.abs(top) <= SNAP_EDGE_THRESHOLD_MM) newY = -b.minY
        else if (Math.abs(bottom - usedHeight) <= SNAP_EDGE_THRESHOLD_MM) newY = usedHeight - b.maxY
      }
    }
    setPlacements((prev) => prev.map((pl) => (pl.pieceId === dragging.id ? { ...pl, x: newX, y: newY } : pl)))
  }

  const onPointerUp = () => {
    if (dragging && snapToFabricEdge) {
      const piece = placedCut.find((p) => p.id === dragging.id)
      const pl = placementById.get(dragging.id)
      if (piece && pl) {
        const pb = getBounds(piece)
        const b = { minX: pb.minX - pl.x, maxX: pb.maxX - pl.x, minY: pb.minY - pl.y, maxY: pb.maxY - pl.y }
        let x = pl.x
        let y = pl.y
        const left = b.minX + x
        const right = b.maxX + x
        const top = b.minY + y
        const bottom = b.maxY + y
        if (Math.abs(left) <= SNAP_EDGE_THRESHOLD_MM) x = -b.minX
        else if (Math.abs(right - layWidth) <= SNAP_EDGE_THRESHOLD_MM) x = layWidth - b.maxX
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

  // Arrow keys nudge the selected piece (Shift: 10×), R turns it a quarter, Esc lets go.
  useEffect(() => {
    if (!selectedPieceId) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as Element | null
      if (t?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const step = e.shiftKey ? 10 : 1
      const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
      if (move[e.key]) {
        e.preventDefault()
        const [dx, dy] = move[e.key]
        setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPieceId ? { ...pl, x: pl.x + dx, y: pl.y + dy } : pl)))
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPieceId ? { ...pl, rotationDeg: (pl.rotationDeg + 90) % 360 } : pl)))
      } else if (e.key === 'Escape') {
        setSelectedPieceId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedPieceId, setPlacementsWithUndo])

  // Name labels go where they clear the grainline, darts and inner lines. The spot only
  // depends on how a piece is turned, not where it sits, so it is cached per turn and moved
  // along with the piece while dragging.
  const labelCache = useRef(new Map<string, { dx: number; dy: number; fs: number }>())
  useEffect(() => {
    labelCache.current.clear()
  }, [copies])
  const minFs = Math.max(10, (layoutBounds.maxY - layoutBounds.minY + 40) / 70)
  const labelSpots = placedPieces.map((p, i) => {
    const pl = placementById.get(p.id)
    const cut = placedCut[i]
    const b = getBounds(cut)
    const key = `${p.id}|${pl?.rotationDeg ?? 0}|${pl?.mirror ? 1 : 0}|${Math.round(minFs)}`
    let hit = labelCache.current.get(key)
    if (!hit) {
      // Readable on screen (the view scales with the fabric) but never wider than the piece.
      const name = pieceDisplayName(p.name)
      const fits = ((b.maxX - b.minX) * 0.85) / (name.length * 0.6 + 0.4)
      let fs = Math.max(10, Math.min(Math.max(minFs, 28), fits, (b.maxY - b.minY) * 0.15))
      let spot = pieceLabelPlacement(p, name.length * fs * 0.6 + fs * 0.4, fs * 2.4)
      // Smaller text rather than text across the grainline or a dart.
      for (let k = 0; k < 4 && !spot.clear && fs * 0.8 >= 8; k++) {
        fs *= 0.8
        spot = pieceLabelPlacement(p, name.length * fs * 0.6 + fs * 0.4, fs * 2.4)
      }
      hit = { dx: spot.x - b.minX, dy: spot.y - b.minY, fs }
      labelCache.current.set(key, hit)
    }
    return { x: b.minX + hit.dx, y: b.minY + hit.dy, fs: hit.fs }
  })

  if (!openedPattern || openedPattern.type !== 'visual') {
    return (
      <div className="panel-chrome" style={{ padding: 'var(--space-4)' }}>
        <EmptyState
          compact
          title={tr('Layout currently supports visual patterns only. Open a visual pattern to arrange pieces for print.')}
        />
      </div>
    )
  }

  return (
    <div className="@container flex flex-col h-full min-h-0 overflow-auto" style={{ gap: 'var(--space-3)' }}>
      <div className="flex items-center justify-between flex-wrap" style={{ gap: 'var(--space-3)' }}>
        <div>
          <h2 className="text-window-title" style={{ color: 'var(--color-text)' }}>{tr('Cutting layout')}</h2>
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            {tr('Fabric')}{' '}{mmToUnit(sheetWidthMm, settings.units).toFixed(0)} {settings.units === 'in' ? '″' : settings.units}{' '}{tr('wide,')}{' '}
            {folded ? tr('folded in half') : tr('single layer')}{' '}{tr('· you need')}{' '}
            <strong style={{ color: 'var(--color-text)' }}>{formatFabricLength(usedHeight, settings.units)}</strong>{' '}
            · {(utilization * 100).toFixed(0)}{tr('% of the fabric used · dashed lines are the stitching lines')}
          </p>
          {interfacingMm != null && (
            <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              {tr('Interfacing,')}{' '}{mmToUnit(INTERFACING_WIDTH_MM, settings.units).toFixed(0)} {settings.units === 'in' ? '″' : settings.units}{' '}{tr('wide, single layer: about')}{' '}
              <strong style={{ color: 'var(--color-text)' }}>{formatFabricLength(interfacingMm, settings.units)}</strong>
            </p>
          )}
          {outOfBoundPieceIds.size > 0 && (
            <p className="text-small" style={{ color: 'var(--color-warning)', marginTop: 'var(--space-1)' }}>
              {outOfBoundPieceIds.size === 1 ? tr('One piece is') : tr('{0} pieces are', outOfBoundPieceIds.size)}{' '}{tr('wider than the fabric. Use wider fabric, rotate the piece, or move it.')}
            </p>
          )}
          {overlappingPieceIds.size > 0 && (
            <p className="text-small" role="alert" style={{ color: 'var(--color-error)', marginTop: 'var(--space-1)' }}>
              {tr('{0} pieces overlap. Drag them apart before you print or cut.', overlappingPieceIds.size)}
            </p>
          )}
        </div>
        <div className="flex items-center flex-wrap" style={{ gap: 'var(--space-2)' }}>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small focus-outline"
            disabled={!layoutCanUndo}
            onClick={layoutUndo}
            title={tr('Undo (Ctrl/Cmd+Z)')}
            aria-label={tr('Undo')}
          >
            {tr('Undo')}
          </button>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small focus-outline"
            disabled={!layoutCanRedo}
            onClick={layoutRedo}
            title={tr('Redo (Ctrl/Cmd+Shift+Z)')}
            aria-label={tr('Redo')}
          >
            {tr('Redo')}
          </button>
          <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => setExportOpen(true)} aria-label={tr('Export')}>
            {tr('Export…')}
          </button>
          <button type="button" className="btn-secondary px-3 py-2 text-small focus-outline" onClick={() => setPrintOpen(true)} aria-label={tr('Print')}>
            {tr('Print…')}
          </button>
        </div>
      </div>

      {/* Side by side when the view is wide enough; otherwise the layout goes first, full width,
          with the fabric options under it (the page scrolls). */}
      <div className="flex-1 min-h-0 grid grid-cols-1 @[820px]:grid-cols-[300px_minmax(0,1fr)]" style={{ gap: 'var(--space-3)' }}>
        <div className="panel-chrome overflow-auto flex flex-col order-2 @[820px]:order-1" style={{ padding: 'var(--space-4)', gap: 'var(--space-3)' }}>
          <section>
            <h3 className="text-small font-medium" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-2)' }}>{tr('Your fabric')}</h3>
            <div className="flex flex-wrap" style={{ gap: 6, marginBottom: 'var(--space-2)' }} role="group" aria-label={tr('Common fabric widths')}>
              {(settings.units === 'in'
                ? [{ mm: 1143, label: '45″' }, { mm: 1372, label: '54″' }, { mm: 1524, label: '60″' }]
                : [{ mm: 1120, label: tr('112 cm') }, { mm: 1400, label: tr('140 cm') }, { mm: 1500, label: tr('150 cm') }]
              ).map((w) => (
                <button
                  key={w.mm}
                  type="button"
                  className="toggle-chip"
                  aria-pressed={Math.abs(sheetWidthMm - w.mm) < 1}
                  onClick={() => setSheetWidthMm(w.mm)}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap" style={{ gap: 6, marginBottom: 'var(--space-2)' }} role="group" aria-label={tr('How the fabric is laid out')}>
              <button type="button" className="toggle-chip" aria-pressed={folded} onClick={() => setFolded(true)}>
                {tr('Folded in half')}
              </button>
              <button type="button" className="toggle-chip" aria-pressed={!folded} onClick={() => setFolded(false)}>
                {tr('Single layer')}
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>
              {folded
                ? tr('Selvedges together, cut through both layers: pairs come out mirrored, fold pieces go on the fold.')
                : tr('For slippery fabric, big prints or one-way designs. Every copy is laid out; fold pieces are opened out.')}
            </p>
            <div className="grid grid-cols-2" style={{ gap: 'var(--space-2)' }}>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{tr('Fabric width ({0})', settings.units)}</span>
                <LengthInput
                  valueMm={sheetWidthMm}
                  units={settings.units}
                  minMm={100}
                  width="100%"
                  ariaLabel={tr('Fabric width')}
                  onCommit={setSheetWidthMm}
                />
              </label>
              <label className="block text-small">
                <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{tr('Space between ({0})', settings.units)}</span>
                <LengthInput
                  valueMm={gapMm}
                  units={settings.units}
                  width="100%"
                  ariaLabel={tr('Space between pieces')}
                  onCommit={setGapMm}
                />
              </label>
            </div>
            <div className="flex flex-col" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
              <label className="flex items-start text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds mt-0.5" checked={respectGrain} onChange={(e) => setRespectGrain(e.target.checked)} aria-label={tr('Keep grainlines along the fabric')} />
                <span>
                  {tr('Keep grainlines along the fabric')}
                  <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    {tr('Recommended — pieces only turn end-over-end, so they hang straight.')}
                  </span>
                </span>
              </label>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={rotationAllowed} onChange={(e) => setRotationAllowed(e.target.checked)} aria-label={tr('Rotation allowed')} />
                {respectGrain ? tr('Turn pieces without a grainline') : tr('Allow turning pieces')}
              </label>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={mirrorAllowed} onChange={(e) => setMirrorAllowed(e.target.checked)} aria-label={tr('Mirror allowed')} />
                {tr('Allow flipping pieces over')}
              </label>
              <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                <input type="checkbox" className="checkbox-ds" checked={snapToFabricEdge} onChange={(e) => setSnapToFabricEdge(e.target.checked)} aria-label={tr('Snap to fabric edge')} />
                {tr('Snap to fabric edge')}
              </label>
            </div>
            <button type="button" className="btn-primary w-full px-3 py-2 text-small focus-outline" style={{ marginTop: 'var(--space-2)' }} onClick={runAutoPlace} aria-label={tr('Arrange pieces again')}>
              {tr('Arrange again')}
            </button>
          </section>
          <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            <div className="text-small font-medium" style={{ color: 'var(--color-text)' }}>{tr('Pieces')}</div>
            {pieces.map((p) => (
              <div key={p.id} className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <span className="text-small truncate flex-1 min-w-0">{p.name ? pieceDisplayName(p.name) : p.id}</span>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setLockedPieceIds((prev) => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}
                  title={lockedPieceIds.has(p.id) ? tr('Unlock piece') : tr('Lock piece (stays put when you arrange again)')}
                  aria-label={lockedPieceIds.has(p.id) ? tr('Unlock piece') : tr('Lock piece')}
                >
                  {lockedPieceIds.has(p.id) ? tr('Locked') : tr('Lock')}
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setHiddenPieceIds((prev) => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next })}
                  title={hiddenPieceIds.has(p.id) ? tr('Show piece') : tr('Hide piece')}
                  aria-label={hiddenPieceIds.has(p.id) ? tr('Show piece') : tr('Hide piece')}
                >
                  {hiddenPieceIds.has(p.id) ? tr('Show') : tr('Hide')}
                </button>
              </div>
            ))}
          </div>

        </div>

        <div className="panel-chrome p-2 overflow-hidden flex flex-col min-h-[460px] @[820px]:min-h-0 order-1 @[820px]:order-2">
          <svg
            ref={svgRef}
            className="w-full flex-1 min-h-0"
            viewBox={`${layoutBounds.minX - 20} ${layoutBounds.minY - 20} ${(layoutBounds.maxX - layoutBounds.minX) + 40} ${(layoutBounds.maxY - layoutBounds.minY) + 40}`}
            onPointerDown={(e) => {
              if (!(e.target as Element).closest('[data-piece-id]')) setSelectedPieceId(null)
            }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{ touchAction: 'none' }}
          >
            <defs>
              <marker id="layout-grain-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0 1 L9 5 L0 9" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.5" />
              </marker>
            </defs>
            <rect
              x={0}
              y={0}
              width={layWidth}
              height={usedHeight}
              fill="color-mix(in srgb, var(--color-accent) 6%, transparent)"
              stroke="var(--color-accent)"
              strokeWidth={1.2}
              strokeDasharray="8 5"
              vectorEffect="non-scaling-stroke"
            />
            {folded && (
              <g pointerEvents="none">
                <line x1={0} y1={0} x2={0} y2={usedHeight} stroke="var(--color-accent)" strokeWidth={3} vectorEffect="non-scaling-stroke" />
                <text
                  x={-8}
                  y={usedHeight / 2}
                  transform={`rotate(-90 -8 ${usedHeight / 2})`}
                  textAnchor="middle"
                  fontSize={Math.max(12, layWidth * 0.022)}
                  fontWeight={600}
                  fill="var(--color-accent)"
                  style={{ fontFamily: 'Inter, system-ui, sans-serif', letterSpacing: '0.12em' }}
                >
                  {tr('FOLD')}
                </text>
                <text
                  x={layWidth + 8}
                  y={usedHeight / 2}
                  transform={`rotate(90 ${layWidth + 8} ${usedHeight / 2})`}
                  textAnchor="middle"
                  fontSize={Math.max(10, layWidth * 0.018)}
                  fill="var(--color-text-muted)"
                  style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
                >
                  {tr('selvedges')}
                </text>
              </g>
            )}
            {placedPieces.map((p, i) => {
              const cut = placedCut[i]
              const isSel = selectedPieceId === p.id
              const isOverlapping = overlappingPieceIds.has(p.id)
              const { x: lx, y: ly, fs } = labelSpots[i]
              return (
                <g key={p.id} data-piece-id={p.id} onPointerDown={(e) => onPointerDown(e, p.id)} style={{ cursor: "grab" }}>
                  <path
                    d={pieceToPathD(cut)}
                    fill={isOverlapping ? 'var(--color-error)' : isSel ? 'var(--color-accent)' : 'var(--color-surface)'}
                    fillOpacity={isOverlapping ? 0.14 : isSel ? 0.1 : 0.9}
                    stroke={isOverlapping ? 'var(--color-error)' : isSel ? 'var(--color-accent)' : 'var(--color-drawing)'}
                    strokeWidth={isOverlapping || isSel ? 2.4 : 1.6}
                    vectorEffect="non-scaling-stroke"
                  />
                  {copies[i].cut.points !== copies[i].piece.points && (
                    <path
                      d={pieceToPathD(p)}
                      fill="none"
                      stroke="var(--color-text-muted)"
                      strokeWidth={1}
                      strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="none"
                    />
                  )}
                  {p.grainLine && (
                    <line
                      x1={p.grainLine.from.x}
                      y1={p.grainLine.from.y}
                      x2={p.grainLine.to.x}
                      y2={p.grainLine.to.y}
                      stroke="var(--color-text-muted)"
                      strokeWidth={1.2}
                      vectorEffect="non-scaling-stroke"
                      markerStart="url(#layout-grain-arrow)"
                      markerEnd="url(#layout-grain-arrow)"
                      pointerEvents="none"
                    />
                  )}
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={fs}
                    fontWeight={600}
                    fill="var(--color-text)"
                    stroke="var(--color-surface)"
                    strokeWidth={fs * 0.25}
                    paintOrder="stroke"
                    pointerEvents="none"
                    style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
                  >
                    <tspan x={lx} dy={-fs * 0.6}>{pieceDisplayName(p.name)}</tspan>
                    <tspan x={lx} dy={fs * 1.25} fontWeight={400} fontSize={fs * 0.8} fill="var(--color-text-muted)">
                      {cutText(p)}
                    </tspan>
                  </text>
                </g>
              )
            })}
            {placedOtherHalves.map((h) => (
              <path
                key={`half-${h.id}`}
                d={pieceToPathD(h)}
                fill="none"
                stroke="var(--color-text-muted)"
                strokeWidth={1}
                strokeDasharray="5 4"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            ))}
          </svg>
          {selectedPlacement && (
            <div
              className="flex items-center flex-wrap shrink-0"
              style={{ padding: 'var(--space-2) var(--space-2) 0', gap: 'var(--space-2)', borderTop: '1px solid var(--color-border)' }}
              role="group"
              aria-label={tr('Selected piece')}
            >
              <div className="text-small font-medium" style={{ color: 'var(--color-text)' }}>
                {placedPieces.find((p) => p.id === selectedPlacement.pieceId)?.name || tr('Selected piece')}
              </div>
              <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                {tr('Arrow keys nudge (Shift: more) · R turns · Esc lets go')}
              </span>
              <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, rotationDeg: (pl.rotationDeg - 1 + 360) % 360 } : pl)))}
                  title={tr('Rotate −1°')}
                >
                  −1°
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, rotationDeg: (pl.rotationDeg + 1) % 360 } : pl)))}
                  title={tr('Rotate +1°')}
                  aria-label={tr('Rotate plus 1 degree')}
                >
                  +1°
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, rotationDeg: (pl.rotationDeg + 90) % 360 } : pl)))}
                  aria-label={tr('Rotate 90 degrees')}
                >
                  {tr('Rotate 90°')}
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small focus-outline"
                  onClick={() => setPlacementsWithUndo((prev) => prev.map((pl) => (pl.pieceId === selectedPlacement.pieceId ? { ...pl, x: gapMm, y: gapMm } : pl)))}
                >
                  {tr('Move to top corner')}
                </button>
              </div>
            </div>
          )}

        </div>
      </div>

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={tr('{0} layout', openedPattern.name)}
        pieces={[...placedPieces, ...placedOtherHalves]}
        grading={(visual as { grading?: GradingTable })?.grading ?? SINGLE_SIZE_GRADING}
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
        defaultIncludeSeamAllowance={true}
        sheetWidthMm={layWidth}
        gapMm={gapMm}
      />
      <PrintPreviewDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={tr('{0} layout', openedPattern.name)}
        pieces={[...placedPieces, ...placedOtherHalves]}
        grading={SINGLE_SIZE_GRADING}
        sizeName="One"
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
      />
    </div>
  )
}

