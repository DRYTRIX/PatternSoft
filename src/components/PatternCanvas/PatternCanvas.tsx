import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react'
import { useStatusBarActions } from '../../context/StatusBarContext'
import {
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  CANVAS_ZOOM_SENSITIVITY,
} from '../../constants/visual'
import { formatRulerTickMm } from '../../utils/units'
import type { Units } from '../../context/SettingsContext'

/**
 * PatternCanvas — zoomable, pannable SVG canvas with optional grid, rulers, and fit controls.
 * - Zoom: mouse wheel, +/- keys, or 100% reset.
 * - Pan: middle mouse button drag, or arrow keys (when not consumed by parent onKeyDown).
 * - Fit / Fit all: zoom to selection or to fitAllBounds.
 * - Rulers and status bar: show coordinates (mm), zoom %, snap; optional toolName.
 * Content receives pointer events on the inner SVG for drawing/tools.
 */
type RulerTickX = { x: number; major: boolean; label?: string }
type RulerTickY = { y: number; major: boolean; label?: string }
type RulerData = { ticksX: RulerTickX[]; ticksY: RulerTickY[] }

interface PatternCanvasProps {
  viewBox: { minX: number; minY: number; width: number; height: number }
  selectionBounds?: {
    minX: number
    minY: number
    maxX: number
    maxY: number
  } | null
  /** When set, a "Fit all" button is shown that zooms to fit this bounds (e.g. all pieces). */
  fitAllBounds?: {
    minX: number
    minY: number
    maxX: number
    maxY: number
  } | null
  /** Current tool name for status bar (e.g. "Select", "Measure"). */
  toolName?: string
  /** Active measurement for status bar when measure tool is in use. */
  activeMeasurement?: string
  snap?: boolean
  gridSize?: number
  showRulers?: boolean
  /** Display unit for ruler label and tick values (default mm). */
  units?: Units
  children: ReactNode
  /** Pointer events on the SVG for drawing/tools; pan uses middle button on container. */
  onPointerDown?: (e: React.PointerEvent<SVGSVGElement>) => void
  onPointerMove?: (e: React.PointerEvent<SVGSVGElement>) => void
  onPointerUp?: (e: React.PointerEvent<SVGSVGElement>) => void
  onPointerLeave?: (e: React.PointerEvent<SVGSVGElement>) => void
  /** If provided and calls preventDefault(), canvas pan/zoom keys are skipped (e.g. for point nudge). */
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void
  /** Optional background image (behind grid). Position and size in viewBox units (mm). */
  backgroundImage?: {
    dataUrl: string
    x: number
    y: number
    width: number
    height: number
  } | null
}

export function PatternCanvas({
  viewBox,
  selectionBounds = null,
  fitAllBounds = null,
  toolName,
  activeMeasurement,
  snap = false,
  gridSize = 10,
  showRulers = true,
  units = 'mm',
  children,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerLeave,
  onKeyDown,
  backgroundImage = null,
}: PatternCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 })
  const [rulerData, setRulerData] = useState<RulerData | null>(null)
  const panStart = useRef({ x: 0, y: 0 })
  const isPanning = useRef(false)
  const lastStatusUpdateRef = useRef(0)
  const { setVisualStatus } = useStatusBarActions()

  const zoomAboutLocalPoint = useCallback(
    (localX: number, localY: number, nextZoom: number) => {
      const newZoom = Math.min(
        CANVAS_MAX_ZOOM,
        Math.max(CANVAS_MIN_ZOOM, nextZoom)
      )
      const scale = newZoom / zoom
      setPan((p) => ({
        x: localX - (localX - p.x) * scale,
        y: localY - (localY - p.y) * scale,
      }))
      setZoom(newZoom)
    },
    [zoom]
  )

  useEffect(() => {
    return () => setVisualStatus(null)
  }, [setVisualStatus])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      setContainerSize({ w: Math.round(r.width), h: Math.round(r.height) })
    })
    ro.observe(el)
    const r = el.getBoundingClientRect()
    setContainerSize({ w: Math.round(r.width), h: Math.round(r.height) })
    return () => ro.disconnect()
  }, [])

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const rect = containerRef.current?.getBoundingClientRect()
      const localX = rect ? e.clientX - rect.left : e.clientX
      const localY = rect ? e.clientY - rect.top : e.clientY
      // Stable exponential zoom: avoids huge jumps on typical wheel deltas.
      // deltaY > 0 => zoom out, deltaY < 0 => zoom in.
      const factor = Math.exp(-e.deltaY * CANVAS_ZOOM_SENSITIVITY)
      zoomAboutLocalPoint(localX, localY, zoom * factor)
    },
    [zoom, zoomAboutLocalPoint]
  )

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      containerRef.current?.focus({ preventScroll: true })
      if (e.button === 1) {
        e.preventDefault()
        isPanning.current = true
        panStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }
      }
    },
    [pan]
  )

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (isPanning.current) {
        setPan({
          x: e.clientX - panStart.current.x,
          y: e.clientY - panStart.current.y,
        })
      }

      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now()
      if (now - lastStatusUpdateRef.current < 50) return
      lastStatusUpdateRef.current = now

      const svg = svgRef.current
      const ctm = svg?.getScreenCTM()
      if (!svg || !ctm) return
      const pt = svg.createSVGPoint()
      pt.x = e.clientX
      pt.y = e.clientY
      const svgPt = pt.matrixTransform(ctm.inverse())
      const x = svgPt.x
      const y = svgPt.y
      const displayX = snap ? Math.round(x / gridSize) * gridSize : x
      const displayY = snap ? Math.round(y / gridSize) * gridSize : y
      setVisualStatus({
        x: Math.round(displayX * 100) / 100,
        y: Math.round(displayY * 100) / 100,
        zoom: Math.round(zoom * 100),
        snap,
        ...(toolName != null && { toolName }),
        ...(activeMeasurement != null && { activeMeasurement }),
      })
    },
    [activeMeasurement, gridSize, setVisualStatus, snap, toolName, zoom]
  )

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (e.button === 1) isPanning.current = false
  }, [])

  const handlePointerLeave = useCallback(() => {
    isPanning.current = false
  }, [])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null
      const isEditable =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      if (isEditable) return

      onKeyDown?.(e)
      if (e.defaultPrevented) return

      const step = e.shiftKey ? 120 : 30
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setPan((p) => ({ ...p, x: p.x + step }))
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        setPan((p) => ({ ...p, x: p.x - step }))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setPan((p) => ({ ...p, y: p.y + step }))
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setPan((p) => ({ ...p, y: p.y - step }))
        return
      }

      const rect = containerRef.current?.getBoundingClientRect()
      const zoomAboutCenter = (newZoom: number) => {
        const centerX = rect ? rect.width / 2 : 0
        const centerY = rect ? rect.height / 2 : 0
        zoomAboutLocalPoint(centerX, centerY, newZoom)
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        zoomAboutCenter(zoom * 1.12)
        return
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        zoomAboutCenter(zoom / 1.12)
        return
      }
      if (e.key === '0') {
        e.preventDefault()
        zoomAboutCenter(1)
        setPan({ x: 0, y: 0 })
      }
    },
    [onKeyDown, zoom, zoomAboutLocalPoint]
  )

  const { minX, minY, width, height } = viewBox
  const vb = `${minX} ${minY} ${width} ${height}`

  const gridLines = []
  const startX = Math.floor(minX / gridSize) * gridSize
  const endX = minX + width + gridSize
  const startY = Math.floor(minY / gridSize) * gridSize
  const endY = minY + height + gridSize
  for (let gx = startX; gx <= endX; gx += gridSize) {
    gridLines.push(
      <line
        key={`v-${gx}`}
        x1={gx}
        y1={minY - 20}
        y2={minY + height + 20}
        x2={gx}
        stroke="var(--color-grid, #E5E7EB)"
        strokeOpacity="0.4"
        strokeWidth={0.5}
      />
    )
  }
  for (let gy = startY; gy <= endY; gy += gridSize) {
    gridLines.push(
      <line
        key={`h-${gy}`}
        x1={minX - 20}
        y1={gy}
        x2={minX + width + 20}
        y2={gy}
        stroke="var(--color-grid, #E5E7EB)"
        strokeOpacity="0.4"
        strokeWidth={0.5}
      />
    )
  }

  useEffect(() => {
    if (!showRulers) {
      setRulerData(null)
      return
    }
    const svg = svgRef.current
    const host = containerRef.current
    if (!svg || !host) return
    const ctm = svg.getScreenCTM()
    if (!ctm) return
    const hostRect = host.getBoundingClientRect()

    const pt = svg.createSVGPoint()
    const toLocal = (x: number, y: number) => {
      pt.x = x
      pt.y = y
      const s = pt.matrixTransform(ctm)
      return { x: s.x - hostRect.left, y: s.y - hostRect.top }
    }

    const pxPerUnitX =
      Math.abs(toLocal(minX + 1, minY).x - toLocal(minX, minY).x) || 1
    const pxPerUnitY =
      Math.abs(toLocal(minX, minY + 1).y - toLocal(minX, minY).y) || 1

    const pickStep = (pxPerUnit: number) => {
      const targetPx = 90
      const raw = targetPx / pxPerUnit
      const pow = Math.pow(10, Math.floor(Math.log10(raw)))
      const candidates = [1, 2, 5, 10].map((m) => m * pow)
      let best = candidates[0]
      let bestErr = Infinity
      for (const s of candidates) {
        const err = Math.abs(s * pxPerUnit - targetPx)
        if (err < bestErr) {
          bestErr = err
          best = s
        }
      }
      return best
    }

    const majorX = pickStep(pxPerUnitX)
    const majorY = pickStep(pxPerUnitY)
    const minorX = majorX / 5
    const minorY = majorY / 5

    const topH = 26
    const leftW = 40

    const ticksX: RulerTickX[] = []
    {
      const start = Math.floor(minX / minorX) * minorX
      const end = minX + width
      for (let v = start; v <= end + minorX; v += minorX) {
        const isMajor = Math.abs(v / majorX - Math.round(v / majorX)) < 1e-6
        const p = toLocal(v, minY)
        if (p.x < leftW - 2 || p.x > containerSize.w + 2) continue
        ticksX.push({
          x: p.x,
          major: isMajor,
          label: isMajor ? formatRulerTickMm(v, units) : undefined,
        })
      }
    }

    const ticksY: RulerTickY[] = []
    {
      const start = Math.floor(minY / minorY) * minorY
      const end = minY + height
      for (let v = start; v <= end + minorY; v += minorY) {
        const isMajor = Math.abs(v / majorY - Math.round(v / majorY)) < 1e-6
        const p = toLocal(minX, v)
        if (p.y < topH - 2 || p.y > containerSize.h + 2) continue
        ticksY.push({
          y: p.y,
          major: isMajor,
          label: isMajor ? formatRulerTickMm(v, units) : undefined,
        })
      }
    }

    setRulerData({ ticksX, ticksY })
  }, [
    containerSize.h,
    containerSize.w,
    height,
    minX,
    minY,
    pan.x,
    pan.y,
    showRulers,
    units,
    width,
    zoom,
  ])

  const rulerOverlay = useMemo(() => {
    if (!showRulers || !rulerData) return null
    const topH = 26
    const leftW = 40

    return (
      <svg
        className="absolute inset-0 pointer-events-none"
        width={containerSize.w}
        height={containerSize.h}
        viewBox={`0 0 ${containerSize.w} ${containerSize.h}`}
        aria-hidden
      >
        <rect
          x={0}
          y={0}
          width={containerSize.w}
          height={topH}
          fill="var(--color-surface)"
          opacity={0.92}
        />
        <rect
          x={0}
          y={0}
          width={leftW}
          height={containerSize.h}
          fill="var(--color-surface)"
          opacity={0.92}
        />
        <rect
          x={0}
          y={0}
          width={leftW}
          height={topH}
          fill="var(--color-panel)"
          opacity={0.92}
        />
        <text
          x={2}
          y={8}
          fontSize={8}
          fill="var(--color-text-muted)"
          fontFamily="'IBM Plex Mono', ui-monospace, monospace"
        >
          {units}
        </text>

        <line
          x1={leftW}
          y1={topH}
          x2={containerSize.w}
          y2={topH}
          stroke="var(--color-border-subtle)"
          strokeWidth={1}
        />
        <line
          x1={leftW}
          y1={topH}
          x2={leftW}
          y2={containerSize.h}
          stroke="var(--color-border-subtle)"
          strokeWidth={1}
        />

        <g fontFamily="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace">
          {rulerData.ticksX.map((t, idx) => (
            <g key={`tx-${idx}`}>
              <line
                x1={t.x}
                y1={topH}
                x2={t.x}
                y2={topH - (t.major ? 10 : 6)}
                stroke="var(--color-text-muted)"
                strokeOpacity={t.major ? 0.9 : 0.5}
                strokeWidth={1}
              />
              {t.major && (
                <text
                  x={t.x + 2}
                  y={14}
                  fontSize={11}
                  fill="var(--color-text-muted)"
                >
                  {t.label}
                </text>
              )}
            </g>
          ))}

          {rulerData.ticksY.map((t, idx) => (
            <g key={`ty-${idx}`}>
              <line
                x1={leftW}
                y1={t.y}
                x2={leftW - (t.major ? 10 : 6)}
                y2={t.y}
                stroke="var(--color-text-muted)"
                strokeOpacity={t.major ? 0.9 : 0.5}
                strokeWidth={1}
              />
              {t.major && (
                <text
                  x={2}
                  y={t.y - 2}
                  fontSize={11}
                  fill="var(--color-text-muted)"
                >
                  {t.label}
                </text>
              )}
            </g>
          ))}
        </g>
      </svg>
    )
  }, [containerSize.h, containerSize.w, rulerData, showRulers, units])

  const zoomOverlay = useMemo(() => {
    const centerX = containerSize.w / 2
    const centerY = containerSize.h / 2

    const canFit =
      selectionBounds != null &&
      Number.isFinite(selectionBounds.minX) &&
      Number.isFinite(selectionBounds.minY) &&
      Number.isFinite(selectionBounds.maxX) &&
      Number.isFinite(selectionBounds.maxY) &&
      selectionBounds.maxX > selectionBounds.minX &&
      selectionBounds.maxY > selectionBounds.minY

    const canFitAll =
      fitAllBounds != null &&
      Number.isFinite(fitAllBounds.minX) &&
      Number.isFinite(fitAllBounds.minY) &&
      Number.isFinite(fitAllBounds.maxX) &&
      Number.isFinite(fitAllBounds.maxY) &&
      fitAllBounds.maxX > fitAllBounds.minX &&
      fitAllBounds.maxY > fitAllBounds.minY

    const fitToBounds = (bounds: {
      minX: number
      minY: number
      maxX: number
      maxY: number
    }) => {
      const host = containerRef.current
      const svg = svgRef.current
      if (!host || !svg) return
      const hostRect = host.getBoundingClientRect()
      const ctm = svg.getScreenCTM()
      if (!ctm) return

      const padPx = 24

      const p1 = svg.createSVGPoint()
      const p2 = svg.createSVGPoint()
      p1.x = bounds.minX
      p1.y = bounds.minY
      p2.x = bounds.maxX
      p2.y = bounds.maxY
      const s1 = p1.matrixTransform(ctm)
      const s2 = p2.matrixTransform(ctm)

      const left = Math.min(s1.x, s2.x) - hostRect.left
      const right = Math.max(s1.x, s2.x) - hostRect.left
      const top = Math.min(s1.y, s2.y) - hostRect.top
      const bottom = Math.max(s1.y, s2.y) - hostRect.top

      const w = Math.max(1, right - left)
      const h = Math.max(1, bottom - top)
      const availW = Math.max(1, hostRect.width - padPx * 2)
      const availH = Math.max(1, hostRect.height - padPx * 2)
      const k = Math.min(availW / w, availH / h)

      const cx = left + w / 2
      const cy = top + h / 2
      const nextZoom = Math.min(
        CANVAS_MAX_ZOOM,
        Math.max(CANVAS_MIN_ZOOM, zoom * k)
      )
      const scale = nextZoom / zoom

      setPan((p) => {
        const panAfterZoom = {
          x: cx - (cx - p.x) * scale,
          y: cy - (cy - p.y) * scale,
        }
        return {
          x: panAfterZoom.x + (hostRect.width / 2 - cx),
          y: panAfterZoom.y + (hostRect.height / 2 - cy),
        }
      })
      setZoom(nextZoom)
    }

    const fitSelection = () => canFit && fitToBounds(selectionBounds!)
    const fitAll = () => canFitAll && fitToBounds(fitAllBounds!)

    return (
      <div className="no-print absolute bottom-3 right-3 flex items-center gap-1">
        <button
          type="button"
          className="btn-secondary px-2 py-1 text-small"
          onClick={fitAll}
          disabled={!canFitAll}
          title={canFitAll ? 'Zoom to fit all' : 'Nothing to fit'}
          aria-label="Zoom to fit all"
        >
          Fit all
        </button>
        <button
          type="button"
          className="btn-secondary px-2 py-1 text-small"
          onClick={fitSelection}
          disabled={!canFit}
          title={canFit ? 'Zoom to selection' : 'Nothing selected to zoom to'}
          aria-label="Zoom to selection"
        >
          Fit
        </button>
        <button
          type="button"
          className="btn-secondary px-2 py-1 text-small"
          onClick={() => zoomAboutLocalPoint(centerX, centerY, zoom / 1.12)}
          title="Zoom out"
          aria-label="Zoom out"
        >
          −
        </button>
        <button
          type="button"
          className="btn-secondary px-2 py-1 text-small"
          onClick={() => {
            zoomAboutLocalPoint(centerX, centerY, 1)
            setPan({ x: 0, y: 0 })
          }}
          title="Reset zoom"
          aria-label="Reset zoom"
        >
          100%
        </button>
        <button
          type="button"
          className="btn-secondary px-2 py-1 text-small"
          onClick={() => zoomAboutLocalPoint(centerX, centerY, zoom * 1.12)}
          title="Zoom in"
          aria-label="Zoom in"
        >
          +
        </button>
      </div>
    )
  }, [
    containerSize.h,
    containerSize.w,
    fitAllBounds,
    selectionBounds,
    zoom,
    zoomAboutLocalPoint,
  ])

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-label={
        toolName ? `Pattern canvas — tool: ${toolName}` : 'Pattern canvas'
      }
      className="flex-1 min-h-0 overflow-hidden relative focus-outline"
      style={{
        background: 'var(--color-panel)',
        overscrollBehavior: 'contain',
      }}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleKeyDown}
    >
      <div
        className="absolute inset-0 w-full h-full"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={vb}
          className="block w-full h-full"
          preserveAspectRatio="xMidYMid meet"
          shapeRendering="geometricPrecision"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
        >
          <rect
            x={minX}
            y={minY}
            width={width}
            height={height}
            fill="var(--color-surface)"
            stroke="var(--color-border-subtle)"
            strokeWidth={1}
          />
          {backgroundImage && (
            <image
              href={backgroundImage.dataUrl}
              x={backgroundImage.x}
              y={backgroundImage.y}
              width={backgroundImage.width}
              height={backgroundImage.height}
              preserveAspectRatio="none"
              aria-hidden
            />
          )}
          <g aria-hidden="true">{gridLines}</g>
          {children}
        </svg>
      </div>
      {rulerOverlay}
      {zoomOverlay}
    </div>
  )
}
