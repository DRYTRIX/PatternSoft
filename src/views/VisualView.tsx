import { useRef, useState, useCallback, useEffect, useMemo, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import { isNewSnap, playSnapTick } from '../services/snapSound'
import type {
  PatternPiece,
  GradingTable,
  PathPoint,
  Layer,
  Annotation,
  Seam,
  CanvasBackground,
  VisualProject,
} from '../types/visual'
import { createPointId, getPointById } from '../types/visual'
import {
  HANDLE_HIT_R,
  HANDLE_R,
  NOTCH_HIT_TOLERANCE,
  SEGMENT_HIT_TOLERANCE_PX,
  CURVE_HIT_TEST_STEPS,
  SNAP_POINT_R,
  SVG_PADDING,
} from '../constants/visual'
import {
  pieceToPathD,
  pieceToSeamAllowancePathD,
  pieceToSvgPathData,
  applyGradingToPiece,
  getBounds,
  getBoundsForPieces,
  blendPieces,
  pathLengthThroughPointIds,
  arcLengthToT,
  scalePieceAlongAxis,
  getSegmentLengthMm,
  flattenPoints,
  scaleEdgeFromStart,
  getEffectiveSeamAllowance,
  mirrorPiece,
  pieceHitTest,
} from '../services/visualEngine'
import { applySnap } from '../services/snapEngine'
import {
  validateForProduction,
  type ValidationIssue,
  type ValidationResult,
} from '../services/validation'
import { ValidationPanel } from '../components/ValidationPanel'
import {
  addPattern,
  getPattern,
  updatePattern,
  type PatternRecord,
} from '../services/repository'
import { svgStringToPieces } from '../services/svgImport'
import { formatLengthForInput, parseLengthToMm } from '../utils/lengthInput'
import {
  createBlankGrading,
  createDefaultPiece,
  createEmptyGrading,
  createEmptyPiece,
} from '../services/visualDefaults'
import { PatternCanvas } from '../components/PatternCanvas/PatternCanvas'
import { TabButton } from '../ui/TabButton'
import { useUndoRedoContext } from '../context/UndoRedoContext'
import { useUndoRedo } from '../hooks/useUndoRedo'
import { useParametricUpgrade } from '../hooks/useParametricUpgrade'
import { buildParametricMirror } from '../services/parametricUpgrade'
import { useSave } from '../context/SaveContext'
import { useStatusBarActions } from '../context/StatusBarContext'
import { useSettings } from '../context/SettingsContext'
import { ProjectorView } from '../components/ProjectorView'
import { SewingGuideDialog } from '../components/SewingGuideDialog'
import { hasSewingGuide, sewingGuide } from '../services/sewingGuide'
import { formatLengthMm, unitToMm, mmToUnit } from '../utils/units'
import { useVisualSelection } from '../context/VisualSelectionContext'
import { useVisualActions } from '../context/VisualActionsContext'
import {
  useVisualEditor,
  VISUAL_TOOL_LABELS,
  VISUAL_TOOLS_ORDER,
  type VisualTool,
} from '../context/VisualEditorContext'
import { useEditorShell } from '../context/EditorShellContext'
import { useAppLayout } from '../context/AppLayoutContext'
import { clonePieceWithNewIds } from '../services/pieceClone'
import { cutText, interfacingCountOf, isSizeLikeName, pieceDisplayName, sizeLabelFor, sizeText } from '../utils/pieceLabel'
import { sizeLineStyle } from '../utils/sizeLineStyle'
import { SizesDialog } from '../components/SizesDialog'
import { ChangeMeasurementsDialog } from '../components/ChangeMeasurementsDialog'
import { FacingDialog } from '../components/FacingDialog'
import { OpeningDialog } from '../components/OpeningDialog'
import { openingSegment } from '../services/opening'
import { closestT } from '../services/facingDarts'
import { dartInwardSide, transferDart } from '../services/darts'
import { AddPieceDialog } from '../components/AddPieceDialog'
import { gradeBandToEdge } from '../services/patternEdges'
import { gradeFacing } from '../services/facing'
import { canDraftMoreSizes, DEFAULT_BODY_MEASUREMENTS, type BodyMeasurements } from '../services/blocks'
import { translatePiece } from '../services/blocks/draftKit'
import { useInspectorSlots } from '../context/InspectorSlotsContext'
import { migrateProjectPieces } from '../services/parametricMigration'
import { getFabrics, type Fabric } from '../services/fabricLibrary'
import { visualThumbnailDataUrl } from '../services/thumbnail'
import { defaultProjectPathForRecord } from '../services/workspace'
import { ExportDialog } from '../components/ExportDialog'
import { PrintPreviewDialog } from '../components/PrintPreviewDialog'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DialogShell } from '../components/DialogShell'
import { LayoutView } from './LayoutView'
import { PromptDialog } from '../components/PromptDialog'
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary'
import {
  IconSelect,
  IconAddPoint,
  IconCurve,
  IconGrainline,
  IconNotch,
  IconMeasure,
  IconAnnotate,
  IconRectangle,
  IconLine,
  IconOffset,
  IconConstrained,
  IconPerpendicular,
  IconBisect,
  IconCompass,
  IconDart,
} from '../components/Icons/ToolIcons'
import { pointsForRectangle, pointsForLine } from '../services/shapeTools'
import {
  pointFromDistanceAngle,
  perpendicularFromSegment,
  bisectAnglePoint,
} from '../services/geometryTools'
import { arcIntersection } from '../services/compassTools'
import {
  computeBoundRulesDeltaMm,
  computePointGradingBreakdown,
  createGradeRuleId,
  getBoundRuleIds,
  getBoundSeamAllowanceRuleIds,
  getPointsSharingRules,
  parseGradeRuleLibrary,
  serializeGradeRules,
} from '../services/gradingRules'
import { dartWedge, notchPath, notchLine } from '../services/pieceRendering'
import { HeadsUpInput } from '../components/HeadsUpInput'
import { LengthInput } from '../ui/LengthInput'
import { GradeTable } from '../components/GradeTable'
import { BlockLibraryControls } from '../components/Panels/BlockLibraryControls'
import { PieceTransformControls } from '../components/Panels/PieceTransformControls'
import { MaterialPanel } from '../components/Panels/MaterialPanel'
import {
  listBlocks,
  type BlockLibraryRecord,
} from '../services/blockLibraryRepository'
import {
  addSnapshot,
  createSnapshot,
  listSnapshotsForPattern,
  removeSnapshot,
  type ProjectSnapshot,
} from '../services/snapshotHistory'
import { VersionHistoryPanel } from '../components/VersionHistory'
import { ToolButton } from '../components/AppShell/ToolButton'
import type { ReactElement } from 'react'
import { markUsed } from '../services/census'
import { currentLanguage, decimal, t as tr, tn, tName } from '../i18n'

/** A grade offset "dx,dy"; where the decimal mark is a comma, "dx; dy". */
const xy = (dx: number, dy: number) => (currentLanguage() === 'en' ? `${dx.toFixed(1)},${dy.toFixed(1)}` : `${decimal(dx.toFixed(1))}; ${decimal(dy.toFixed(1))}`)

// three.js is only needed once the 3D preview opens, so it loads then.
const ThreeDPreviewDialog = lazy(() => import('../components/ThreeDPreviewDialog').then((m) => ({ default: m.ThreeDPreviewDialog })))

function eventToPatternCoords(
  e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>
): { x: number; y: number } {
  const svg = e.currentTarget
  const pt = svg.createSVGPoint()
  pt.x = e.clientX
  pt.y = e.clientY
  const ctm = svg.getScreenCTM()
  if (!ctm) return { x: 0, y: 0 }
  const svgPt = pt.matrixTransform(ctm.inverse())
  return { x: svgPt.x, y: svgPt.y }
}

type XY = { x: number; y: number }

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t))
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpPt(a: XY, b: XY, t: number): XY {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
}

function distPointToSegment(
  p: XY,
  a: XY,
  b: XY
): { distSq: number; t: number } {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const apx = p.x - a.x
  const apy = p.y - a.y
  const denom = abx * abx + aby * aby
  const t = denom > 0 ? clamp01((apx * abx + apy * aby) / denom) : 0
  const cx = a.x + abx * t
  const cy = a.y + aby * t
  const dx = p.x - cx
  const dy = p.y - cy
  return { distSq: dx * dx + dy * dy, t }
}

function cubicAt(p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY {
  const u = 1 - t
  const tt = t * t
  const uu = u * u
  const uuu = uu * u
  const ttt = tt * t
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  }
}

function createAnnotationId(): string {
  return `ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function createSeamId(): string {
  return `seam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

const DEFAULT_PIECE_NAMES = [
  'Front',
  'Back',
  'Sleeve L',
  'Sleeve R',
  'Collar',
  'Cuff',
  'Pocket',
  'Piece',
]

function suggestedPieceName(pieceCount: number): string {
  return (
    DEFAULT_PIECE_NAMES[pieceCount % DEFAULT_PIECE_NAMES.length] ||
    `Piece ${pieceCount + 1}`
  )
}

const VISUAL_TOOL_ICONS: Record<VisualTool, () => ReactElement> = {
  select: IconSelect,
  addPoint: IconAddPoint,
  curve: IconCurve,
  grainline: IconGrainline,
  notch: IconNotch,
  measure: IconMeasure,
  annotate: IconAnnotate,
  rectangle: IconRectangle,
  line: IconLine,
  offset: IconOffset,
  constrainedPoint: IconConstrained,
  perpendicular: IconPerpendicular,
  bisect: IconBisect,
  compass: IconCompass,
  dart: IconDart,
}

const VISUAL_TOOL_SHORTCUTS: Partial<Record<VisualTool, string>> = {
  select: 'V',
  addPoint: 'A',
  curve: 'C',
  grainline: 'G',
  notch: 'N',
  measure: 'M',
  annotate: 'T',
  rectangle: 'R',
  line: 'L',
  offset: 'O',
  constrainedPoint: 'D',
}

/** Tools where clicking another piece should switch to it rather than act on empty space. */
const PIECE_PICKING_TOOLS = new Set<VisualTool>(['select', 'addPoint', 'curve', 'grainline', 'notch', 'dart', 'offset'])

/** What to do next, shown above the canvas while a tool is active. */
const TOOL_INSTRUCTIONS: Partial<Record<VisualTool, string>> = {
  addPoint: tr('Click an edge to add a point there. On an empty piece, click to place the corners one by one.'),
  curve: tr('Click an edge to turn it into a curve, then drag the round handles to shape it.'),
  line: tr('Drag to draw a straight line.'),
  rectangle: tr('Drag from one corner to the opposite corner.'),
  grainline: tr('Drag along the piece in the direction of the grain (parallel to the selvedge).'),
  notch: tr('Click an edge where this piece should line up with the piece it is sewn to.'),
  dart: tr('Click the edge where the dart opens (e.g. the waist). You will be asked for its width and length.'),
  offset: tr('Set the seam allowance in the panel on the right. To give one edge its own allowance, click it with Select.'),
  measure: tr('Drag a line to measure it. Tracing a photo? Measure a known length on it and enter its real size.'),
  annotate: tr('Click where the note should go.'),
  perpendicular: tr('Select an edge first, then use this to draw a line at a right angle to it.'),
  bisect: tr('Select a corner first, then use this to split its angle in half.'),
  compass: tr('Click the centre, then enter the radius.'),
  constrainedPoint: tr('Click to place a point at an exact distance and angle from the selected point.'),
}

/** Optional custom tooltips (override default "Label (Key)") */
const VISUAL_TOOL_TITLES: Partial<Record<VisualTool, string>> = {
  rectangle: tr('Rectangle (R) — drag to draw'),
  line: tr('Line (L) — drag to draw'),
  offset: tr('Offset (O) — set seam allowance in Inspector'),
  perpendicular: tr('Perpendicular — select segment first (no shortcut)'),
  bisect: tr('Bisect — select vertex first (no shortcut)'),
  compass: tr('Compass — click center, enter radius (no shortcut)'),
  dart: tr('Dart — click segment, enter width and length (no shortcut)'),
}

/**
 * On-canvas piece label — what a paper pattern shows: name, size, "Cut 2 on fold" — plus the
 * piece's text annotations (fold/CF/CB marks, bust point…). Sized relative to the piece so it
 * reads at any zoom without swamping small pieces.
 */
/** Whether any of the segments crosses or lies inside the box. */
function segmentsHitBox(segs: [XY, XY][], bx: { minX: number; maxX: number; minY: number; maxY: number }): boolean {
  for (const [a, b] of segs) {
    // Clip the segment against the box (Liang–Barsky).
    let t0 = 0
    let t1 = 1
    const dx = b.x - a.x
    const dy = b.y - a.y
    const tests: [number, number][] = [
      [-dx, a.x - bx.minX],
      [dx, bx.maxX - a.x],
      [-dy, a.y - bx.minY],
      [dy, bx.maxY - a.y],
    ]
    let ok = true
    for (const [p, q] of tests) {
      if (p === 0) {
        if (q < 0) ok = false
      } else {
        const r = q / p
        if (p < 0) t0 = Math.max(t0, r)
        else t1 = Math.min(t1, r)
      }
      if (t0 > t1) ok = false
    }
    if (ok) return true
  }
  return false
}

function pieceLabelLayout(piece: PatternPiece, grain: { from: XY; to: XY } | null, sizeLabel: string | undefined, upp: number) {
  if (piece.points.length < 3) return null
  const b = getBounds(piece)
  const w = b.maxX - b.minX
  const h = b.maxY - b.minY
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null
  // Sized like printed text, but never bigger than ~18 px on screen when zoomed in.
  const fs = Math.min(18 * upp, Math.max(6, Math.min(14, w * 0.06, h * 0.2)))
  // Sit beside the grainline when there is one (keeps text off the line): at its middle, or
  // further along it when a dart runs through there.
  const wedges = (piece.darts ?? []).map((d) => dartWedge(piece, d)).filter((w): w is NonNullable<typeof w> => w != null)
  const anchor: 'start' | 'middle' = grain ? 'start' : 'middle'
  let cx = grain ? (grain.from.x + grain.to.x) / 2 + fs * 0.9 : (b.minX + b.maxX) / 2
  let cy = grain ? (grain.from.y + grain.to.y) / 2 : (b.minY + b.maxY) / 2
  if (grain && wedges.length) {
    const nameW = Math.max((piece.name?.trim() || 'Piece').length * fs * 0.6, 18 * fs * 0.78 * 0.56)
    const hits = (x: number, y: number) => {
      const bx = { minX: x - fs * 0.5, maxX: x + nameW + fs * 0.5, minY: y - fs * 1.8, maxY: y + fs * 2 }
      return wedges.some((w) => segmentsHitBox([[w.leg1, w.dartPoint], [w.leg2, w.dartPoint], [w.leg1, w.leg2]], bx))
    }
    for (const t of [0.5, 0.62, 0.38, 0.75, 0.25, 0.85]) {
      const x = grain.from.x + (grain.to.x - grain.from.x) * t + fs * 0.9
      const y = grain.from.y + (grain.to.y - grain.from.y) * t
      if (!hits(x, y)) {
        cx = x
        cy = y
        break
      }
    }
  }
  const cut =
    (typeof piece.cutCount === 'number' && piece.cutCount > 0) || piece.cutOnFold || interfacingCountOf(piece)
      ? cutText(piece)
      : null
  const size = sizeLabel ?? piece.labelSize?.trim()
  const sub = [size ? sizeText(size) : null, cut].filter(Boolean).join(' · ')
  const name = pieceDisplayName(piece.name)
  // Approximate text box (Inter ≈ 0.56 em per character), for keeping other labels clear of it.
  const boxW = Math.max(name.length * fs * 0.6, sub.length * fs * 0.78 * 0.56)
  const x0 = anchor === 'start' ? cx : cx - boxW / 2
  const box = { minX: x0 - fs * 0.3, maxX: x0 + boxW + fs * 0.3, minY: cy - fs * 1.2, maxY: cy + fs * (sub ? 1.5 : 0.4) }
  return { fs, cx, cy, anchor, sub, name, box }
}

function PieceCanvasLabel({ piece, grain, sizeLabel, upp = 1 }: { piece: PatternPiece; grain: { from: XY; to: XY } | null; sizeLabel?: string; upp?: number }) {
  const l = pieceLabelLayout(piece, grain, sizeLabel, upp)
  if (!l) return null
  const { fs, cx, cy, anchor, sub } = l
  const halo = { stroke: 'var(--color-surface)', strokeWidth: fs * 0.35, paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const }
  return (
    <g aria-hidden style={{ pointerEvents: 'none', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <text x={cx} y={cy - fs * 0.2} fontSize={fs} fontWeight={600} fill="var(--color-text)" textAnchor={anchor} {...halo}>
        {tName(l.name)}
      </text>
      {sub && (
        <text x={cx} y={cy + fs * 1.05} fontSize={fs * 0.78} fill="var(--color-text-muted)" textAnchor={anchor} {...halo}>
          {sub}
        </text>
      )}
      {(piece.pieceAnnotations ?? []).map((a) => (
        <text key={a.id} x={a.x} y={a.y} fontSize={fs * 0.72} fill="var(--color-text-muted)" {...halo}>
          {tName(a.text)}
        </text>
      ))}
    </g>
  )
}

interface VisualViewProps {
  openedPattern?: PatternRecord | null
}

/** The custom prompt-modal system VisualView (and pieces extracted from it, e.g. BlockLibraryControls) use in place of window.prompt. */
export type PromptState = {
  title: string
  message?: string
  defaultValue: string
  placeholder?: string
  submitLabel?: string
  validate?: (v: string) => string | null
  onSubmit: (value: string | null) => void
  onCancel: () => void
}

export function VisualView({ openedPattern }: VisualViewProps) {
  const { setUndoRedo, undoRedo } = useUndoRedoContext()
  const { registerSaveHandler, requestSave, canSave, saving, setDirty } =
    useSave()
  const { setMessage } = useStatusBarActions()
  const { settings } = useSettings()
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  const [fabricsError, setFabricsError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getFabrics()
      .then((list) => {
        if (cancelled) return
        setFabrics(list)
        setFabricsError(null)
      })
      .catch((e) => {
        if (cancelled) return
        setFabrics([])
        setFabricsError(
          e instanceof Error ? e.message : tr('Failed to load fabrics')
        )
      })
    return () => {
      cancelled = true
    }
  }, [])
  const initialPieces = useMemo(() => {
    if (openedPattern?.type === 'visual' && openedPattern.visual) {
      const v = openedPattern.visual as { pieces?: PatternPiece[] }
      // Every piece on a layer from the start (older files have none), so opening isn't an edit.
      if (v.pieces?.length) return v.pieces.map((p) => (p.layerId ? p : { ...p, layerId: 'layer-default' }))
    }
    return [{ ...createDefaultPiece(), layerId: 'layer-default' }]
  }, [openedPattern?.type, openedPattern?.visual])
  const initialGrading = useMemo(() => {
    if (openedPattern?.type === 'visual' && openedPattern.visual) {
      const v = openedPattern.visual as { grading?: GradingTable }
      if (v.grading) return v.grading
    }
    return createBlankGrading()
  }, [openedPattern?.type, openedPattern?.visual])

  const initialLayers = useMemo<Layer[]>(() => {
    if (openedPattern?.type === 'visual' && openedPattern.visual) {
      const v = openedPattern.visual as { layers?: Layer[] }
      if (Array.isArray(v.layers) && v.layers.length) {
        return v.layers
          .filter((l): l is Layer =>
            Boolean(l && typeof l === 'object' && typeof l.id === 'string')
          )
          .map((l) => ({
            id: l.id,
            name: (l.name ?? 'Layer').trim() || 'Layer',
            visible: Boolean(l.visible ?? true),
            locked: Boolean(l.locked ?? false),
          }))
      }
    }
    return [
      { id: 'layer-default', name: 'Default', visible: true, locked: false },
    ]
  }, [openedPattern?.type, openedPattern?.visual])

  const initialAnnotations = useMemo<Annotation[]>(() => {
    if (openedPattern?.type === 'visual' && openedPattern.visual) {
      const v = openedPattern.visual as { annotations?: Annotation[] }
      if (Array.isArray(v.annotations)) return v.annotations
    }
    return []
  }, [openedPattern?.type, openedPattern?.visual])

  const initialSeams = useMemo<Seam[]>(() => {
    if (openedPattern?.type === 'visual' && openedPattern.visual) {
      const v = openedPattern.visual as { seams?: Seam[] }
      if (Array.isArray(v.seams)) return v.seams
    }
    return []
  }, [openedPattern?.type, openedPattern?.visual])

  const initialCanvasBackground = useMemo<CanvasBackground | null>(() => {
    if (openedPattern?.type === 'visual' && openedPattern.visual) {
      const v = openedPattern.visual as { canvasBackground?: CanvasBackground }
      const bg = v.canvasBackground
      if (
        bg &&
        typeof bg === 'object' &&
        typeof bg.dataUrl === 'string' &&
        Number.isFinite(Number(bg.xMm)) &&
        Number.isFinite(Number(bg.yMm)) &&
        Number.isFinite(Number(bg.widthMm)) &&
        Number.isFinite(Number(bg.heightMm))
      ) {
        return {
          dataUrl: bg.dataUrl,
          xMm: Number(bg.xMm),
          yMm: Number(bg.yMm),
          widthMm: Number(bg.widthMm),
          heightMm: Number(bg.heightMm),
        }
      }
    }
    return null
  }, [openedPattern?.type, openedPattern?.visual])

  const initialMeta = useMemo(
    () => ({
      grading: initialGrading,
      layers: initialLayers,
      annotations: initialAnnotations,
      seams: initialSeams,
    }),
    [initialAnnotations, initialGrading, initialLayers, initialSeams]
  )

  const {
    piece: pieces,
    setPiece: setPieces,
    grading: meta,
    setGrading: setMeta,
    pushSnapshot: pushSnapshotInternal,
  } = useUndoRedo<
    PatternPiece[],
    {
      grading: GradingTable
      layers: Layer[]
      annotations: Annotation[]
      seams: Seam[]
    }
  >(initialPieces, initialMeta, setUndoRedo, openedPattern?.id)

  const grading = meta.grading
  const layers = meta.layers
  const annotations = meta.annotations
  const seams = meta.seams

  const {
    upgraded: parametricUpgraded,
    dialogOpen: parametricUpgradeDialogOpen,
    confirmUpgrade: confirmParametricUpgrade,
  } = useParametricUpgrade(openedPattern?.id, openedPattern?.visual)

  // The parametric upgrade is non-destructive (it only adds a derived mirror next to the pieces,
  // after backing up to Version History), so it's applied silently rather than asking someone
  // who just wants to sew a question about formula tracking they can't meaningfully answer.
  const upgradeBackupRef = useRef<() => VisualProject>(() => ({
    version: 1,
    pieces: [],
    grading: createEmptyGrading(),
    metadata: { name: '', description: '' },
  }))
  useEffect(() => {
    if (!parametricUpgradeDialogOpen) return
    void confirmParametricUpgrade(upgradeBackupRef.current())
  }, [parametricUpgradeDialogOpen, confirmParametricUpgrade])
  upgradeBackupRef.current = () => ({
    version: 1,
    pieces,
    grading,
    layers,
    annotations,
    seams,
    metadata: { name: openedPattern?.name ?? '', description: openedPattern?.description ?? '' },
  })

  const setGrading = useCallback(
    (updater: GradingTable | ((prev: GradingTable) => GradingTable)) => {
      setMeta((prev) => ({
        ...prev,
        grading:
          typeof updater === 'function'
            ? (updater as (p: GradingTable) => GradingTable)(prev.grading)
            : updater,
      }))
    },
    [setMeta]
  )

  const setLayers = useCallback(
    (updater: Layer[] | ((prev: Layer[]) => Layer[])) => {
      setMeta((prev) => ({
        ...prev,
        layers:
          typeof updater === 'function'
            ? (updater as (p: Layer[]) => Layer[])(prev.layers)
            : updater,
      }))
    },
    [setMeta]
  )

  const setAnnotations = useCallback(
    (updater: Annotation[] | ((prev: Annotation[]) => Annotation[])) => {
      setMeta((prev) => ({
        ...prev,
        annotations:
          typeof updater === 'function'
            ? (updater as (p: Annotation[]) => Annotation[])(prev.annotations)
            : updater,
      }))
    },
    [setMeta]
  )

  const setSeams = useCallback(
    (updater: Seam[] | ((prev: Seam[]) => Seam[])) => {
      setMeta((prev) => ({
        ...prev,
        seams:
          typeof updater === 'function'
            ? (updater as (p: Seam[]) => Seam[])(prev.seams)
            : updater,
      }))
    },
    [setMeta]
  )

  const pushSnapshot = useCallback(
    (p: PatternPiece[], g: GradingTable) => {
      pushSnapshotInternal(p, { grading: g, layers, annotations, seams })
    },
    [annotations, layers, pushSnapshotInternal, seams]
  )

  const [activePieceIndex, setActivePieceIndex] = useState(0)
  const piece = pieces[activePieceIndex] ?? pieces[0]
  const [blockLibrary, setBlockLibrary] = useState<BlockLibraryRecord[]>([])
  useEffect(() => {
    listBlocks()
      .then(setBlockLibrary)
      .catch(() => setBlockLibrary([]))
  }, [])
  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>([])
  const [snapshotsLoading, setSnapshotsLoading] = useState(false)
  const refreshSnapshots = useCallback(async (patternId: string) => {
    setSnapshotsLoading(true)
    try {
      setSnapshots(await listSnapshotsForPattern(patternId))
    } catch {
      setSnapshots([])
    } finally {
      setSnapshotsLoading(false)
    }
  }, [])
  useEffect(() => {
    if (openedPattern?.id) void refreshSnapshots(openedPattern.id)
    else setSnapshots([])
  }, [openedPattern?.id, refreshSnapshots])
  const setPiece = useCallback(
    (updater: PatternPiece | ((prev: PatternPiece) => PatternPiece)) => {
      setPieces((prev) => {
        const next = [...prev]
        const idx = Math.min(activePieceIndex, next.length - 1)
        next[idx] =
          typeof updater === 'function'
            ? updater(next[idx] ?? createEmptyPiece())
            : updater
        return next
      })
    },
    [activePieceIndex, setPieces]
  )

  const { setActions } = useVisualActions()
  const { inEditorShell } = useEditorShell()
  const {
    pieceSlot,
    historyDrawerOpen,
    setHistoryDrawerOpen,
    canvasViewMode,
    setCanvasViewMode,
    setLiveGraphs,
  } = useInspectorSlots()

  // Live-migrated parametric preview for TimelinePanel (editor shell, a sibling of this view) —
  // recomputed from the pieces/grading actually being edited, not the last-saved mirror, so the
  // timeline updates as you draw. Cleared on unmount so switching away from this document doesn't
  // leave a stale timeline showing behind a different one.
  useEffect(() => {
    if (!inEditorShell) return
    try {
      setLiveGraphs(migrateProjectPieces(pieces, grading))
    } catch {
      setLiveGraphs(null)
    }
    return () => setLiveGraphs(null)
  }, [inEditorShell, pieces, grading, setLiveGraphs])

  const [saveError, setSaveError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [canvasBackground, setCanvasBackground] =
    useState<CanvasBackground | null>(initialCanvasBackground)
  const [calibrationMmInput, setCalibrationMmInput] = useState('')

  const performSaveWithName = useCallback(
    async (name: string) => {
      setSaveError(null)
      const nameInput = document.getElementById(
        'visual-pattern-name'
      ) as HTMLInputElement | null
      if (nameInput) nameInput.value = name

      const id =
        openedPattern?.id ??
        `pattern-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
      const projectPath =
        openedPattern?.projectPath ??
        (await defaultProjectPathForRecord({
          workspaceDir: settings.workspaceDir,
          record: { id, name, type: 'visual' },
        }))

      const record: PatternRecord = {
        id,
        type: 'visual',
        name,
        description: openedPattern?.description ?? '',
        notes: openedPattern?.notes ?? '',
        tags: openedPattern?.tags?.length ? openedPattern.tags : ['visual'],
        sizes: grading.sizes,
        thumbnailPath: visualThumbnailDataUrl({
          pieces,
          grading,
          sizeName: grading.baseSize,
        }),
        projectPath,
        createdAt: openedPattern?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        visual: {
          pieces,
          grading,
          layers,
          annotations,
          seams,
          canvasBackground: canvasBackground ?? undefined,
          ...(parametricUpgraded ? buildParametricMirror(pieces, grading) : {}),
        },
      }

      if (openedPattern?.id) {
        const existing = await getPattern(openedPattern.id)
        if (existing) await updatePattern(openedPattern.id, record)
        else await addPattern(record)
      } else {
        await addPattern(record)
      }

      try {
        const snapshot = createSnapshot(
          id,
          {
            ...(parametricUpgraded
              ? buildParametricMirror(pieces, grading)
              : { version: 1 as const }),
            pieces,
            grading,
            layers,
            annotations,
            seams,
            metadata: { name, description: record.description },
          },
          'Saved'
        )
        await addSnapshot(snapshot)
        void refreshSnapshots(id)
      } catch {
        // Version history is a convenience on top of the save, not a save precondition — never block a save on it.
      }

      return {
        record,
        message: openedPattern?.id ? tr('Updated “{0}”.', name) : tr('Saved “{0}”.', name),
      }
    },
    [
      annotations,
      canvasBackground,
      grading,
      layers,
      openedPattern?.createdAt,
      openedPattern?.id,
      openedPattern?.notes,
      openedPattern?.description,
      openedPattern?.tags,
      openedPattern?.projectPath,
      parametricUpgraded,
      pieces,
      refreshSnapshots,
      seams,
      settings.workspaceDir,
    ]
  )

  const saveToRepository = useCallback(async () => {
    setSaveError(null)
    const nameInput = document.getElementById(
      'visual-pattern-name'
    ) as HTMLInputElement | null
    const name = nameInput?.value?.trim() || openedPattern?.name || ''
    if (!name) {
      return new Promise<{ record: PatternRecord; message: string } | void>(
        (resolve) => {
          setPromptState({
            title: tr('Pattern name'),
            defaultValue: tr('Untitled'),
            submitLabel: tr('Save'),
            onSubmit: (v) => {
              setPromptState(null)
              performSaveWithName(v?.trim() || tr('Untitled'))
                .then(resolve)
                .catch(() => resolve(undefined))
            },
            onCancel: () => {
              setPromptState(null)
              resolve(undefined)
            },
          })
        }
      )
    }
    return performSaveWithName(name)
  }, [openedPattern?.name, performSaveWithName])

  useEffect(() => {
    registerSaveHandler(saveToRepository)
    return () => registerSaveHandler(null)
  }, [registerSaveHandler, saveToRepository])

  // Unsaved = different from what was loaded (or last saved). Compared by identity: every edit
  // makes new arrays, while loading, saving and React's double-run of effects in development don't.
  const loadedRef = useRef({ pieces: initialPieces, grading: initialGrading })
  useEffect(() => {
    loadedRef.current = { pieces: initialPieces, grading: initialGrading }
  }, [openedPattern?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- re-baseline only for another pattern
  useEffect(() => {
    if (pieces === loadedRef.current.pieces && grading === loadedRef.current.grading) return
    setDirty(true)
  }, [pieces, grading, setDirty])

  // A pattern that was drafted or made but never saved isn't in My patterns yet: it counts as
  // unsaved, so the Save button says so and autosave keeps it.
  useEffect(() => {
    const id = openedPattern?.id
    if (!id) return
    let cancelled = false
    getPattern(id)
      .then((stored) => {
        if (!cancelled && !stored) setDirty(true)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [openedPattern?.id, setDirty])

  // Leaving the tab with unsaved changes: keep the working copy on the tab, so coming back to
  // it (or saving later) doesn't lose them — the editor is rebuilt from the tab's pattern.
  const { dirty: saveDirty } = useSave()
  const { activeDocument: myDocument, updateDocument } = useAppLayout()
  const myDocumentIdRef = useRef(myDocument?.id)
  const leaveRef = useRef<() => void>(() => {})
  leaveRef.current = () => {
    const docId = myDocumentIdRef.current
    if (!docId || !saveDirty) return
    const base: PatternRecord = openedPattern ?? {
      id: docId,
      type: 'visual',
      name: '',
      description: '',
      notes: '',
      tags: ['visual'],
      sizes: grading.sizes,
      thumbnailPath: null,
      projectPath: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    updateDocument(docId, {
      dirty: true,
      pattern: {
        ...base,
        sizes: grading.sizes,
        visual: {
          ...((base.visual as object | undefined) ?? {}),
          pieces,
          grading,
          layers,
          annotations,
          seams,
          canvasBackground: canvasBackground ?? undefined,
        },
      },
    })
  }
  useEffect(() => () => leaveRef.current(), [])

  const [selectedPointId, setSelectedPointId] = useState<string | null>(null)
  const [selectedPointIds, setSelectedPointIds] = useState<string[]>([])
  const [selectedSegment, setSelectedSegment] = useState<{
    index: number
    t: number
  } | null>(null)
  const [selectedSegmentIndices, setSelectedSegmentIndices] = useState<
    number[]
  >([])
  const [batchLengthMm, setBatchLengthMm] = useState<string>('')
  const [stretchAxis, setStretchAxis] = useState<'H' | 'V'>('V')
  const [stretchFactor, setStretchFactor] = useState<string>('0.95')
  const [selectedNotchId, setSelectedNotchId] = useState<string | null>(null)
  const [selectedDartId, setSelectedDartId] = useState<string | null>(null)
  // "Move dart": the dart waiting for a click on the outline where it should go.
  const [dartMoveId, setDartMoveId] = useState<string | null>(null)
  const [grainlineDraft, setGrainlineDraft] = useState<NonNullable<
    PatternPiece['grainLine']
  > | null>(null)
  const grainlineDragRef = useRef<{ from: XY } | null>(null)
  const grainlineDraftRef = useRef<NonNullable<
    PatternPiece['grainLine']
  > | null>(null)
  const commitGrainlineRef = useRef<() => void>(() => {})
  const measurePlacingRef = useRef(false)
  const clipboardRef = useRef<{ points: Array<Omit<PathPoint, 'id'>> } | null>(
    null
  )
  const lastMousePosRef = useRef<XY | null>(null)
  const pasteNudgeRef = useRef(0)
  const [marquee, setMarquee] = useState<{ a: XY; b: XY } | null>(null)
  const dragMultiRef = useRef<{
    start: XY
    initial: Map<string, { x: number; y: number; curveIn?: XY; curveOut?: XY }>
  } | null>(null)
  const [viewSize, setViewSize] = useState<string>(
    () => initialGrading.baseSize
  )
  const [dragging, setDragging] = useState(false)
  const [draggingHandle, setDraggingHandle] = useState<'in' | 'out' | null>(
    null
  )
  const editorContext = useVisualEditor()
  const [localActiveTool, setLocalActiveTool] = useState<VisualTool>('select')
  const activeTool = editorContext?.activeTool ?? localActiveTool
  const setActiveTool = editorContext?.setActiveTool ?? setLocalActiveTool
  const [rectangleDraft, setRectangleDraft] = useState<{
    from: XY
    to: XY
  } | null>(null)
  const [lineDraft, setLineDraft] = useState<{ from: XY; to: XY } | null>(null)
  const [headsUpScreenPos, setHeadsUpScreenPos] = useState<{
    x: number
    y: number
  } | null>(null)
  const [snapToGrid, setSnapToGrid] = useState(
    () => settings.canvas.defaultSnapToGrid
  )
  const [snapToPoints, setSnapToPoints] = useState(true)
  const [snapIndicator, setSnapIndicator] = useState<{
    x: number
    y: number
  } | null>(null)
  // Optional tick when the pointer snaps to a new point (Settings → Drawing → Snap sound).
  const prevSnapRef = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    if (settings.canvas.snapSound && isNewSnap(prevSnapRef.current, snapIndicator)) playSnapTick()
    prevSnapRef.current = snapIndicator
  }, [snapIndicator, settings.canvas.snapSound])
  const [showDimensions, setShowDimensions] = useState(true)
  const [measureLine, setMeasureLine] = useState<{ a: XY; b: XY } | null>(null)
  const [measureChainMode, setMeasureChainMode] = useState(false)
  const [measureChainIds, setMeasureChainIds] = useState<string[]>([])
  const [notchAtDistanceMm, setNotchAtDistanceMm] = useState<string>('')
  const [confirmAction, setConfirmAction] = useState<'remove-piece' | null>(
    null
  )
  const [exportOpen, setExportOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [validateOpen, setValidateOpen] = useState(false)
  const [projectorOpen, setProjectorOpen] = useState(false)
  const [sewingGuideOpen, setSewingGuideOpen] = useState(false)
  const [validationResult, setValidationResult] =
    useState<ValidationResult | null>(null)
  const [preview3dOpen, setPreview3dOpen] = useState(false)
  const [sizesOpen, setSizesOpen] = useState(false)
  const [measurementsOpen, setMeasurementsOpen] = useState(false)
  const [facingPieceId, setFacingPieceId] = useState<string | null>(null)
  const [openingPieceId, setOpeningPieceId] = useState<string | null>(null)
  const [addPieceOpen, setAddPieceOpen] = useState(false)
  // Drafted from measurements (and the outline still matches the block): "Measurements…" can redraft it.
  const draftedFromMeasurements = useMemo(() => canDraftMoreSizes(pieces, grading), [pieces, grading])
  const draftedFromMeasurementsRef = useRef(draftedFromMeasurements)
  useEffect(() => {
    draftedFromMeasurementsRef.current = draftedFromMeasurements
  }, [draftedFromMeasurements])
  /** Pattern mm per screen pixel (from the canvas), so handles and labels keep their screen size. */
  const [upp, setUpp] = useState(1)
  const uppRef = useRef(1)
  uppRef.current = upp
  const [seamDraft, setSeamDraft] = useState<{
    pieceId: string
    segmentIndex: number
  } | null>(null)
  const [seamReversed, setSeamReversed] = useState(true)
  const [newRuleName, setNewRuleName] = useState('')
  const [newRuleDx, setNewRuleDx] = useState('')
  const [newRuleDy, setNewRuleDy] = useState('')
  const [newRuleStepThreshold, setNewRuleStepThreshold] = useState<string>('')
  const [newRuleDxAbove, setNewRuleDxAbove] = useState('')
  const [newRuleDyAbove, setNewRuleDyAbove] = useState('')
  const [assignRuleId, setAssignRuleId] = useState<string>('')
  const [assignSeamAllowanceRuleId, setAssignSeamAllowanceRuleId] =
    useState<string>('')
  const [blendSizeA, setBlendSizeA] = useState<string>('')
  const [blendSizeB, setBlendSizeB] = useState<string>('')
  const [blendT, setBlendT] = useState<number>(0.5)
  const [gradeRulePreset, setGradeRulePreset] = useState<
    'custom' | 'linear' | 'quadratic'
  >('custom')
  const [constrainedRefPoint, setConstrainedRefPoint] = useState<string | null>(
    null
  )
  const [compassState, setCompassState] = useState<
    | { center: XY; radius: number }
    | { center: XY; radius: number; center2: XY; radius2: number }
    | null
  >(null)
  const [compassIntersectionChoice, setCompassIntersectionChoice] = useState<{
    pt0: XY
    pt1: XY
  } | null>(null)
  const [promptState, setPromptState] = useState<PromptState | null>(null)
  const layerMap = useMemo(
    () => new Map(layers.map((l) => [l.id, l])),
    [layers]
  )
  const getLayer = useCallback(
    (layerId: string | undefined) => {
      if (layerId && layerMap.has(layerId)) return layerMap.get(layerId) ?? null
      return layerMap.get('layer-default') ?? null
    },
    [layerMap]
  )
  const activeLayer = getLayer(piece.layerId)
  const isEditingBase = viewSize === grading.baseSize && !activeLayer?.locked
  const [hiddenPieceIds, setHiddenPieceIds] = useState<Set<string>>(
    () => new Set()
  )
  const [selectionFilter, setSelectionFilter] = useState({
    vertices: true,
    segments: true,
    notches: true,
    internal: true,
  })
  const [hoveredPointId, setHoveredPointId] = useState<string | null>(null)
  const [hoveredSegmentIndex, setHoveredSegmentIndex] = useState<number | null>(
    null
  )
  const [hoveredNotchId, setHoveredNotchId] = useState<string | null>(null)
  const isPieceVisible = useCallback(
    (p: PatternPiece) => {
      if (hiddenPieceIds.has(p.id)) return false
      const l = getLayer(p.layerId)
      return l ? l.visible : true
    },
    [getLayer, hiddenPieceIds]
  )
  const snapGrid = settings.canvas.gridSize
  const snapRadiusMm = SNAP_POINT_R * upp * (settings.canvas.snapSensitivity ?? 1)

  useEffect(() => {
    grainlineDraftRef.current = grainlineDraft
  }, [grainlineDraft])

  useEffect(() => {
    setSnapToGrid(settings.canvas.defaultSnapToGrid)
  }, [settings.canvas.defaultSnapToGrid])

  useEffect(() => {
    const onRequest = () => {
      if (draftedFromMeasurementsRef.current) setMeasurementsOpen(true)
      else
        setMessage(
          tr("This pattern wasn't drafted from measurements, so there's nothing to redraft. To fit it, use Lengthen or shorten, or start a new pattern from your measurements."),
          6000,
        )
    }
    window.addEventListener('patternsoft-request-change-measurements', onRequest)
    return () => window.removeEventListener('patternsoft-request-change-measurements', onRequest)
  }, [setMessage])

  useEffect(() => {
    const onRequestPrint = () => setPrintOpen(true)
    window.addEventListener('patternsoft-request-print', onRequestPrint)
    return () =>
      window.removeEventListener('patternsoft-request-print', onRequestPrint)
  }, [])

  useEffect(() => {
    const onRequestExport = () => setExportOpen(true)
    window.addEventListener('patternsoft-request-export', onRequestExport)
    return () =>
      window.removeEventListener('patternsoft-request-export', onRequestExport)
  }, [])

  // Command palette: pick a tool, open the sizes dialog.
  useEffect(() => {
    const onSetTool = (e: Event) => {
      const tool = (e as CustomEvent<VisualTool>).detail
      if (tool) setActiveTool(tool)
    }
    const onOpenSizes = () => setSizesOpen(true)
    window.addEventListener('patternsoft-set-tool', onSetTool)
    window.addEventListener('patternsoft-open-sizes', onOpenSizes)
    return () => {
      window.removeEventListener('patternsoft-set-tool', onSetTool)
      window.removeEventListener('patternsoft-open-sizes', onOpenSizes)
    }
  }, [setActiveTool])

  useEffect(() => {
    const onToggleSnap = () => setSnapToGrid((s) => !s)
    window.addEventListener('patternsoft-toggle-snap', onToggleSnap)
    return () =>
      window.removeEventListener('patternsoft-toggle-snap', onToggleSnap)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isEditable =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      if (isEditable) return

      if (e.key === 'Escape') {
        setSelectedPointId(null)
        setSelectedPointIds([])
        setSelectedSegment(null)
        setSelectedNotchId(null)
        setMarquee(null)
        setGrainlineDraft(null)
        grainlineDragRef.current = null
        setMeasureLine(null)
        measurePlacingRef.current = false
        setMeasureChainIds([])
        setRectangleDraft(null)
        setLineDraft(null)
        setHeadsUpScreenPos(null)
        setConstrainedRefPoint(null)
        setCompassState(null)
        setSelectedDartId(null)
        setSelectedSegmentIndices([])
        setDartMoveId(null)
        // Esc also puts the tool down, back to Select.
        setActiveTool('select')
      }
      const isMac = navigator.platform.toLowerCase().includes('mac')
      const mod = isMac ? e.metaKey : e.ctrlKey
      const key = e.key.toLowerCase()

      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) undoRedo?.onRedo()
        else undoRedo?.onUndo()
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        undoRedo?.onRedo()
        return
      }
      if (!mod && key === 'v') {
        e.preventDefault()
        setActiveTool('select')
        return
      }
      if (!mod && key === 'a') {
        e.preventDefault()
        setActiveTool('addPoint')
        return
      }
      if (!mod && key === 'c') {
        e.preventDefault()
        setActiveTool('curve')
        // Auto-add curve when switching to Curve tool with a point selected that has no curve
        const pt = selectedPointId
          ? piece.points.find((p) => p.id === selectedPointId)
          : null
        if (pt && !pt.curve) {
          pushSnapshot(pieces, grading)
          setPointCurve(pt.id, {
            in: { x: pt.x, y: pt.y },
            out: { x: pt.x, y: pt.y },
          })
          setMessage(tr('Curve added. Drag handles to shape.'), 2200)
        }
        return
      }
      if (!mod && key === 'g') {
        e.preventDefault()
        setActiveTool('grainline')
        return
      }
      if (!mod && key === 'n') {
        e.preventDefault()
        setActiveTool('notch')
        return
      }
      if (!mod && key === 'm') {
        e.preventDefault()
        if (piece.points.length > 0) flipActivePiece('h')
        else setActiveTool('measure')
        return
      }
      if (!mod && key === 'o') {
        e.preventDefault()
        setActiveTool('offset')
        return
      }
      if (!mod && key === 'w') {
        e.preventDefault()
        setActiveTool('measure')
        setMeasureChainMode(true)
        setMeasureChainIds([])
        setMessage(
          tr('Walk seam: click points along the path to measure length.'),
          2500
        )
        return
      }
      if (!mod && key === 't') {
        e.preventDefault()
        setActiveTool('annotate')
        return
      }
      if (!mod && key === 'r') {
        e.preventDefault()
        setActiveTool('rectangle')
        return
      }
      if (!mod && key === 'l') {
        e.preventDefault()
        setActiveTool('line')
        return
      }
      if (!mod && key === 'd') {
        e.preventDefault()
        setActiveTool('constrainedPoint')
        setConstrainedRefPoint(null)
        return
      }
      if (!mod && (key === 'delete' || key === 'backspace')) {
        if (!isEditingBase) return
        if (selectedNotchId) {
          e.preventDefault()
          pushSnapshot(pieces, grading)
          setPiece((p) => ({
            ...p,
            notches: p.notches.filter((n) => n.id !== selectedNotchId),
          }))
          setSelectedNotchId(null)
          return
        }
        const ids = selectedPointIds.length
          ? selectedPointIds
          : selectedPointId
            ? [selectedPointId]
            : []
        if (!ids.length) return
        e.preventDefault()
        pushSnapshot(pieces, grading)
        const idSet = new Set(ids)
        setPiece((p) => ({
          ...p,
          points: p.points.filter((pt) => !idSet.has(pt.id)),
        }))
        setSelectedPointId(null)
        setSelectedPointIds([])
        setSelectedSegment(null)
        return
      }
      if (mod && key === 'c') {
        if (!isEditingBase) return
        const ids = selectedPointIds.length
          ? selectedPointIds
          : selectedPointId
            ? [selectedPointId]
            : []
        if (!ids.length) return
        e.preventDefault()
        const idSet = new Set(ids)
        const pts = piece.points.filter((p) => idSet.has(p.id))
        if (!pts.length) return
        const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
        const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
        clipboardRef.current = {
          points: pts.map((p) => ({
            x: p.x - cx,
            y: p.y - cy,
            curve: p.curve
              ? {
                  in: { x: p.curve.in.x - cx, y: p.curve.in.y - cy },
                  out: { x: p.curve.out.x - cx, y: p.curve.out.y - cy },
                }
              : undefined,
          })),
        }
        setMessage(
          tn(pts.length, 'Copied {0} point.', 'Copied {0} points.'),
          1500
        )
        return
      }
      if (mod && key === 'v') {
        if (!isEditingBase) return
        const clip = clipboardRef.current
        if (!clip?.points.length) return
        e.preventDefault()
        pushSnapshot(pieces, grading)
        const b = getBounds(piece)
        const anchor = lastMousePosRef.current ?? {
          x: b.minX + 20,
          y: b.minY + 20,
        }
        const nudge = pasteNudgeRef.current
        pasteNudgeRef.current = (pasteNudgeRef.current + 12) % 60
        const newIds: string[] = []
        const nextPoints: PathPoint[] = clip.points.map((p) => {
          const id = createPointId()
          newIds.push(id)
          return {
            id,
            x: anchor.x + p.x + nudge,
            y: anchor.y + p.y + nudge,
            curve: p.curve
              ? {
                  in: {
                    x: anchor.x + p.curve.in.x + nudge,
                    y: anchor.y + p.curve.in.y + nudge,
                  },
                  out: {
                    x: anchor.x + p.curve.out.x + nudge,
                    y: anchor.y + p.curve.out.y + nudge,
                  },
                }
              : undefined,
          }
        })
        setPiece((p) => ({ ...p, points: [...p.points, ...nextPoints] }))
        setSelectedPointIds(newIds)
        setSelectedPointId(newIds[0] ?? null)
        setSelectedSegment(null)
        setMessage(
          tn(newIds.length, 'Pasted {0} point.', 'Pasted {0} points.'),
          1500
        )
        return
      }
      if (mod && key === 'p') {
        e.preventDefault()
        const printable = pieces.filter((p) => isPieceVisible(p))
        if (!printable.some((p) => p.points.length > 0)) {
          setMessage(
            tr('Nothing to print yet — add points or import an SVG first.'),
            3000
          )
          return
        }
        setPrintOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // flipActivePiece and setPointCurve are declared further down (so can't be listed here);
    // everything they depend on is already in this list, so the handler never sees stale ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    grading,
    isEditingBase,
    isPieceVisible,
    openedPattern?.name,
    piece,
    pieces,
    pushSnapshot,
    selectedNotchId,
    selectedPointId,
    selectedPointIds,
    setActiveTool,
    setMessage,
    setPiece,
    undoRedo,
    viewSize,
  ])

  useEffect(() => {
    commitGrainlineRef.current = () => {
      if (!grainlineDragRef.current) return
      const line = grainlineDraftRef.current
      if (!line) return
      setGrainlineDraft(null)
      grainlineDragRef.current = null
      if (Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y) >= 1) {
        pushSnapshot(pieces, grading)
        setPiece((p) => ({ ...p, grainLine: line }))
        setMessage(tr('Grainline set.'), 1400)
      } else {
        setMessage(tr('Grainline cancelled.'), 1200)
      }
    }
  }, [grainlineDraft, grading, pieces, pushSnapshot, setMessage, setPiece])

  useEffect(() => {
    if (!grainlineDraft || !isEditingBase) return
    const onWindowMouseUp = () => {
      commitGrainlineRef.current?.()
    }
    window.addEventListener('mouseup', onWindowMouseUp)
    return () => window.removeEventListener('mouseup', onWindowMouseUp)
  }, [grainlineDraft, isEditingBase])

  useEffect(() => {
    if (activeTool !== 'measure') {
      setMeasureLine(null)
      measurePlacingRef.current = false
    }
    // Every entry into these tools starts fresh, however the tool was picked (ribbon, menu,
    // shortcut, command palette) — no half-finished reference point carried over.
    setConstrainedRefPoint(null)
    setCompassState(null)
  }, [activeTool])

  useEffect(() => {
    setCanvasBackground(initialCanvasBackground)
  }, [initialCanvasBackground])

  const gradedPieces = pieces.map((p) =>
    viewSize === grading.baseSize
      ? p
      : applyGradingToPiece(p, grading, viewSize)
  )
  const visibleGradedPieces = gradedPieces.filter((_, idx) =>
    isPieceVisible(pieces[idx] as PatternPiece)
  )
  const gradedPiece = gradedPieces[activePieceIndex] ?? gradedPieces[0]
  const { setSelection } = useVisualSelection()
  useEffect(() => {
    setSelection({
      piece,
      selectedPointIds: selectedPointIds.length
        ? selectedPointIds
        : selectedPointId
          ? [selectedPointId]
          : [],
      selectedSegmentIndex: selectedSegment?.index ?? null,
      selectedNotchIds: selectedNotchId ? [selectedNotchId] : [],
      selectedDartIds: selectedDartId ? [selectedDartId] : [],
      selectedGrainlinePieceId:
        piece?.grainLine && selectedSegment === null && !selectedPointId
          ? piece.id
          : null,
      selectedInternalPathId: null,
    })
    return () =>
      setSelection({
        piece: null,
        selectedPointIds: [],
        selectedSegmentIndex: null,
        selectedNotchIds: [],
        selectedDartIds: [],
        selectedGrainlinePieceId: null,
        selectedInternalPathId: null,
      })
  }, [
    piece,
    selectedDartId,
    selectedPointId,
    selectedPointIds,
    selectedSegment,
    selectedNotchId,
    setSelection,
  ])
  const pieceBounds = getBoundsForPieces(visibleGradedPieces)
  const activeMeasurementText = useMemo(() => {
    if (measureLine) {
      const L = Math.hypot(
        measureLine.b.x - measureLine.a.x,
        measureLine.b.y - measureLine.a.y
      )
      return formatLengthMm(L, settings.units)
    }
    if (measureChainIds.length >= 2 && gradedPiece) {
      const len = pathLengthThroughPointIds(gradedPiece, measureChainIds)
      if (Number.isFinite(len)) return formatLengthMm(len, settings.units)
    }
    return undefined
  }, [gradedPiece, measureChainIds, measureLine, settings.units])
  const bounds = useMemo(() => {
    if (!canvasBackground) return pieceBounds
    return {
      minX: Math.min(pieceBounds.minX, canvasBackground.xMm),
      minY: Math.min(pieceBounds.minY, canvasBackground.yMm),
      maxX: Math.max(
        pieceBounds.maxX,
        canvasBackground.xMm + canvasBackground.widthMm
      ),
      maxY: Math.max(
        pieceBounds.maxY,
        canvasBackground.yMm + canvasBackground.heightMm
      ),
    }
    // Deliberately keyed on the four edges, not the pieceBounds object (a new one every render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    canvasBackground,
    pieceBounds.minX,
    pieceBounds.minY,
    pieceBounds.maxX,
    pieceBounds.maxY,
  ])

  const textureDefs = useMemo(() => {
    const uniq = new Set<string>()
    for (let i = 0; i < gradedPieces.length; i++) {
      if (!isPieceVisible(pieces[i] as PatternPiece)) continue
      const p = gradedPieces[i]
      const tex = p.appearance?.texture ?? 'none'
      const color = p.appearance?.color ?? '#ffffff'
      if (tex === 'diagonal' || tex === 'dots') {
        const key = `${tex}:${color}`
        uniq.add(key)
      }
    }
    if (uniq.size === 0) return null

    const makeId = (tex: string, color: string) =>
      `ps-tex-${tex}-${color.replace('#', '')}`

    return (
      <defs>
        {Array.from(uniq).map((k) => {
          const [tex, color] = k.split(':')
          const id = makeId(tex, color)
          if (tex === 'diagonal') {
            return (
              <pattern
                key={id}
                id={id}
                patternUnits="userSpaceOnUse"
                width={10}
                height={10}
                patternTransform="rotate(45)"
              >
                <line
                  x1={0}
                  y1={0}
                  x2={0}
                  y2={10}
                  stroke={color}
                  strokeOpacity={0.45}
                  strokeWidth={2}
                />
              </pattern>
            )
          }
          if (tex === 'dots') {
            return (
              <pattern
                key={id}
                id={id}
                patternUnits="userSpaceOnUse"
                width={10}
                height={10}
              >
                <circle
                  cx={2.5}
                  cy={2.5}
                  r={1.4}
                  fill={color}
                  fillOpacity={0.45}
                />
              </pattern>
            )
          }
          return null
        })}
      </defs>
    )
  }, [gradedPieces, isPieceVisible, pieces])

  const selectionBounds = useMemo(() => {
    if (!gradedPiece || gradedPiece.points.length === 0) return null
    if (selectedPointId) {
      const pt = gradedPiece.points.find((p) => p.id === selectedPointId)
      if (pt) {
        const r = 100
        return {
          minX: pt.x - r,
          minY: pt.y - r,
          maxX: pt.x + r,
          maxY: pt.y + r,
        }
      }
    }
    if (selectedSegment && gradedPiece.points.length >= 2) {
      const n = gradedPiece.points.length
      const segCount = gradedPiece.closed ? n : n - 1
      if (
        segCount > 0 &&
        selectedSegment.index >= 0 &&
        selectedSegment.index < segCount
      ) {
        const a = gradedPiece.points[selectedSegment.index]
        const b = gradedPiece.points[(selectedSegment.index + 1) % n]
        let minX = Math.min(a.x, b.x)
        let minY = Math.min(a.y, b.y)
        let maxX = Math.max(a.x, b.x)
        let maxY = Math.max(a.y, b.y)
        if (a.curve?.out) {
          minX = Math.min(minX, a.curve.out.x)
          minY = Math.min(minY, a.curve.out.y)
          maxX = Math.max(maxX, a.curve.out.x)
          maxY = Math.max(maxY, a.curve.out.y)
        }
        if (b.curve?.in) {
          minX = Math.min(minX, b.curve.in.x)
          minY = Math.min(minY, b.curve.in.y)
          maxX = Math.max(maxX, b.curve.in.x)
          maxY = Math.max(maxY, b.curve.in.y)
        }
        return { minX, minY, maxX, maxY }
      }
    }
    const b = getBounds(gradedPiece)
    return { minX: b.minX, minY: b.minY, maxX: b.maxX, maxY: b.maxY }
  }, [gradedPiece, selectedPointId, selectedSegment])

  useEffect(() => {
    setActivePieceIndex(0)
    setSelectedPointId(null)
    setSelectedPointIds([])
    setSelectedSegment(null)
    setMarquee(null)
    setViewSize(initialGrading.baseSize)
  }, [initialGrading.baseSize, openedPattern?.id])

  useEffect(() => {
    if (!layers.some((l) => l.id === 'layer-default')) {
      setLayers((prev) => [
        { id: 'layer-default', name: 'Default', visible: true, locked: false },
        ...prev,
      ])
    }
    // Only when a piece has no layer (pieces added later): a new list here would count as an edit.
    setPieces((prev) =>
      prev.every((p) => p.layerId)
        ? prev
        : prev.map((p) => (p.layerId ? p : { ...p, layerId: 'layer-default' }))
    )
  }, [layers, openedPattern?.id, setLayers, setPieces])

  useEffect(() => {
    if (!grading.sizes.includes(viewSize)) setViewSize(grading.baseSize)
  }, [grading.baseSize, grading.sizes, viewSize])
  // At least 40 cm across, so a small piece doesn't open hugely magnified.
  const MIN_VIEW_MM = 400
  const svgW = Math.max(MIN_VIEW_MM, bounds.maxX - bounds.minX + SVG_PADDING * 2)
  const svgH = Math.max(MIN_VIEW_MM * 0.6, bounds.maxY - bounds.minY + SVG_PADDING * 2)
  const canvasViewBox = {
    minX: (bounds.minX + bounds.maxX) / 2 - svgW / 2,
    minY: (bounds.minY + bounds.maxY) / 2 - svgH / 2,
    width: svgW,
    height: svgH,
  }

  const addPoint = useCallback(
    (segOverride?: { index: number; t: number }) => {
      pushSnapshot(pieces, grading)
      const pts = [...piece.points]

      const seg = segOverride ?? selectedSegment
      if (seg && pts.length >= 2) {
        const n = pts.length
        const i = Math.max(0, Math.min(n - 1, seg.index))
        const nextIndex = piece.closed ? (i + 1) % n : Math.min(i + 1, n - 1)
        const insertAt = piece.closed && i === n - 1 ? n : i + 1
        const t = clamp01(seg.t)

        const prev0 = pts[i]
        const curr0 = pts[nextIndex]
        const useCurve = !!prev0.curve?.out && !!curr0.curve?.in

        const newId = createPointId()
        if (useCurve && prev0.curve && curr0.curve) {
          const p0: XY = { x: prev0.x, y: prev0.y }
          const p1: XY = { x: prev0.curve.out.x, y: prev0.curve.out.y }
          const p2: XY = { x: curr0.curve.in.x, y: curr0.curve.in.y }
          const p3: XY = { x: curr0.x, y: curr0.y }

          const a = lerpPt(p0, p1, t)
          const b = lerpPt(p1, p2, t)
          const c = lerpPt(p2, p3, t)
          const d = lerpPt(a, b, t)
          const e = lerpPt(b, c, t)
          const f = lerpPt(d, e, t)

          pts[i] = { ...prev0, curve: { ...prev0.curve, out: a } }
          pts[nextIndex] = { ...curr0, curve: { ...curr0.curve, in: c } }
          pts.splice(insertAt, 0, {
            id: newId,
            x: f.x,
            y: f.y,
            curve: { in: d, out: e },
          })
        } else {
          const p0: XY = { x: prev0.x, y: prev0.y }
          const p1: XY = { x: curr0.x, y: curr0.y }
          const f = lerpPt(p0, p1, t)
          pts.splice(insertAt, 0, { id: newId, x: f.x, y: f.y })
        }

        setPiece((p) => ({ ...p, points: pts }))
        setSelectedPointId(newId)
        setSelectedSegment(null)
        return
      }

      if (pts.length < 2) {
        const cx = bounds.minX + (bounds.maxX - bounds.minX) / 2
        const cy = bounds.minY + (bounds.maxY - bounds.minY) / 2
        const newId = createPointId()
        pts.push({ id: newId, x: cx, y: cy })
        setPiece((p) => ({ ...p, points: pts }))
        setSelectedPointId(newId)
        setSelectedSegment(null)
        return
      }

      const last = pts[pts.length - 1]
      const first = pts[0]
      const mx = (last.x + first.x) / 2
      const my = (last.y + first.y) / 2
      const newId = createPointId()
      pts.push({ id: newId, x: mx, y: my })
      setPiece((p) => ({ ...p, points: pts }))
      setSelectedPointId(newId)
      setSelectedSegment(null)
    },
    [
      bounds.maxX,
      bounds.maxY,
      bounds.minX,
      bounds.minY,
      grading,
      piece,
      pieces,
      pushSnapshot,
      selectedSegment,
      setPiece,
    ]
  )

  const movePoint = useCallback(
    (pointId: string, x: number, y: number) => {
      setPiece((p) => ({
        ...p,
        points: p.points.map((pt) => {
          if (pt.id !== pointId) return pt
          const dx = x - pt.x
          const dy = y - pt.y
          if (!pt.curve) return { ...pt, x, y }
          return {
            ...pt,
            x,
            y,
            curve: {
              in: { x: pt.curve.in.x + dx, y: pt.curve.in.y + dy },
              out: { x: pt.curve.out.x + dx, y: pt.curve.out.y + dy },
            },
          }
        }),
      }))
    },
    [setPiece]
  )

  const setPointCurve = useCallback(
    (
      pointId: string,
      curve:
        | { in: { x: number; y: number }; out: { x: number; y: number } }
        | undefined
    ) => {
      setPiece((p) => ({
        ...p,
        points: p.points.map((pt) =>
          pt.id === pointId ? { ...pt, curve } : pt
        ),
      }))
    },
    [setPiece]
  )

  /** Convert a straight segment to a Bézier by setting default handles at 1/3 and 2/3 along the segment. */
  const convertSegmentToCurve = useCallback(
    (segmentIndex: number) => {
      const pts = piece.points
      const n = pts.length
      const segCount = piece.closed ? n : n - 1
      if (segmentIndex < 0 || segmentIndex >= segCount) return
      const i = segmentIndex
      const j = (i + 1) % n
      const a = pts[i]
      const b = pts[j]
      const oneThird = lerpPt({ x: a.x, y: a.y }, { x: b.x, y: b.y }, 1 / 3)
      const twoThirds = lerpPt({ x: a.x, y: a.y }, { x: b.x, y: b.y }, 2 / 3)
      setPiece((p) => ({
        ...p,
        points: p.points.map((pt, idx) => {
          if (idx === i)
            return {
              ...pt,
              curve: {
                in: pt.curve?.in ?? { x: pt.x, y: pt.y },
                out: oneThird,
              },
            }
          if (idx === j)
            return {
              ...pt,
              curve: {
                in: twoThirds,
                out: pt.curve?.out ?? { x: pt.x, y: pt.y },
              },
            }
          return pt
        }),
      }))
    },
    [piece.points, piece.closed, setPiece]
  )

  const nudgePoints = useCallback(
    (dx: number, dy: number) => {
      const ids = selectedPointIds.length
        ? selectedPointIds
        : selectedPointId
          ? [selectedPointId]
          : []
      if (!ids.length || !isEditingBase) return
      pushSnapshot(pieces, grading)
      const idSet = new Set(ids)
      setPiece((p) => ({
        ...p,
        points: p.points.map((pt) => {
          if (!idSet.has(pt.id)) return pt
          const curve = pt.curve
            ? {
                in: { x: pt.curve.in.x + dx, y: pt.curve.in.y + dy },
                out: { x: pt.curve.out.x + dx, y: pt.curve.out.y + dy },
              }
            : undefined
          return { ...pt, x: pt.x + dx, y: pt.y + dy, curve }
        }),
      }))
    },
    [grading, isEditingBase, pieces, pushSnapshot, selectedPointId, selectedPointIds, setPiece]
  )

  const handleCanvasKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const ids = selectedPointIds.length
        ? selectedPointIds
        : selectedPointId
          ? [selectedPointId]
          : []
      if (!ids.length || !isEditingBase) return
      const step = snapToGrid ? snapGrid : 1
      const bigStep = e.shiftKey ? (snapToGrid ? snapGrid * 5 : 10) : step
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        nudgePoints(-bigStep, 0)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        nudgePoints(bigStep, 0)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        nudgePoints(0, -bigStep)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        nudgePoints(0, bigStep)
      }
    },
    [
      isEditingBase,
      nudgePoints,
      selectedPointId,
      selectedPointIds,
      snapGrid,
      snapToGrid,
    ]
  )

  const handleSvgPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const { x, y } = eventToPatternCoords(e)
      if (dartMoveId) {
        // Nearest point of the active piece's outline to the click.
        const tol = HANDLE_R * 3 * uppRef.current
        const nSeg = piece.closed ? piece.points.length : piece.points.length - 1
        let best: { i: number; t: number; dist: number } | null = null
        for (let k = 0; k < nSeg; k++) {
          const c = closestT(piece, k, { x, y })
          if (!best || c.dist < best.dist) best = { i: k, t: c.t, dist: c.dist }
        }
        if (!best || best.dist > tol) {
          setDartMoveId(null)
          setMessage(tr('Move dart cancelled.'), 1500)
          return
        }
        const moved = transferDart(piece, dartMoveId, best.i, best.t)
        if (!moved) {
          setMessage(tr('Pick another edge: the dart can’t move onto its own edge (change its position instead).'), 3500)
          return
        }
        pushSnapshot(pieces, grading)
        setPiece(moved)
        setSelectedDartId(dartMoveId)
        setDartMoveId(null)
        setMessage(tr('Dart moved: the same shaping, taken out in the new place.'), 2500)
        return
      }
      // Clicking another piece makes it the active one (the click is used for that). Tools that
      // draw freely (line, rectangle, measure, notes…) keep working over other pieces.
      if (
        e.button === 0 &&
        !e.shiftKey &&
        PIECE_PICKING_TOOLS.has(activeTool) &&
        gradedPiece.points.length > 0 &&
        !pieceHitTest(gradedPiece, x, y, HANDLE_HIT_R * 1.5 * uppRef.current) &&
        // Curve handles can stick out over a neighbouring piece: grabbing one isn't a switch.
        !gradedPiece.points.some(
          (pt) =>
            pt.curve &&
            [pt.curve.in, pt.curve.out].some((h) => Math.hypot(h.x - x, h.y - y) <= HANDLE_HIT_R * 1.5 * uppRef.current)
        )
      ) {
        for (let i = gradedPieces.length - 1; i >= 0; i--) {
          if (i === activePieceIndex) continue
          const base = pieces[i]
          if (!base || !isPieceVisible(base)) continue
          if (pieceHitTest(gradedPieces[i], x, y)) {
            setActivePieceIndex(i)
            setSelectedPointId(null)
            setSelectedPointIds([])
            setSelectedSegment(null)
            setSelectedSegmentIndices([])
            setSelectedNotchId(null)
            setSelectedDartId(null)
            setMarquee(null)
            return
          }
        }
      }
      if (activeTool === 'measure') {
        if (measureChainMode) {
          const hit = gradedPiece.points.find(
            (p) => Math.hypot(p.x - x, p.y - y) <= snapRadiusMm
          )
          if (hit) {
            setMeasureChainIds((prev) => [...prev, hit.id])
            const next = [...measureChainIds, hit.id]
            if (next.length >= 2) {
              const len = pathLengthThroughPointIds(gradedPiece, next)
              setMessage(
                tr('Chain: {0} points, length {1}', next.length, formatLengthMm(len, settings.units)),
                2500
              )
            } else {
              setMessage(tr('Chain: click more points along the path.'), 1600)
            }
          }
          return
        }
        let mx = x
        let my = y
        if (snapToGrid) {
          mx = Math.round(mx / snapGrid) * snapGrid
          my = Math.round(my / snapGrid) * snapGrid
        }
        if (!measurePlacingRef.current || !measureLine) {
          measurePlacingRef.current = true
          setMeasureLine({ a: { x: mx, y: my }, b: { x: mx, y: my } })
          setMessage(tr('Measure: click to set end point.'), 1600)
        } else {
          measurePlacingRef.current = false
          setMeasureLine({ a: measureLine.a, b: { x: mx, y: my } })
          const dx = mx - measureLine.a.x
          const dy = my - measureLine.a.y
          setMessage(tr('Distance: {0}', formatLengthMm(Math.hypot(dx, dy), settings.units)), 2200)
        }
        return
      }

      if (activeTool === 'annotate') {
        let ax = x
        let ay = y
        if (snapToGrid) {
          ax = Math.round(ax / snapGrid) * snapGrid
          ay = Math.round(ay / snapGrid) * snapGrid
        }
        setPromptState({
          title: tr('Annotation text'),
          defaultValue: '',
          onSubmit: (text) => {
            setPromptState(null)
            if (!text) return
            pushSnapshotInternal(pieces, {
              grading,
              layers,
              annotations,
              seams,
            })
            setAnnotations((prev) => [
              ...prev,
              { id: createAnnotationId(), kind: 'text', x: ax, y: ay, text },
            ])
            setActiveTool('select')
          },
          onCancel: () => setPromptState(null),
        })
        return
      }

      // Offset / Seam allowance: set in Inspector
      if (activeTool === 'offset') {
        setMessage(
          tr('Set seam allowance (offset) in the Inspector (right panel).'),
          2500
        )
        return
      }

      // Rectangle tool: start drag (opposite corners)
      if (activeTool === 'rectangle') {
        const snapped = applySnap({ x, y }, pieces, {
          maxDistanceMm: snapRadiusMm,
          gridMm: snapToGrid ? snapGrid : undefined,
          enabledKinds: new Set([
            'endpoint',
            'midpoint',
            'intersection',
            'perpendicular',
          ]),
        })
        setRectangleDraft({
          from: { x: snapped.x, y: snapped.y },
          to: { x: snapped.x, y: snapped.y },
        })
        return
      }

      // Line tool: start drag (two points)
      if (activeTool === 'line') {
        const snapped = applySnap({ x, y }, pieces, {
          maxDistanceMm: snapRadiusMm,
          gridMm: snapToGrid ? snapGrid : undefined,
          enabledKinds: new Set([
            'endpoint',
            'midpoint',
            'intersection',
            'perpendicular',
          ]),
        })
        setLineDraft({
          from: { x: snapped.x, y: snapped.y },
          to: { x: snapped.x, y: snapped.y },
        })
        return
      }

      // Constrained point (distance + angle from reference)
      if (
        activeTool === 'constrainedPoint' &&
        isEditingBase &&
        piece.points.length > 0
      ) {
        const refId =
          constrainedRefPoint ??
          selectedPointId ??
          piece.points[piece.points.length - 1]?.id ??
          null
        const refPt = refId ? piece.points.find((p) => p.id === refId) : null
        if (!refPt) {
          const hit = piece.points.find(
            (p) => Math.hypot(p.x - x, p.y - y) <= snapRadiusMm
          )
          if (hit) {
            setConstrainedRefPoint(hit.id)
            setMessage(
              tr('Reference set. Enter distance and angle (e.g. 50 45).'),
              2000
            )
            return
          }
          setMessage(
            tr('Select a reference point first, or add points to the piece.'),
            2500
          )
          return
        }
        setPromptState({
          title: tr('Constrained point'),
          message: tr('Distance ({0}) and angle (degrees: 0 = right, 90 = up), e.g. {1}', settings.units, settings.units === 'in' ? '2, 45' : settings.units === 'cm' ? '5, 45' : '50, 45'),
          defaultValue: '',
          validate: (raw) => {
            const parts = raw.trim().split(/\s*,\s*|\s+(?=-?\d+(?:\.\d+)?\s*°?$)/)
            const dist = parseLengthToMm(parts[0] ?? '', settings.units)
            if (dist == null || dist < 0) return tr('Enter a distance, e.g. 5, 45')
            return null
          },
          onSubmit: (raw) => {
            setPromptState(null)
            if (raw == null) return
            const parts = raw.trim().split(/\s*,\s*|\s+(?=-?\d+(?:\.\d+)?\s*°?$)/)
            const dist = parseLengthToMm(parts[0] ?? '', settings.units) ?? NaN
            const angle = Number((parts[1] ?? '0').replace('°', ''))
            if (!Number.isFinite(dist) || dist < 0) {
              setMessage(tr('Invalid distance.'), 2000)
              return
            }
            const pt = pointFromDistanceAngle(
              { x: refPt.x, y: refPt.y },
              dist,
              angle
            )
            pushSnapshot(pieces, grading)
            const newId = createPointId()
            setPiece((p) => ({
              ...p,
              points: [...p.points, { id: newId, x: pt.x, y: pt.y }],
            }))
            setSelectedPointId(newId)
            setSelectedPointIds([newId])
            setMessage(tr('Point added.'), 1200)
          },
          onCancel: () => setPromptState(null),
        })
        return
      }

      // Perpendicular: from selected segment, distance along normal
      if (
        activeTool === 'perpendicular' &&
        isEditingBase &&
        selectedSegment != null &&
        piece.points.length >= 2
      ) {
        const pts = piece.points
        const n = pts.length
        const segCount = piece.closed ? n : n - 1
        if (selectedSegment.index < 0 || selectedSegment.index >= segCount)
          return
        const a0 = pts[selectedSegment.index]
        const b0 = pts[(selectedSegment.index + 1) % n]
        setPromptState({
          title: tr('Perpendicular point'),
          message: tr('Distance from the edge ({0}), then L or R for the side', settings.units),
          defaultValue: `${formatLengthForInput(10, settings.units)} L`,
          validate: (raw) => {
            const m = raw.trim().match(/^(.*?)\s*,?\s*([LlRr])?$/)
            const dist = parseLengthToMm(m?.[1] ?? '', settings.units)
            if (dist == null) return tr('Enter a distance, e.g. 1 L')
            return null
          },
          onSubmit: (raw) => {
            setPromptState(null)
            if (raw == null) return
            const m = raw.trim().match(/^(.*?)\s*,?\s*([LlRr])?$/)
            const dist = parseLengthToMm(m?.[1] ?? '', settings.units) ?? NaN
            const side = (m?.[2] ?? 'L').toUpperCase().startsWith('R')
              ? 'right'
              : 'left'
            if (!Number.isFinite(dist)) {
              setMessage(tr('Invalid distance.'), 2000)
              return
            }
            const t = Math.max(0, Math.min(1, selectedSegment.t))
            const pt = perpendicularFromSegment(
              { x: a0.x, y: a0.y },
              { x: b0.x, y: b0.y },
              t,
              dist,
              side
            )
            pushSnapshot(pieces, grading)
            const newId = createPointId()
            setPiece((p) => ({
              ...p,
              points: [...p.points, { id: newId, x: pt.x, y: pt.y }],
            }))
            setSelectedPointId(newId)
            setSelectedPointIds([newId])
            setMessage(tr('Point added.'), 1200)
          },
          onCancel: () => setPromptState(null),
        })
        return
      }

      // Bisect angle: at selected vertex
      if (
        activeTool === 'bisect' &&
        isEditingBase &&
        selectedPointId &&
        piece.points.length >= 3
      ) {
        const idx = piece.points.findIndex((p) => p.id === selectedPointId)
        if (idx < 0) return
        const n = piece.points.length
        const prev = piece.points[(idx - 1 + n) % n]
        const curr = piece.points[idx]
        const next = piece.points[(idx + 1) % n]
        setPromptState({
          title: tr('Bisector point'),
          message: tr('Distance along the line that halves the corner ({0})', settings.units),
          defaultValue: formatLengthForInput(30, settings.units),
          validate: (raw) => {
            const dist = parseLengthToMm(raw, settings.units)
            if (dist == null || dist < 0) return tr('Enter a distance.')
            return null
          },
          onSubmit: (raw) => {
            setPromptState(null)
            if (raw == null) return
            const dist = parseLengthToMm(raw, settings.units) ?? NaN
            if (!Number.isFinite(dist) || dist < 0) {
              setMessage(tr('Invalid distance.'), 2000)
              return
            }
            const pt = bisectAnglePoint(
              { x: prev.x, y: prev.y },
              { x: curr.x, y: curr.y },
              { x: next.x, y: next.y },
              dist
            )
            pushSnapshot(pieces, grading)
            const newId = createPointId()
            setPiece((p) => ({
              ...p,
              points: [...p.points, { id: newId, x: pt.x, y: pt.y }],
            }))
            setSelectedPointId(newId)
            setSelectedPointIds([newId])
            setMessage(tr('Point added.'), 1200)
          },
          onCancel: () => setPromptState(null),
        })
        return
      }

      // Compass: center (click) -> radius (prompt) -> angle (prompt) or second arc for intersection
      if (activeTool === 'compass') {
        if (!compassState) {
          let cx = x
          let cy = y
          if (snapToGrid) {
            cx = Math.round(cx / snapGrid) * snapGrid
            cy = Math.round(cy / snapGrid) * snapGrid
          }
          setPromptState({
            title: tr('Compass radius'),
            message: tr('Radius ({0})', settings.units),
            defaultValue: formatLengthForInput(50, settings.units),
            validate: (rStr) => {
              const r = parseLengthToMm(rStr, settings.units)
              if (r == null || r < 0) return tr('Enter a radius.')
              return null
            },
            onSubmit: (rStr) => {
              setPromptState(null)
              if (rStr == null) return
              const r = parseLengthToMm(rStr, settings.units) ?? NaN
              if (!Number.isFinite(r) || r < 0) {
                setMessage(tr('Invalid radius.'), 2000)
                return
              }
              setCompassState({ center: { x: cx, y: cy }, radius: r })
              setMessage(
                tr('Enter angle (deg) for point, or "2" for arc intersection.'),
                3000
              )
            },
            onCancel: () => setPromptState(null),
          })
          return
        }
        if ('center2' in compassState) {
          const pts = arcIntersection(
            compassState.center,
            compassState.radius,
            compassState.center2,
            compassState.radius2
          )
          if (pts.length === 0) {
            setMessage(tr('No intersection.'), 2000)
            setCompassState(null)
            return
          }
          if (pts.length === 2) {
            setCompassIntersectionChoice({ pt0: pts[0], pt1: pts[1] })
            return
          }
          const pt = pts[0]
          if (isEditingBase) {
            pushSnapshot(pieces, grading)
            const newId = createPointId()
            setPiece((p) => ({
              ...p,
              points: [...p.points, { id: newId, x: pt.x, y: pt.y }],
            }))
            setSelectedPointId(newId)
            setSelectedPointIds([newId])
          }
          setCompassState(null)
          setMessage(tr('Point added.'), 1200)
          return
        }
        setPromptState({
          title: tr('Compass angle'),
          message: tr('Angle (degrees) for point, or "2" for arc intersection'),
          defaultValue: '0',
          validate: (angleStr) => {
            if (angleStr.trim() === '2') return null
            const angle = Number(angleStr.trim())
            if (!Number.isFinite(angle)) return tr('Invalid angle.')
            return null
          },
          onSubmit: (angleStr) => {
            setPromptState(null)
            if (angleStr == null) return
            if (angleStr.trim() === '2') {
              setPromptState({
                title: tr('Second arc'),
                message: tr('Second circle: centre across, centre down, radius ({0}), e.g. 10, 5, 4', settings.units),
                defaultValue: '',
                validate: (second) => {
                  const parts = second.trim().split(/\s*,\s*/)
                  const x2 = parseLengthToMm(parts[0] ?? '', settings.units) ?? NaN
                  const y2 = parseLengthToMm(parts[1] ?? '', settings.units) ?? NaN
                  const r2 = parseLengthToMm(parts[2] ?? '', settings.units) ?? NaN
                  if (
                    !Number.isFinite(x2) ||
                    !Number.isFinite(y2) ||
                    !Number.isFinite(r2)
                  )
                    return tr('Invalid second arc.')
                  return null
                },
                onSubmit: (second) => {
                  setPromptState(null)
                  if (second == null) return
                  const parts = second.trim().split(/\s*,\s*/)
                  const x2 = parseLengthToMm(parts[0] ?? '', settings.units) ?? NaN
                  const y2 = parseLengthToMm(parts[1] ?? '', settings.units) ?? NaN
                  const r2 = parseLengthToMm(parts[2] ?? '', settings.units) ?? NaN
                  if (
                    !Number.isFinite(x2) ||
                    !Number.isFinite(y2) ||
                    !Number.isFinite(r2)
                  ) {
                    setMessage(tr('Invalid second arc.'), 2000)
                    return
                  }
                  setCompassState({
                    ...compassState,
                    center2: { x: x2, y: y2 },
                    radius2: r2,
                  })
                  setMessage(tr('Click to place point at intersection.'), 2000)
                },
                onCancel: () => setPromptState(null),
              })
              return
            }
            const angle = Number(angleStr.trim())
            if (!Number.isFinite(angle)) {
              setCompassState(null)
              return
            }
            const pt = pointFromDistanceAngle(
              compassState.center,
              compassState.radius,
              angle
            )
            if (isEditingBase) {
              pushSnapshot(pieces, grading)
              const newId = createPointId()
              setPiece((p) => ({
                ...p,
                points: [...p.points, { id: newId, x: pt.x, y: pt.y }],
              }))
              setSelectedPointId(newId)
              setSelectedPointIds([newId])
            }
            setCompassState(null)
            setMessage(tr('Point added.'), 1200)
          },
          onCancel: () => setPromptState(null),
        })
        return
      }

      if (!isEditingBase) return

      // Add point tool: draw from scratch — first click on empty piece adds point at click position
      if (activeTool === 'addPoint' && piece.points.length === 0) {
        let px = x
        let py = y
        if (snapToGrid) {
          px = Math.round(px / snapGrid) * snapGrid
          py = Math.round(py / snapGrid) * snapGrid
        }
        pushSnapshot(pieces, grading)
        const newId = createPointId()
        setPiece((p) => ({
          ...p,
          closed: false,
          points: [{ id: newId, x: px, y: py }],
        }))
        setSelectedPointId(newId)
        setSelectedPointIds([newId])
        setSelectedSegment(null)
        setMarquee(null)
        setMessage(
          tr('Click to add more points. Close path from panel when done.'),
          2500
        )
        return
      }

      if (activeTool === 'grainline') {
        if (piece.grainLineLocked) {
          setMessage(tr('Grainline is locked for this piece.'), 2200)
          return
        }
        setSelectedPointId(null)
        setSelectedPointIds([])
        setSelectedSegment(null)
        setSelectedNotchId(null)
        const line = { from: { x, y }, to: { x, y } }
        setGrainlineDraft(line)
        grainlineDragRef.current = { from: { x, y } }
        return
      }

      const sel = piece.points.find((p) => p.id === selectedPointId)
      if (sel?.curve && (activeTool === 'curve' || activeTool === 'select')) {
        if (
          Math.hypot(sel.curve.in.x - x, sel.curve.in.y - y) <= HANDLE_HIT_R * uppRef.current
        ) {
          pushSnapshot(pieces, grading)
          setDraggingHandle('in')
          setSelectedSegment(null)
          return
        }
        if (
          Math.hypot(sel.curve.out.x - x, sel.curve.out.y - y) <= HANDLE_HIT_R * uppRef.current
        ) {
          pushSnapshot(pieces, grading)
          setDraggingHandle('out')
          setSelectedSegment(null)
          return
        }
      }

      if (activeTool === 'select' && (gradedPiece.notches?.length ?? 0) > 0) {
        const pts = gradedPiece.points
        const n = pts.length
        const segCount = gradedPiece.closed ? n : n - 1
        const tol = NOTCH_HIT_TOLERANCE * uppRef.current
        let bestId: string | null = null
        let bestDist = Infinity
        for (const notch of gradedPiece.notches) {
          const i = pts.findIndex((p) => p.id === notch.pointId)
          if (i < 0 || i >= segCount) continue
          const a = pts[i]
          const b = pts[(i + 1) % n]
          const useCurve = !!a.curve?.out && !!b.curve?.in
          const pos =
            useCurve && a.curve && b.curve
              ? cubicAt(
                  { x: a.x, y: a.y },
                  { x: a.curve.out.x, y: a.curve.out.y },
                  { x: b.curve.in.x, y: b.curve.in.y },
                  { x: b.x, y: b.y },
                  clamp01(notch.t)
                )
              : lerpPt({ x: a.x, y: a.y }, { x: b.x, y: b.y }, clamp01(notch.t))
          const d = Math.hypot(pos.x - x, pos.y - y)
          if (d < bestDist) {
            bestDist = d
            bestId = notch.id
          }
        }
        if (selectionFilter.notches && bestId && bestDist <= tol) {
          setSelectedNotchId(bestId)
          setSelectedPointId(null)
          setSelectedPointIds([])
          setSelectedSegment(null)
          setMarquee(null)
          return
        }
      }
      function pointInWedge(
        w: { apex: XY; dartPoint: XY; leg1: XY; leg2: XY },
        px: number,
        py: number
      ): boolean {
        const vs = [w.apex, w.leg1, w.dartPoint, w.leg2]
        let sign = 0
        for (let i = 0; i < 4; i++) {
          const a = vs[i]
          const b = vs[(i + 1) % 4]
          const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)
          if (cross !== 0) {
            if (sign === 0) sign = cross
            else if ((sign > 0 && cross < 0) || (sign < 0 && cross > 0))
              return false
          }
        }
        return true
      }
      if (activeTool === 'select' && (gradedPiece.darts ?? []).length > 0) {
        for (const dart of gradedPiece.darts ?? []) {
          const w = dartWedge(gradedPiece, dart)
          if (w && pointInWedge(w, x, y)) {
            setSelectedDartId(dart.id)
            setSelectedNotchId(null)
            setSelectedPointId(null)
            setSelectedPointIds([])
            setSelectedSegment(null)
            setMarquee(null)
            return
          }
        }
      }
      const hit = gradedPiece.points.find(
        (pt) => Math.hypot(pt.x - x, pt.y - y) <= HANDLE_R * 2 * uppRef.current
      )
      if (hit) {
        if (!selectionFilter.vertices) {
          setSelectedPointId(null)
          setSelectedSegment(null)
          setMarquee(null)
          return
        }
        // Double-click drill down: segment → point
        if (e.detail === 2 && selectedSegment != null) {
          setSelectedPointId(hit.id)
          setSelectedPointIds([hit.id])
          setSelectedSegment(null)
          setMarquee(null)
          setSelectedNotchId(null)
          setSelectedDartId(null)
          return
        }
        pushSnapshot(pieces, grading)
        dragMultiRef.current = null
        if (e.shiftKey) {
          setSelectedPointIds((prev) => {
            const s = new Set(
              prev.length ? prev : selectedPointId ? [selectedPointId] : []
            )
            if (s.has(hit.id)) s.delete(hit.id)
            else s.add(hit.id)
            const next = Array.from(s)
            setSelectedPointId(next.length ? next[0] : null)
            return next
          })
        } else {
          setSelectedPointId(hit.id)
          setSelectedPointIds([hit.id])
          // Curve tool: when clicking a point with no curve, add curve so user can drag handles
          if (activeTool === 'curve' && !hit.curve) {
            setPointCurve(hit.id, {
              in: { x: hit.x, y: hit.y },
              out: { x: hit.x, y: hit.y },
            })
            setMessage(tr('Curve added. Drag handles to shape.'), 2200)
          }
        }
        setSelectedSegment(null)
        setMarquee(null)
        setSelectedNotchId(null)
        setSelectedDartId(null)
        // If the user is dragging a point that is part of the multi-selection, move all selected points together.
        const selIds = selectedPointIds.length
          ? selectedPointIds
          : selectedPointId
            ? [selectedPointId]
            : []
        const movingIds =
          selIds.includes(hit.id) && selIds.length > 1 ? selIds : [hit.id]
        if (movingIds.length > 1) {
          const init = new Map<
            string,
            { x: number; y: number; curveIn?: XY; curveOut?: XY }
          >()
          for (const id of movingIds) {
            const p = piece.points.find((pt) => pt.id === id)
            if (p) {
              init.set(id, {
                x: p.x,
                y: p.y,
                curveIn: p.curve
                  ? { x: p.curve.in.x, y: p.curve.in.y }
                  : undefined,
                curveOut: p.curve
                  ? { x: p.curve.out.x, y: p.curve.out.y }
                  : undefined,
              })
            }
          }
          dragMultiRef.current = { start: { x, y }, initial: init }
        }
        setDragging(true)
        return
      }

      if (activeTool === 'select') {
        // Start marquee selection on empty space.
        setMarquee({ a: { x, y }, b: { x, y } })
        setSelectedSegment(null)
        setSelectedNotchId(null)
        setDragging(false)
        setDraggingHandle(null)
        return
      }

      // Segment hit-test (in screen space for consistent tolerance across zoom)
      const ctm = e.currentTarget.getScreenCTM()
      if (!ctm) return
      const click: XY = { x: e.clientX, y: e.clientY }
      const sp = e.currentTarget.createSVGPoint()
      const toScreen = (pt: XY): XY => {
        sp.x = pt.x
        sp.y = pt.y
        const r = sp.matrixTransform(ctm)
        return { x: r.x, y: r.y }
      }

      const pts = piece.points
      const n = pts.length
      const segCount = piece.closed ? n : n - 1
      if (segCount <= 0) {
        // Open path with 1 point: Add point tool click appends next point at click position
        if (activeTool === 'addPoint' && !piece.closed && n >= 1) {
          let px = x
          let py = y
          if (snapToGrid) {
            px = Math.round(px / snapGrid) * snapGrid
            py = Math.round(py / snapGrid) * snapGrid
          }
          pushSnapshot(pieces, grading)
          const newId = createPointId()
          setPiece((p) => ({
            ...p,
            points: [...p.points, { id: newId, x: px, y: py }],
          }))
          setSelectedPointId(newId)
          setSelectedPointIds([newId])
          setSelectedSegment(null)
          setMarquee(null)
          setMessage(
            tr('Click to add more points. Close path from panel when done.'),
            2500
          )
          return
        }
        setSelectedPointId(null)
        setSelectedSegment(null)
        return
      }

      const tolPx = SEGMENT_HIT_TOLERANCE_PX
      let bestDistSq = tolPx * tolPx
      let bestIndex: number | null = null
      let bestT = 0.5

      const steps = CURVE_HIT_TEST_STEPS
      for (let i = 0; i < segCount; i++) {
        const a0 = pts[i]
        const b0 = pts[(i + 1) % n]
        const a: XY = { x: a0.x, y: a0.y }
        const b: XY = { x: b0.x, y: b0.y }

        const useCurve = !!a0.curve?.out && !!b0.curve?.in
        if (!useCurve || !a0.curve || !b0.curve) {
          const sa = toScreen(a)
          const sb = toScreen(b)
          const { distSq, t } = distPointToSegment(click, sa, sb)
          if (distSq < bestDistSq) {
            bestDistSq = distSq
            bestIndex = i
            bestT = t
          }
          continue
        }

        const p0 = toScreen(a)
        const p1 = toScreen({ x: a0.curve.out.x, y: a0.curve.out.y })
        const p2 = toScreen({ x: b0.curve.in.x, y: b0.curve.in.y })
        const p3 = toScreen(b)

        let prev = p0
        for (let s = 1; s <= steps; s++) {
          const t = s / steps
          const curr = cubicAt(p0, p1, p2, p3, t)
          const { distSq, t: segT } = distPointToSegment(click, prev, curr)
          if (distSq < bestDistSq) {
            bestDistSq = distSq
            bestIndex = i
            bestT = (s - 1 + segT) / steps
          }
          prev = curr
        }
      }

      if (bestIndex != null) {
        const seg = { index: bestIndex, t: bestT }
        if (!selectionFilter.segments) {
          setSelectedPointId(null)
          setSelectedSegment(null)
          setSelectedSegmentIndices([])
          setMarquee(null)
          return
        }
        if (activeTool === 'curve') {
          pushSnapshot(pieces, grading)
          convertSegmentToCurve(bestIndex)
          const firstPointId = pts[bestIndex].id
          setSelectedPointId(firstPointId)
          setSelectedPointIds([firstPointId])
          setSelectedSegment(null)
          setMarquee(null)
          setSelectedNotchId(null)
          setMessage(tr('Segment converted to curve. Drag handles to shape.'), 2200)
          return
        }
        setSelectedPointId(null)
        setSelectedPointIds([])
        setSelectedSegment(seg)
        setSelectedSegmentIndices((prev) => {
          if (e.shiftKey) {
            const set = new Set(prev)
            if (set.has(seg.index)) set.delete(seg.index)
            else set.add(seg.index)
            return Array.from(set).sort((a, b) => a - b)
          }
          return [seg.index]
        })
        setMarquee(null)
        setSelectedNotchId(null)
        setSelectedDartId(null)
        if (activeTool === 'addPoint') {
          addPoint(seg)
        } else if (activeTool === 'notch') {
          const pts2 = piece.points
          const n2 = pts2.length
          const segCount2 = piece.closed ? n2 : n2 - 1
          if (seg.index >= 0 && seg.index < segCount2) {
            const a0 = pts2[seg.index]
            const b0 = pts2[(seg.index + 1) % n2]
            const a: XY = { x: a0.x, y: a0.y }
            const b: XY = { x: b0.x, y: b0.y }
            const v: XY = { x: b.x - a.x, y: b.y - a.y }
            const rel: XY = { x: x - a.x, y: y - a.y }
            const cross = v.x * rel.y - v.y * rel.x
            const side: 'left' | 'right' = cross >= 0 ? 'left' : 'right'
            const id = `notch-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
            pushSnapshot(pieces, grading)
            setPiece((p) => ({
              ...p,
              notches: [
                ...(p.notches ?? []),
                { id, pointId: a0.id, t: seg.t, side, type: 'v', depthMm: 5 },
              ],
            }))
            setSelectedNotchId(id)
            setMessage(tr('Notch added.'), 1200)
          }
        } else if (activeTool === 'dart') {
          const pts2 = piece.points
          const n2 = pts2.length
          const segCount2 = piece.closed ? n2 : n2 - 1
          if (seg.index >= 0 && seg.index < segCount2) {
            const a0 = pts2[seg.index]
            // Into the piece, whichever side of the edge was clicked.
            const side = dartInwardSide(piece, seg.index, seg.t)
            const u = settings.units
            const toMm = (raw: string) => {
              const mm = parseLengthToMm(raw, u)
              return mm != null && mm > 0 ? mm : null
            }
            setPromptState({
              title: tr('Dart width'),
              message: tr('How wide the dart is where it opens on the edge ({0}). A waist dart is usually 1.5–3 cm.', u),
              defaultValue: formatLengthForInput(20, u),
              validate: (raw) => (toMm(raw) == null ? tr('Enter a width in {0}.', u) : null),
              onSubmit: (widthStr) => {
                setPromptState(null)
                if (widthStr == null) return
                const widthMm = toMm(widthStr)
                if (widthMm == null) return
                setPromptState({
                  title: tr('Dart length'),
                  message: tr('How far the dart reaches into the piece ({0}). Waist darts are usually 9–14 cm.', u),
                  defaultValue: formatLengthForInput(110, u),
                  validate: (raw) => (toMm(raw) == null ? tr('Enter a length in {0}.', u) : null),
                  onSubmit: (lengthStr) => {
                    setPromptState(null)
                    if (lengthStr == null) return
                    const lengthMm = toMm(lengthStr)
                    if (lengthMm == null) return
                    const id = `dart-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
                    pushSnapshot(pieces, grading)
                    setPiece((p) => ({
                      ...p,
                      darts: [
                        ...(p.darts ?? []),
                        {
                          id,
                          pointId: a0.id,
                          t: seg.t,
                          widthMm,
                          lengthMm,
                          side,
                        },
                      ],
                    }))
                    setSelectedDartId(id)
                    setMessage(tr('Dart added.'), 1200)
                  },
                  onCancel: () => setPromptState(null),
                })
              },
              onCancel: () => setPromptState(null),
            })
          }
        }
        return
      }

      setSelectedPointId(null)
      setSelectedPointIds([])
      setSelectedSegment(null)
      setSelectedSegmentIndices([])
      setSelectedNotchId(null)
      setMarquee(null)
    },
    [dartMoveId, piece, activeTool, gradedPiece, isEditingBase, selectedSegment, selectedPointId, setMessage, pushSnapshot, pieces, grading, setPiece, gradedPieces, activePieceIndex, isPieceVisible, measureChainMode, snapToGrid, measureLine, snapRadiusMm, measureChainIds, settings.units, snapGrid, pushSnapshotInternal, layers, annotations, seams, setAnnotations, setActiveTool, constrainedRefPoint, compassState, selectionFilter.notches, selectionFilter.vertices, selectionFilter.segments, selectedPointIds, setPointCurve, convertSegmentToCurve, addPoint]
  )

  const handleSvgPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      let { x, y } = eventToPatternCoords(e)
      lastMousePosRef.current = { x, y }

      if (rectangleDraft) {
        const snapped = applySnap({ x, y }, pieces, {
          maxDistanceMm: snapRadiusMm,
          gridMm: snapToGrid ? snapGrid : undefined,
          enabledKinds: new Set([
            'endpoint',
            'midpoint',
            'intersection',
            'perpendicular',
          ]),
        })
        x = snapped.x
        y = snapped.y
        setSnapIndicator(snapped.snap?.point ?? null)
        setRectangleDraft((prev) => (prev ? { ...prev, to: { x, y } } : null))
        return
      }
      if (lineDraft) {
        setHeadsUpScreenPos({ x: e.clientX, y: e.clientY })
        const snapped = applySnap({ x, y }, pieces, {
          maxDistanceMm: snapRadiusMm,
          gridMm: snapToGrid ? snapGrid : undefined,
          enabledKinds: new Set([
            'endpoint',
            'midpoint',
            'intersection',
            'perpendicular',
          ]),
        })
        x = snapped.x
        y = snapped.y
        setSnapIndicator(snapped.snap?.point ?? null)
        setLineDraft((prev) => (prev ? { ...prev, to: { x, y } } : null))
        return
      }

      if (marquee) {
        setMarquee((m) => (m ? { ...m, b: { x, y } } : m))
        return
      }

      if (
        activeTool === 'measure' &&
        measurePlacingRef.current &&
        measureLine
      ) {
        const snapped = applySnap({ x, y }, pieces, {
          maxDistanceMm: snapRadiusMm,
          gridMm: snapToGrid ? snapGrid : undefined,
          enabledKinds: new Set([
            'endpoint',
            'midpoint',
            'intersection',
            'perpendicular',
          ]),
        })
        setMeasureLine({ a: measureLine.a, b: { x: snapped.x, y: snapped.y } })
        return
      }

      if (grainlineDraft && grainlineDragRef.current && isEditingBase) {
        const snapped = applySnap({ x, y }, pieces, {
          maxDistanceMm: snapRadiusMm,
          gridMm: snapToGrid ? snapGrid : undefined,
          enabledKinds: new Set([
            'endpoint',
            'midpoint',
            'intersection',
            'perpendicular',
          ]),
        })
        const from = grainlineDragRef.current.from
        setGrainlineDraft({ from, to: { x: snapped.x, y: snapped.y } })
        return
      }

      // Hover highlight when not dragging/drafting
      if (!dragging) {
        const pts = gradedPiece.points
        const n = pts.length
        const segCount = gradedPiece.closed ? n : n - 1
        const pointHit =
          selectionFilter.vertices &&
          pts.find((p) => Math.hypot(p.x - x, p.y - y) <= HANDLE_R * 2 * uppRef.current)
        if (pointHit) {
          setHoveredPointId(pointHit.id)
          setHoveredSegmentIndex(null)
          setHoveredNotchId(null)
        } else {
          let notchHit: string | null = null
          let notchBestDist = Infinity
          if (
            selectionFilter.notches &&
            (gradedPiece.notches?.length ?? 0) > 0
          ) {
            const tol = NOTCH_HIT_TOLERANCE * uppRef.current
            for (const notch of gradedPiece.notches ?? []) {
              const i = pts.findIndex((p) => p.id === notch.pointId)
              if (i < 0 || i >= segCount) continue
              const a = pts[i]
              const b = pts[(i + 1) % n]
              const useCurve = !!a.curve?.out && !!b.curve?.in
              const pos =
                useCurve && a.curve && b.curve
                  ? cubicAt(
                      { x: a.x, y: a.y },
                      { x: a.curve.out.x, y: a.curve.out.y },
                      { x: b.curve.in.x, y: b.curve.in.y },
                      { x: b.x, y: b.y },
                      clamp01(notch.t)
                    )
                  : lerpPt(
                      { x: a.x, y: a.y },
                      { x: b.x, y: b.y },
                      clamp01(notch.t)
                    )
              const d = Math.hypot(pos.x - x, pos.y - y)
              if (d < notchBestDist) {
                notchBestDist = d
                notchHit = notch.id
              }
            }
            if (notchHit != null && notchBestDist > tol) notchHit = null
          }
          if (notchHit) {
            setHoveredPointId(null)
            setHoveredSegmentIndex(null)
            setHoveredNotchId(notchHit)
          } else {
            setHoveredPointId(null)
            setHoveredNotchId(null)
            let segIdx: number | null = null
            if (selectionFilter.segments && segCount > 0) {
              const ctm = e.currentTarget.getScreenCTM()
              if (ctm) {
                const click = { x: e.clientX, y: e.clientY }
                const toScreen = (pt: XY) => {
                  const sp = e.currentTarget.createSVGPoint()
                  sp.x = pt.x
                  sp.y = pt.y
                  return sp.matrixTransform(ctm)
                }
                let bestDistSq =
                  SEGMENT_HIT_TOLERANCE_PX * SEGMENT_HIT_TOLERANCE_PX
                for (let i = 0; i < segCount; i++) {
                  const a0 = pts[i]
                  const b0 = pts[(i + 1) % n]
                  const sa = toScreen({ x: a0.x, y: a0.y })
                  const sb = toScreen({ x: b0.x, y: b0.y })
                  const { distSq } = distPointToSegment(
                    click,
                    { x: sa.x, y: sa.y },
                    { x: sb.x, y: sb.y }
                  )
                  if (distSq < bestDistSq) {
                    bestDistSq = distSq
                    segIdx = i
                  }
                }
              }
            }
            setHoveredSegmentIndex(segIdx)
          }
        }
      }

      if (dragging && isEditingBase && dragMultiRef.current) {
        const start = dragMultiRef.current.start
        const rawDx = x - start.x
        const rawDy = y - start.y
        let dx = rawDx
        let dy = rawDy
        if (snapToPoints) {
          const current = { x: start.x + rawDx, y: start.y + rawDy }
          const snapped = applySnap(current, pieces, {
            maxDistanceMm: snapRadiusMm,
            gridMm: snapToGrid ? snapGrid : undefined,
            enabledKinds: new Set([
              'endpoint',
              'midpoint',
              'intersection',
              'perpendicular',
            ]),
            excludePointId: null,
          })
          dx = snapped.x - start.x
          dy = snapped.y - start.y
          setSnapIndicator(snapped.snap?.point ?? null)
        } else {
          if (snapToGrid) {
            const snappedX = Math.round((start.x + rawDx) / snapGrid) * snapGrid
            const snappedY = Math.round((start.y + rawDy) / snapGrid) * snapGrid
            dx = snappedX - start.x
            dy = snappedY - start.y
          }
          setSnapIndicator(null)
        }
        setPiece((p) => ({
          ...p,
          points: p.points.map((pt) => {
            const init = dragMultiRef.current?.initial.get(pt.id)
            if (!init) return pt
            if (!pt.curve || !init.curveIn || !init.curveOut) {
              return { ...pt, x: init.x + dx, y: init.y + dy }
            }
            return {
              ...pt,
              x: init.x + dx,
              y: init.y + dy,
              curve: {
                in: { x: init.curveIn.x + dx, y: init.curveIn.y + dy },
                out: { x: init.curveOut.x + dx, y: init.curveOut.y + dy },
              },
            }
          }),
        }))
        return
      }
      if (snapToGrid) {
        x = Math.round(x / snapGrid) * snapGrid
        y = Math.round(y / snapGrid) * snapGrid
      }
      if (draggingHandle && selectedPointId) {
        const pt = piece.points.find((p) => p.id === selectedPointId)
        if (pt?.curve) {
          let hx = x
          let hy = y
          if (snapToPoints) {
            const snapped = applySnap({ x, y }, pieces, {
              maxDistanceMm: snapRadiusMm,
              gridMm: snapToGrid ? snapGrid : undefined,
              enabledKinds: new Set([
                'endpoint',
                'midpoint',
                'intersection',
                'perpendicular',
              ]),
              excludePointId: null,
            })
            hx = snapped.x
            hy = snapped.y
            setSnapIndicator(snapped.snap?.point ?? null)
          } else {
            setSnapIndicator(null)
          }
          setPointCurve(selectedPointId, {
            in: draggingHandle === 'in' ? { x: hx, y: hy } : pt.curve.in,
            out: draggingHandle === 'out' ? { x: hx, y: hy } : pt.curve.out,
          })
        }
        return
      }
      if (!dragging || !selectedPointId || !isEditingBase) return

      if (snapToPoints) {
        const snapped = applySnap({ x, y }, pieces, {
          maxDistanceMm: snapRadiusMm,
          gridMm: snapToGrid ? snapGrid : undefined,
          enabledKinds: new Set([
            'endpoint',
            'midpoint',
            'intersection',
            'perpendicular',
          ]),
          excludePointId: selectedPointId,
        })
        x = snapped.x
        y = snapped.y
        setSnapIndicator(snapped.snap?.point ?? null)
      } else {
        if (snapToGrid) {
          x = Math.round(x / snapGrid) * snapGrid
          y = Math.round(y / snapGrid) * snapGrid
        }
        setSnapIndicator(null)
      }

      movePoint(selectedPointId, x, y)
    },
    [activeTool, dragging, draggingHandle, gradedPiece.closed, gradedPiece.notches, gradedPiece.points, grainlineDraft, isEditingBase, lineDraft, marquee, measureLine, movePoint, piece.points, pieces, rectangleDraft, selectedPointId, selectionFilter.notches, selectionFilter.segments, selectionFilter.vertices, setPiece, setPointCurve, snapGrid, snapRadiusMm, snapToGrid, snapToPoints]
  )

  const handleSvgPointerUp = useCallback(() => {
    if (rectangleDraft) {
      const { from, to } = rectangleDraft
      const minDist = 2
      if (Math.hypot(to.x - from.x, to.y - from.y) >= minDist) {
        pushSnapshot(pieces, grading)
        const newPiece = createEmptyPiece(`Piece ${pieces.length + 1}`)
        newPiece.points = pointsForRectangle(from.x, from.y, to.x, to.y)
        newPiece.closed = true
        setPieces((prev) => [...prev, newPiece])
        setActivePieceIndex(pieces.length)
        setMessage(tr('Rectangle created.'), 1400)
      } else {
        setMessage(tr('Rectangle cancelled (drag to draw).'), 1200)
      }
      setRectangleDraft(null)
    }
    if (lineDraft) {
      const { from, to } = lineDraft
      const minDist = 2
      if (Math.hypot(to.x - from.x, to.y - from.y) >= minDist) {
        pushSnapshot(pieces, grading)
        const newPiece = createEmptyPiece(suggestedPieceName(pieces.length))
        newPiece.points = pointsForLine(from.x, from.y, to.x, to.y)
        newPiece.closed = false
        setPieces((prev) => [...prev, newPiece])
        setActivePieceIndex(pieces.length)
        setMessage(tr('Line created.'), 1400)
      } else {
        setMessage(tr('Line cancelled (drag to draw).'), 1200)
      }
      setLineDraft(null)
      setHeadsUpScreenPos(null)
    }
    if (grainlineDraft && grainlineDragRef.current && isEditingBase) {
      const line = grainlineDraft
      setGrainlineDraft(null)
      grainlineDragRef.current = null
      if (Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y) >= 1) {
        pushSnapshot(pieces, grading)
        setPiece((p) => ({ ...p, grainLine: line }))
        setMessage(tr('Grainline set.'), 1400)
      } else {
        setMessage(tr('Grainline cancelled.'), 1200)
      }
    }
    const isClick = marquee != null && Math.hypot(marquee.b.x - marquee.a.x, marquee.b.y - marquee.a.y) < 1
    if (isClick && isEditingBase && hoveredSegmentIndex != null && selectionFilter.segments) {
      // A plain click on a (hover-highlighted) edge with the Select tool selects that edge,
      // so its length and seam allowance can be edited in the Piece panel.
      setSelectedPointIds([])
      setSelectedPointId(null)
      setSelectedNotchId(null)
      setSelectedSegment({ index: hoveredSegmentIndex, t: 0.5 })
      setSelectedSegmentIndices([hoveredSegmentIndex])
      setMarquee(null)
    } else if (marquee && isEditingBase) {
      const minX = Math.min(marquee.a.x, marquee.b.x)
      const maxX = Math.max(marquee.a.x, marquee.b.x)
      const minY = Math.min(marquee.a.y, marquee.b.y)
      const maxY = Math.max(marquee.a.y, marquee.b.y)
      const ids = piece.points
        .filter((p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY)
        .map((p) => p.id)
      setSelectedPointIds(ids)
      setSelectedPointId(ids[0] ?? null)
      setSelectedSegment(null)
      setMarquee(null)
    } else {
      setMarquee(null)
    }
    setDragging(false)
    setDraggingHandle(null)
    setSnapIndicator(null)
    dragMultiRef.current = null
  }, [
    grading,
    grainlineDraft,
    hoveredSegmentIndex,
    selectionFilter.segments,
    isEditingBase,
    lineDraft,
    marquee,
    piece.points,
    pieces,
    pushSnapshot,
    rectangleDraft,
    setActivePieceIndex,
    setMessage,
    setPiece,
    setPieces,
  ])

  const handleSvgPointerLeave = useCallback(() => {
    setHoveredPointId(null)
    setHoveredSegmentIndex(null)
    setHoveredNotchId(null)
    handleSvgPointerUp()
  }, [handleSvgPointerUp])

  const commitLineFromHeadsUp = useCallback(
    (value: { length?: number; angle?: number }) => {
      if (!lineDraft || value.length == null) return
      const { from } = lineDraft
      const lengthMm = unitToMm(value.length, settings.units)
      const angleDeg = value.angle ?? 0
      const angleRad = (angleDeg * Math.PI) / 180
      const toPt: XY = {
        x: from.x + lengthMm * Math.cos(angleRad),
        y: from.y + lengthMm * Math.sin(angleRad),
      }
      const minDist = 2
      if (Math.hypot(toPt.x - from.x, toPt.y - from.y) >= minDist) {
        pushSnapshot(pieces, grading)
        const newPiece = createEmptyPiece(suggestedPieceName(pieces.length))
        newPiece.points = pointsForLine(from.x, from.y, toPt.x, toPt.y)
        newPiece.closed = false
        setPieces((prev) => [...prev, newPiece])
        setActivePieceIndex(pieces.length)
        setMessage(tr('Line created (numeric input).'), 1400)
      } else {
        setMessage(tr('Length too short.'), 1200)
      }
      setLineDraft(null)
      setHeadsUpScreenPos(null)
    },
    [
      grading,
      lineDraft,
      pieces,
      pushSnapshot,
      setActivePieceIndex,
      setMessage,
      setPieces,
      settings.units,
    ]
  )

  const setPointGrading = useCallback(
    (sizeName: string, pointId: string, dx: number, dy: number) => {
      if (sizeName === grading.baseSize) return
      pushSnapshot(pieces, grading)
      setGrading((g) => ({
        ...g,
        deltas: {
          ...g.deltas,
          [sizeName]: {
            ...(g.deltas[sizeName] ?? {}),
            [pointId]: { dx, dy },
          },
        },
      }))
    },
    [grading, pieces, pushSnapshot, setGrading]
  )

  const selectedPoint = selectedPointId
    ? (getPointById(piece, selectedPointId) ?? null)
    : null

  // Resolves typed piece.seamAllowance with a fallback to the deprecated seamAllowanceMm/
  // segmentSeamAllowances fields — the same helper PropertiesPanelContent's seam-allowance
  // controls already use for reading, so both editing surfaces agree on one source of truth.
  const effectiveSeamAllowance = useMemo(
    () => getEffectiveSeamAllowance(piece),
    [piece]
  )

  // Points bound to the same grade rule(s) as the selection — they move together at graded sizes.
  // The grading analog of Formula view's canvas dependency highlighting.
  const sharedRulePointIds = useMemo(
    () =>
      new Set(
        selectedPointId ? getPointsSharingRules(grading, selectedPointId) : []
      ),
    [grading, selectedPointId]
  )

  const [selectedDimSeg, setSelectedDimSeg] = useState<number | null>(null)
  const [dimValue, setDimValue] = useState<string>('')
  // Screen position of the length label that was clicked: the edit box opens there.
  const [dimAnchor, setDimAnchor] = useState<XY | null>(null)
  useEffect(() => {
    if (!dimAnchor) return
    const close = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-dim-editor]')) return
      setDimAnchor(null)
      setSelectedDimSeg(null)
    }
    // Next tick, so the click that opened the box doesn't close it.
    const id = window.setTimeout(() => window.addEventListener('pointerdown', close), 0)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('pointerdown', close)
    }
  }, [dimAnchor])

  // Where the active piece's name label sits, so edge measurements can keep clear of it.
  // Darts too: a measurement across the dart legs is hard to read.
  const labelObstacles = useMemo(() => {
    const out: Array<{ minX: number; maxX: number; minY: number; maxY: number }> = []
    const layout = pieceLabelLayout(gradedPiece, grainlineDraft ?? gradedPiece.grainLine ?? null, sizeLabelFor(gradedPiece, grading.baseSize, viewSize), upp)
    if (layout) {
      out.push(layout.box)
      // Notes written on the piece ("CB", "CF fold", "+ BP"), drawn at fs·0.72 from their baseline.
      const afs = layout.fs * 0.72
      for (const a of gradedPiece.pieceAnnotations ?? []) {
        out.push({ minX: a.x - afs * 0.2, maxX: a.x + a.text.length * afs * 0.6 + afs * 0.2, minY: a.y - afs, maxY: a.y + afs * 0.3 })
      }
    }
    // The grainline (with its arrowheads) — a length written across it is hard to read.
    const g = grainlineDraft ?? gradedPiece.grainLine
    if (g) {
      const pad = 6 * upp
      out.push({ minX: Math.min(g.from.x, g.to.x) - pad, maxX: Math.max(g.from.x, g.to.x) + pad, minY: Math.min(g.from.y, g.to.y) - pad, maxY: Math.max(g.from.y, g.to.y) + pad })
    }
    for (const dart of gradedPiece.darts ?? []) {
      const w = dartWedge(gradedPiece, dart)
      if (!w) continue
      const xs = [w.leg1.x, w.leg2.x, w.dartPoint.x]
      const ys = [w.leg1.y, w.leg2.y, w.dartPoint.y]
      out.push({ minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) })
    }
    return out
  }, [gradedPiece, grainlineDraft, grading.baseSize, viewSize, upp])

  const dimensionLabels = useMemo(() => {
    if (!showDimensions) return []
    const pts = gradedPiece.points
    if (pts.length < 2) return []
    const out: Array<{ i: number; x: number; y: number; ax: number; ay: number; bx: number; by: number; nx: number; ny: number; len: number; samples: Array<{ x: number; y: number; nx: number; ny: number }>; label: string }> = []
    const n = pts.length
    const segs = gradedPiece.closed ? n : n - 1
    // Orientation, so labels can sit just inside the piece instead of on top of the line.
    let area2 = 0
    for (let i = 0; i < n; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % n]
      area2 += a.x * b.y - b.x * a.y
    }
    const inward = area2 >= 0 ? 1 : -1
    for (let i = 0; i < segs; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % n]
      // Measured along the edge, as it is sewn: a curve's length, not its chord.
      const flat = flattenPoints([a, b], false, 24)
      let len = 0
      for (let k = 1; k < flat.length; k++) len += Math.hypot(flat[k].x - flat[k - 1].x, flat[k].y - flat[k - 1].y)
      if (len <= 0.0001) continue
      // The label sits by the edge's halfway point, square to the edge there; on a curve the
      // "edge" it slides along is the tangent at that point.
      let acc = 0
      let mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      let tx = b.x - a.x
      let ty = b.y - a.y
      for (let k = 1; k < flat.length; k++) {
        const p0 = flat[k - 1]
        const p1 = flat[k]
        const l = Math.hypot(p1.x - p0.x, p1.y - p0.y)
        if (acc + l >= len / 2 && l > 0) {
          const t = (len / 2 - acc) / l
          mid = { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t }
          tx = p1.x - p0.x
          ty = p1.y - p0.y
          break
        }
        acc += l
      }
      // Spots along the edge itself (by length along it), each with the inward normal there,
      // for the label to try in turn: the middle first.
      const at = (frac: number) => {
        let target = len * frac
        for (let k = 1; k < flat.length; k++) {
          const p0 = flat[k - 1]
          const p1 = flat[k]
          const l = Math.hypot(p1.x - p0.x, p1.y - p0.y)
          if (l > 0 && (target <= l || k === flat.length - 1)) {
            const t = Math.min(1, target / l)
            return { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t, nx: (-(p1.y - p0.y) / l) * inward, ny: ((p1.x - p0.x) / l) * inward }
          }
          target -= l
        }
        return { x: mid.x, y: mid.y, nx: 0, ny: 0 }
      }
      const samples = [0.5, 0.35, 0.65, 0.22, 0.78].map(at)
      const tl = Math.hypot(tx, ty) || 1
      const ux = tx / tl
      const uy = ty / tl
      const half = Math.min(len, Math.hypot(b.x - a.x, b.y - a.y)) / 2
      // y is down: for a positive (clockwise on screen) outline the interior is to the right.
      const nx = -uy * inward
      const ny = ux * inward
      out.push({
        i,
        x: mid.x,
        y: mid.y,
        ax: mid.x - ux * half,
        ay: mid.y - uy * half,
        bx: mid.x + ux * half,
        by: mid.y + uy * half,
        nx,
        ny,
        len,
        samples,
        label: formatLengthMm(len, settings.units, 1),
      })
    }
    return out
  }, [gradedPiece.closed, gradedPiece.points, settings.units, showDimensions])

  useEffect(() => {
    if (selectedDimSeg == null) {
      setDimValue('')
      return
    }
    const pts = gradedPiece.points
    const n = pts.length
    const segs = gradedPiece.closed ? n : n - 1
    if (selectedDimSeg < 0 || selectedDimSeg >= segs) {
      setSelectedDimSeg(null)
      setDimValue('')
      return
    }
    setDimValue(formatLengthForInput(getSegmentLengthMm(gradedPiece, selectedDimSeg), settings.units))
  }, [gradedPiece, gradedPiece.closed, gradedPiece.points, selectedDimSeg, settings.units])

  const applyDim = useCallback(() => {
    if (!isEditingBase) return
    if (selectedDimSeg == null) return
    const nextLen = parseLengthToMm(dimValue, settings.units)
    if (nextLen == null || nextLen <= 0) return
    const n = piece.points.length
    const segs = piece.closed ? n : n - 1
    if (segs <= 0 || selectedDimSeg < 0 || selectedDimSeg >= segs) return
    const curr = getSegmentLengthMm(piece, selectedDimSeg)
    if (curr <= 1e-6) return
    pushSnapshot(pieces, grading)
    setPiece((p) => ({ ...p, points: scaleEdgeFromStart(p.points, p.closed, selectedDimSeg, nextLen / curr) }))
  }, [
    settings.units,
    piece,
    dimValue,
    grading,
    isEditingBase,
    pieces,
    pushSnapshot,
    selectedDimSeg,
    setPiece,
  ])

  const applyBatchLength = useCallback(() => {
    if (!isEditingBase || selectedSegmentIndices.length === 0) return
    const nextLen = parseLengthToMm(batchLengthMm, settings.units)
    if (nextLen == null || nextLen <= 0) return
    const n = piece.points.length
    const segs = piece.closed ? n : n - 1
    if (segs <= 0) return
    // One edge at a time, measuring each on the piece as changed so far (edges can share a point).
    let next: PatternPiece = piece
    let changed = 0
    for (const segIdx of [...selectedSegmentIndices].sort((x, y) => x - y)) {
      if (segIdx < 0 || segIdx >= segs) continue
      const curr = getSegmentLengthMm(next, segIdx)
      if (curr <= 1e-6) continue
      next = { ...next, points: scaleEdgeFromStart(next.points, next.closed, segIdx, nextLen / curr) }
      changed++
    }
    if (changed === 0) return
    pushSnapshot(pieces, grading)
    const pts = next.points
    setPiece((p) => ({ ...p, points: pts }))
    setMessage(tn(changed, 'Set {0} edge to {1}.', 'Set {0} edges to {1}.', formatLengthMm(nextLen, settings.units)), 2000)
  }, [
    settings.units,
    setMessage,
    piece,
    batchLengthMm,
    grading,
    isEditingBase,
    pieces,
    pushSnapshot,
    selectedSegmentIndices,
    setPiece,
  ])

  const rotateSelection = useCallback(
    (angleDeg: number) => {
      if (!isEditingBase) return
      const ids = selectedPointIds.length
        ? selectedPointIds
        : selectedPointId
          ? [selectedPointId]
          : []
      if (ids.length < 2) return
      const idSet = new Set(ids)
      const pts = piece.points.filter((p) => idSet.has(p.id))
      if (pts.length < 2) return
      pushSnapshot(pieces, grading)
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
      const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
      const a = (angleDeg * Math.PI) / 180
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      const rot = (p: XY): XY => {
        const dx = p.x - cx
        const dy = p.y - cy
        return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }
      }
      setPiece((p) => ({
        ...p,
        points: p.points.map((pt) => {
          if (!idSet.has(pt.id)) return pt
          const r = rot({ x: pt.x, y: pt.y })
          const curve = pt.curve
            ? {
                in: rot(pt.curve.in),
                out: rot(pt.curve.out),
              }
            : undefined
          return { ...pt, x: r.x, y: r.y, curve }
        }),
      }))
    },
    [
      grading,
      isEditingBase,
      piece.points,
      pieces,
      pushSnapshot,
      selectedPointId,
      selectedPointIds,
      setPiece,
    ]
  )

  const focusPiece = useCallback(
    (
      pieceId: string,
      options?: { segmentIndex?: number; pointId?: string }
    ) => {
      const idx = pieces.findIndex((p) => p.id === pieceId)
      if (idx < 0) return
      setActivePieceIndex(idx)
      const p = pieces[idx]
      setSelection({
        piece: p,
        selectedPointIds: options?.pointId ? [options.pointId] : [],
        selectedSegmentIndex: options?.segmentIndex ?? null,
        selectedNotchIds: [],
        selectedGrainlinePieceId: null,
        selectedInternalPathId: null,
      })
    },
    [pieces, setActivePieceIndex, setSelection]
  )

  /** setPiece for panels outside the canvas: every committed edit is one undo step. */
  const setPieceUndoable = useCallback(
    (updater: PatternPiece | ((prev: PatternPiece) => PatternPiece)) => {
      pushSnapshot(pieces, grading)
      setPiece(updater)
    },
    [pushSnapshot, pieces, grading, setPiece]
  )

  const updatePiecesAction = useCallback(
    (updater: (prev: PatternPiece[]) => PatternPiece[]) => {
      if (!isEditingBase) return
      pushSnapshot(pieces, grading)
      setPieces((prev) => updater(prev))
    },
    [isEditingBase, pushSnapshot, pieces, grading, setPieces]
  )

  const addPieceAction = useCallback(() => {
    if (!isEditingBase) return
    pushSnapshot(pieces, grading)
    const newPiece = createEmptyPiece(suggestedPieceName(pieces.length))
    setPieces((prev) => [...prev, newPiece])
    setActivePieceIndex(pieces.length)
    setActiveTool('addPoint')
    setMessage(tr('New piece — click on the canvas to place its first point.'), 3500)
  }, [isEditingBase, pushSnapshot, pieces, grading, setPieces, setActivePieceIndex, setActiveTool, setMessage])

  const duplicatePieceAction = useCallback(
    (pieceId: string, opts?: { mirror?: boolean }) => {
      if (!isEditingBase) return
      const idx = pieces.findIndex((p) => p.id === pieceId)
      if (idx < 0) return
      const src = pieces[idx]
      pushSnapshot(pieces, grading)
      let copy = clonePieceWithNewIds(src, {
        name: opts?.mirror ? `${src.name || 'Piece'} (mirrored)` : `${src.name || 'Piece'} copy`,
      })
      if (opts?.mirror) copy = mirrorPiece(copy, 'h')
      // A copy isn't a second armhole or sleeve cap: keep the seam-fit check counting the original only.
      delete copy.namedEdges
      // Place the copy beside the original instead of exactly on top of it.
      const b = getBounds(src)
      const shift = b.maxX - b.minX + 60
      copy = {
        ...copy,
        points: copy.points.map((pt) => ({
          ...pt,
          x: pt.x + shift,
          curve: pt.curve
            ? { in: { ...pt.curve.in, x: pt.curve.in.x + shift }, out: { ...pt.curve.out, x: pt.curve.out.x + shift } }
            : undefined,
        })),
        grainLine: copy.grainLine
          ? {
              from: { ...copy.grainLine.from, x: copy.grainLine.from.x + shift },
              to: { ...copy.grainLine.to, x: copy.grainLine.to.x + shift },
            }
          : copy.grainLine,
        internalPaths: copy.internalPaths?.map((path) => path.map((pt) => ({ ...pt, x: pt.x + shift }))),
        pieceAnnotations: copy.pieceAnnotations?.map((a) => ({ ...a, x: a.x + shift })),
      }
      setPieces((prev) => {
        const next = [...prev]
        next.splice(idx + 1, 0, copy)
        return next
      })
      setActivePieceIndex(idx + 1)
      setMessage(opts?.mirror ? tr('Mirrored copy added.') : tr('Piece duplicated.'), 1800)
    },
    [isEditingBase, pieces, grading, pushSnapshot, setPieces, setActivePieceIndex, setMessage]
  )

  const requestFacing = useCallback(
    (pieceId: string) => {
      const target = pieces.find((p) => p.id === pieceId)
      if (!target) return
      if (!isEditingBase) {
        setMessage(tr('Switch to size {0} to add a facing: it is made on the base size and graded to the others.', grading.baseSize), 4000)
        return
      }
      if (!target.closed || target.points.length < 3) {
        setMessage(tr('Close the outline of this piece first: a facing follows a finished edge.'), 3500)
        return
      }
      setFacingPieceId(pieceId)
    },
    [pieces, isEditingBase, grading.baseSize, setMessage]
  )

  const requestAddPiece = useCallback(() => {
    if (!isEditingBase) {
      setMessage(tr('Switch to size {0} to add pieces.', grading.baseSize), 3000)
      return
    }
    setAddPieceOpen(true)
  }, [isEditingBase, grading.baseSize, setMessage])

  const requestOpening = useCallback(
    (pieceId: string) => {
      if (!isEditingBase) {
        setMessage(tr('Switch to size {0} to change the opening: it is made on the base size and graded to the others.', grading.baseSize), 4000)
        return
      }
      setOpeningPieceId(pieceId)
    },
    [isEditingBase, grading.baseSize, setMessage]
  )

  // Command palette: "Add a piece…", "Make a facing…", "Buttons or zip…" (on the active piece).
  useEffect(() => {
    const onAdd = () => requestAddPiece()
    const onFacing = () => {
      if (!piece?.closed) setMessage(tr('Select a closed piece first, then make a facing for it.'), 3500)
      else requestFacing(piece.id)
    }
    const onOpening = () => {
      if (!piece || openingSegment(piece) == null) setMessage(tr('Select a piece cut on the fold, or with a centre front or back seam.'), 3500)
      else requestOpening(piece.id)
    }
    window.addEventListener('patternsoft-request-add-piece', onAdd)
    window.addEventListener('patternsoft-request-facing', onFacing)
    window.addEventListener('patternsoft-request-opening', onOpening)
    return () => {
      window.removeEventListener('patternsoft-request-add-piece', onAdd)
      window.removeEventListener('patternsoft-request-facing', onFacing)
      window.removeEventListener('patternsoft-request-opening', onOpening)
    }
  }, [piece, requestAddPiece, requestFacing, requestOpening, setMessage])

  const requestRemovePiece = useCallback(
    (pieceId: string) => {
      const idx = pieces.findIndex((p) => p.id === pieceId)
      if (idx < 0 || pieces.length <= 1) {
        setMessage(tr('A pattern needs at least one piece.'), 2500)
        return
      }
      setActivePieceIndex(idx)
      setConfirmAction('remove-piece')
    },
    [pieces, setActivePieceIndex, setMessage]
  )

  const startDartMove = useCallback(
    (dartId: string) => {
      setSelectedDartId(dartId)
      setDartMoveId(dartId)
      setMessage(tr('Move dart: click the outline where the dart should go (Esc to cancel).'), 5000)
    },
    [setMessage]
  )

  const togglePieceVisible = useCallback((pieceId: string) => {
    setHiddenPieceIds((prev) => {
      const next = new Set(prev)
      if (next.has(pieceId)) next.delete(pieceId)
      else next.add(pieceId)
      return next
    })
  }, [])

  useEffect(() => {
    setActions({
      setPiece: setPieceUndoable,
      piece,
      pieces,
      grading,
      moveSelectionBy: nudgePoints,
      rotateSelection,
      focusPiece,
      addPiece: addPieceAction,
      requestAddPiece,
      duplicatePiece: duplicatePieceAction,
      requestFacing,
      requestOpening,
      requestRemovePiece,
      updatePieces: updatePiecesAction,
      hiddenPieceIds,
      togglePieceVisible,
      startDartMove,
    })
    return () => setActions(null)
  }, [
    setActions,
    setPieceUndoable,
    piece,
    pieces,
    grading,
    nudgePoints,
    rotateSelection,
    focusPiece,
    addPieceAction,
    requestAddPiece,
    duplicatePieceAction,
    requestFacing,
    requestOpening,
    requestRemovePiece,
    updatePiecesAction,
    hiddenPieceIds,
    togglePieceVisible,
    startDartMove,
  ])

  const rotateActivePiece = useCallback(
    (angleDeg: number) => {
      if (!isEditingBase) return
      if (!piece || piece.points.length < 2) return
      pushSnapshot(pieces, grading)
      const b = getBounds(piece)
      const cx = (b.minX + b.maxX) / 2
      const cy = (b.minY + b.maxY) / 2
      const a = (angleDeg * Math.PI) / 180
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      const rot = (p: XY): XY => {
        const dx = p.x - cx
        const dy = p.y - cy
        return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }
      }
      setPiece((p) => ({
        ...p,
        points: p.points.map((pt) => {
          const r = rot({ x: pt.x, y: pt.y })
          const curve = pt.curve
            ? { in: rot(pt.curve.in), out: rot(pt.curve.out) }
            : undefined
          return { ...pt, x: r.x, y: r.y, curve }
        }),
        grainLine: p.grainLine
          ? { from: rot(p.grainLine.from), to: rot(p.grainLine.to) }
          : p.grainLine,
      }))
      setMessage(tr('Rotated piece {0}°', angleDeg), 1400)
    },
    [grading, isEditingBase, piece, pieces, pushSnapshot, setMessage, setPiece]
  )

  const flipActivePiece = useCallback(
    (axis: 'h' | 'v') => {
      if (!isEditingBase) return
      if (!piece || piece.points.length < 2) return
      pushSnapshot(pieces, grading)
      setPiece((p) => mirrorPiece(p, axis))
      setMessage(
        axis === 'h'
          ? tr('Flipped piece horizontally.')
          : tr('Flipped piece vertically.'),
        1400
      )
    },
    [grading, isEditingBase, piece, pieces, pushSnapshot, setMessage, setPiece]
  )

  const pieceInspectorBody = (
    <>
      <div className="mb-4 panel-chrome p-3">
        <p className="text-small font-medium mb-2">{tr('Selection filter')}</p>
        <div className="flex flex-wrap gap-3 text-small">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={selectionFilter.vertices}
              onChange={(e) =>
                setSelectionFilter((f) => ({
                  ...f,
                  vertices: e.target.checked,
                }))
              }
              aria-label={tr('Select vertices')}
            />
            {tr('Vertices')}
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={selectionFilter.segments}
              onChange={(e) =>
                setSelectionFilter((f) => ({
                  ...f,
                  segments: e.target.checked,
                }))
              }
              aria-label={tr('Select segments')}
            />
            {tr('Segments')}
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={selectionFilter.notches}
              onChange={(e) =>
                setSelectionFilter((f) => ({ ...f, notches: e.target.checked }))
              }
              aria-label={tr('Select notches')}
            />
            {tr('Notches')}
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={selectionFilter.internal}
              onChange={(e) =>
                setSelectionFilter((f) => ({
                  ...f,
                  internal: e.target.checked,
                }))
              }
              aria-label={tr('Select internal paths')}
            />
            {tr('Internal only')}
          </label>
        </div>
      </div>
      {/*
    In EditorShell mode this list is redundant with InspectorTabs' "Pieces" tab
    (LayersPanelContent), which does the same job (click a piece to select it) —
    shown only in kiosk mode, which has no Inspector at all to provide it.
  */}
      {!inEditorShell && (
        <>
          <h3 className="text-panel-title mb-2">{tr('Pieces')}</h3>
          <ul className="space-y-1 mb-4">
            {pieces.map((p, idx) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setActivePieceIndex(idx)}
                  className="w-full text-left px-2 py-1.5 rounded text-small"
                  style={{
                    background:
                      idx === activePieceIndex
                        ? 'var(--color-accent)'
                        : 'transparent',
                    color:
                      idx === activePieceIndex ? 'white' : 'var(--color-text)',
                  }}
                >
                  {(() => {
                    const layer = getLayer(p.layerId)
                    const layerName = layer?.name ?? 'Default'
                    const hidden = layer ? !layer.visible : false
                    return (
                      <div className="flex flex-col leading-tight">
                        <span className="truncate">{p.name}</span>
                        <span className="text-xs opacity-80 truncate">
                          {(p.group ?? '').trim() ? `${p.group} · ` : ''}
                          {layerName}
                          {hidden ? tr(' (hidden)') : ''}
                        </span>
                      </div>
                    )
                  })()}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="flex flex-wrap gap-1 mb-4 [&>*]:whitespace-nowrap">
        <button
          type="button"
          onClick={() => {
            pushSnapshot(pieces, grading)
            const newPiece = createEmptyPiece(suggestedPieceName(pieces.length))
            setPieces((prev) => [...prev, newPiece])
            setActivePieceIndex(pieces.length)
          }}
          className="btn-secondary px-2 py-1 text-small"
        >
          {tr('New piece')}
        </button>
        <button
          type="button"
          onClick={() => piece && duplicatePieceAction(piece.id)}
          className="btn-secondary px-2 py-1 text-small"
          title={tr('Duplicate active piece')}
        >
          {tr('Duplicate')}
        </button>
        <BlockLibraryControls
          piece={piece}
          pieces={pieces}
          activePieceIndex={activePieceIndex}
          grading={grading}
          blockLibrary={blockLibrary}
          setBlockLibrary={setBlockLibrary}
          pushSnapshot={pushSnapshot}
          setPieces={setPieces}
          setActivePieceIndex={setActivePieceIndex}
          setMessage={setMessage}
          setPromptState={setPromptState}
        />
        {pieces.length > 1 && (
          <button
            type="button"
            onClick={() => setConfirmAction('remove-piece')}
            className="btn-destructive px-2 py-1 text-small"
          >
            {tr('Remove piece')}
          </button>
        )}
      </div>

      <h3 className="text-panel-title mb-2">{tr('Piece order & visibility')}</h3>
      <div className="panel-chrome p-3 mb-4 space-y-2">
        {pieces.map((p, idx) => (
          <div key={p.id} className="flex items-center gap-2">
            <span className="text-small truncate flex-1 min-w-0" title={p.name}>
              {p.name || tr('Piece {0}', idx + 1)}
            </span>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              onClick={() => {
                setHiddenPieceIds((prev) => {
                  const next = new Set(prev)
                  if (next.has(p.id)) next.delete(p.id)
                  else next.add(p.id)
                  return next
                })
              }}
              title={hiddenPieceIds.has(p.id) ? tr('Show piece') : tr('Hide piece')}
            >
              {hiddenPieceIds.has(p.id) ? tr('Show') : tr('Hide')}
            </button>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              disabled={idx === 0}
              onClick={() => {
                if (idx === 0) return
                pushSnapshot(pieces, grading)
                setPieces((prev) => {
                  const next = [...prev]
                  const tmp = next[idx - 1]
                  next[idx - 1] = next[idx]
                  next[idx] = tmp
                  return next
                })
              }}
              title={tr('Move up')}
            >
              ↑
            </button>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              disabled={idx === pieces.length - 1}
              onClick={() => {
                if (idx >= pieces.length - 1) return
                pushSnapshot(pieces, grading)
                setPieces((prev) => {
                  const next = [...prev]
                  const tmp = next[idx + 1]
                  next[idx + 1] = next[idx]
                  next[idx] = tmp
                  return next
                })
              }}
              title={tr('Move down')}
            >
              ↓
            </button>
          </div>
        ))}
      </div>
      <h3 className="text-panel-title mb-2">{tr('Layers')}</h3>
      <div className="panel-chrome p-3 mb-4 space-y-2">
        {(layers.length
          ? layers
          : [
              {
                id: 'layer-default',
                name: 'Default',
                visible: true,
                locked: false,
              },
            ]
        ).map((l, idx) => (
          <div key={l.id} className="flex items-center gap-1 [&>button]:shrink-0">
            <input
              type="text"
              value={l.name}
              onChange={(e) => {
                const name = e.target.value
                pushSnapshot(pieces, grading)
                setLayers((prev) =>
                  prev.map((x) => (x.id === l.id ? { ...x, name } : x))
                )
              }}
              className="input-base flex-1 min-w-0 px-2 py-1.5 text-small"
              aria-label={tr('Layer name {0}', idx + 1)}
            />
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              onClick={() => {
                pushSnapshot(pieces, grading)
                setLayers((prev) =>
                  prev.map((x) =>
                    x.id === l.id ? { ...x, visible: !x.visible } : x
                  )
                )
              }}
              title={l.visible ? tr('Hide layer') : tr('Show layer')}
            >
              {l.visible ? tr('Hide') : tr('Show')}
            </button>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              onClick={() => {
                pushSnapshot(pieces, grading)
                setLayers((prev) =>
                  prev.map((x) =>
                    x.id === l.id ? { ...x, locked: !x.locked } : x
                  )
                )
              }}
              title={l.locked ? tr('Unlock layer') : tr('Lock layer')}
            >
              {l.locked ? tr('Unlock') : tr('Lock')}
            </button>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              disabled={idx === 0}
              onClick={() => {
                if (idx === 0) return
                pushSnapshot(pieces, grading)
                setLayers((prev) => {
                  const next = [...prev]
                  const tmp = next[idx - 1]
                  next[idx - 1] = next[idx]
                  next[idx] = tmp
                  return next
                })
              }}
              title={tr('Move up')}
            >
              ↑
            </button>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              disabled={idx === layers.length - 1}
              onClick={() => {
                if (idx >= layers.length - 1) return
                pushSnapshot(pieces, grading)
                setLayers((prev) => {
                  const next = [...prev]
                  const tmp = next[idx + 1]
                  next[idx + 1] = next[idx]
                  next[idx] = tmp
                  return next
                })
              }}
              title={tr('Move down')}
            >
              ↓
            </button>
            <button
              type="button"
              className="btn-destructive px-2 py-1 text-small"
              disabled={l.id === 'layer-default'}
              onClick={() => {
                if (l.id === 'layer-default') return
                pushSnapshot(pieces, grading)
                setPieces((prev) =>
                  prev.map((p) =>
                    p.layerId === l.id ? { ...p, layerId: 'layer-default' } : p
                  )
                )
                setLayers((prev) => prev.filter((x) => x.id !== l.id))
              }}
              title={tr('Remove layer')}
            >
              ×
            </button>
          </div>
        ))}
        <div
          className="flex items-center justify-between gap-2 pt-2 border-t"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small whitespace-nowrap"
            onClick={() => {
              const id = `layer-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
              pushSnapshot(pieces, grading)
              setLayers((prev) => [
                ...prev,
                {
                  id,
                  name: `Layer ${prev.length + 1}`,
                  visible: true,
                  locked: false,
                },
              ])
            }}
          >
            {tr('Add layer')}
          </button>
          <span
            className="text-xs"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Hidden layers are excluded from export/print.')}
          </span>
        </div>
      </div>

      <div className="panel-chrome p-3 mb-4 space-y-2">
        <label className="block text-small">
          <span
            className="block mb-1"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Piece name')}
          </span>
          <input
            type="text"
            value={piece.name ?? ''}
            onChange={(e) => setPiece((p) => ({ ...p, name: e.target.value }))}
            className="input-base w-full px-2 py-1.5 text-small"
            placeholder={tr('e.g. Front')}
            aria-label={tr('Piece name')}
          />
        </label>
        <label className="block text-small">
          <span
            className="block mb-1"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Group')}
          </span>
          <input
            type="text"
            value={piece.group ?? ''}
            onChange={(e) => setPiece((p) => ({ ...p, group: e.target.value }))}
            className="input-base w-full px-2 py-1.5 text-small"
            placeholder={tr('e.g. Bodice')}
            aria-label={tr('Piece group')}
          />
        </label>
        <label className="block text-small">
          <span
            className="block mb-1"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Layer')}
          </span>
          <select
            value={piece.layerId ?? 'layer-default'}
            onChange={(e) => {
              const id = e.target.value
              pushSnapshot(pieces, grading)
              setPiece((p) => ({ ...p, layerId: id }))
            }}
            className="input-base w-full px-2 py-1.5 text-small"
            aria-label={tr('Piece layer')}
          >
            {layers.map((l) => (
              <option key={l.id} value={l.id}>
                {tName(l.name)}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {tr('Groups help organize multi-piece patterns (shown in the piece list and exports).')}
        </p>
        <PieceTransformControls
          isEditingBase={isEditingBase}
          onRotate={rotateActivePiece}
          onFlip={flipActivePiece}
        />
        {isEditingBase && piece.points.length > 0 && (
          <div
            className="mt-3 pt-3 border-t flex flex-wrap items-center gap-2"
            style={{ borderColor: 'var(--color-border-subtle)' }}
          >
            <span
              className="text-small"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {tr('Stretch reduction')}
            </span>
            <select
              className="input-base px-2 py-1 text-small"
              value={stretchAxis}
              onChange={(e) => setStretchAxis(e.target.value as 'H' | 'V')}
              aria-label={tr('Axis')}
            >
              <option value="H">{tr('Horizontal')}</option>
              <option value="V">{tr('Vertical')}</option>
            </select>
            <input
              type="number"
              min={0.01}
              max={1}
              step={0.05}
              value={stretchFactor}
              onChange={(e) => setStretchFactor(e.target.value)}
              className="input-base w-16 px-2 py-1 text-small font-mono"
              aria-label={tr('Scale factor (e.g. 0.95 = 5% reduction)')}
            />
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              onClick={() => {
                const f = Number(stretchFactor)
                if (!Number.isFinite(f) || f <= 0 || f > 1) return
                pushSnapshot(pieces, grading)
                setPiece((p) => scalePieceAlongAxis(p, stretchAxis, f))
                setMessage(
                  tr('{0} stretch {1}% applied.', stretchAxis === 'H' ? 'Horizontal' : 'Vertical', ((1 - f) * 100).toFixed(0)),
                  2000
                )
              }}
            >
              {tr('Apply')}
            </button>
          </div>
        )}
        {piece.points.length >= 2 && (
          <label className="flex items-center gap-2 mt-3 text-small cursor-pointer">
            <input
              type="checkbox"
              checked={piece.closed}
              onChange={(e) => {
                pushSnapshot(pieces, grading)
                setPiece((p) => ({ ...p, closed: e.target.checked }))
                setMessage(
                  e.target.checked ? tr('Path closed.') : tr('Path opened.'),
                  1200
                )
              }}
              className="rounded"
              aria-label={tr('Close path')}
            />
            <span style={{ color: 'var(--color-text-muted)' }}>{tr('Close path')}</span>
          </label>
        )}
      </div>
      <MaterialPanel
        piece={piece}
        setPiece={setPiece}
        fabrics={fabrics}
        fabricsError={fabricsError}
      />
      <h3 className="text-panel-title mb-2">{tr('Properties')}</h3>
      <div className="mb-4 panel-chrome p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-small font-medium">{tr('Annotations')}</p>
          <span
            className="text-xs"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {annotations.length}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-secondary px-2 py-1 text-small"
            onClick={() => setActiveTool('annotate')}
            title={tr('Annotate (T)')}
          >
            {tr('Add text…')}
          </button>
          <button
            type="button"
            className="text-xs hover:underline"
            style={{ color: 'var(--color-error)' }}
            disabled={annotations.length === 0}
            onClick={() => {
              pushSnapshotInternal(pieces, {
                grading,
                layers,
                annotations,
                seams,
              })
              setAnnotations([])
              setMessage(tr('Annotations cleared.'), 1400)
            }}
          >
            {tr('Clear')}
          </button>
        </div>
        {annotations.length > 0 && (
          <ul className="mt-2 space-y-1">
            {annotations.slice(0, 8).map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-2"
              >
                <span
                  className="text-xs truncate"
                  title={a.kind === 'text' ? a.text : (a.text ?? tr('Arrow'))}
                >
                  {a.kind === 'text' ? a.text : (a.text ?? tr('Arrow'))}
                </span>
                <button
                  type="button"
                  className="text-xs hover:underline"
                  style={{ color: 'var(--color-error)' }}
                  onClick={() => {
                    pushSnapshotInternal(pieces, {
                      grading,
                      layers,
                      annotations,
                      seams,
                    })
                    setAnnotations((prev) => prev.filter((x) => x.id !== a.id))
                  }}
                >
                  {tr('Remove')}
                </button>
              </li>
            ))}
          </ul>
        )}
        {annotations.length > 8 && (
          <p
            className="text-xs mt-2"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Showing first 8.')}
          </p>
        )}
      </div>
      <div className="mb-4 panel-chrome p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-small font-medium">{tr('Seams (experimental)')}</p>
          <span
            className="text-xs"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {seams.length}
          </span>
        </div>
        <p
          className="text-xs mb-2"
          style={{ color: 'var(--color-text-muted)' }}
        >
          {tr('Define segment-to-segment “stitches” between pieces, then preview in 3D.')}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-secondary px-2 py-1 text-small"
            disabled={!selectedSegment}
            onClick={() => {
              if (!selectedSegment) return
              setSeamDraft({
                pieceId: piece.id,
                segmentIndex: selectedSegment.index,
              })
              setMessage(
                tr('Seam started. Switch piece/segment, then click Complete.'),
                2200
              )
            }}
            title={tr('Start seam from selected segment')}
          >
            {tr('Start')}
          </button>
          <button
            type="button"
            className="btn-secondary px-2 py-1 text-small"
            disabled={!seamDraft || !selectedSegment}
            onClick={() => {
              if (!seamDraft || !selectedSegment) return
              const b = {
                pieceId: piece.id,
                segmentIndex: selectedSegment.index,
              }
              if (
                seamDraft.pieceId === b.pieceId &&
                seamDraft.segmentIndex === b.segmentIndex
              )
                return
              pushSnapshotInternal(pieces, {
                grading,
                layers,
                annotations,
                seams,
              })
              setSeams((prev) => [
                ...prev,
                { id: createSeamId(), a: seamDraft, b, reversed: seamReversed },
              ])
              setSeamDraft(null)
              setMessage(tr('Seam added.'), 1600)
            }}
            title={tr('Complete seam to selected segment')}
          >
            {tr('Complete')}
          </button>
          <label className="flex items-center gap-2 text-small">
            <input
              type="checkbox"
              checked={seamReversed}
              onChange={(e) => setSeamReversed(e.target.checked)}
              aria-label={tr('Reverse seam direction')}
            />
            {tr('Reverse')}
          </label>
          <button
            type="button"
            className="text-xs hover:underline"
            style={{ color: 'var(--color-error)' }}
            disabled={!seamDraft}
            onClick={() => setSeamDraft(null)}
          >
            {tr('Cancel')}
          </button>
        </div>
        {seamDraft && (
          <p
            className="text-xs mt-2"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Draft: {0} seg {1}', seamDraft.pieceId, seamDraft.segmentIndex)}
          </p>
        )}
        {seams.length > 0 && (
          <ul className="mt-2 space-y-1">
            {seams.slice(0, 8).map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-2"
              >
                <span
                  className="text-xs truncate"
                  title={`${s.a.pieceId}:${s.a.segmentIndex} ↔ ${s.b.pieceId}:${s.b.segmentIndex}`}
                >
                  {s.a.segmentIndex} ↔ {s.b.segmentIndex}{' '}
                  {s.reversed ? tr('(rev)') : ''}
                </span>
                <button
                  type="button"
                  className="text-xs hover:underline"
                  style={{ color: 'var(--color-error)' }}
                  onClick={() => {
                    pushSnapshotInternal(pieces, {
                      grading,
                      layers,
                      annotations,
                      seams,
                    })
                    setSeams((prev) => prev.filter((x) => x.id !== s.id))
                    if (
                      seamDraft?.pieceId === s.a.pieceId &&
                      seamDraft.segmentIndex === s.a.segmentIndex
                    ) {
                      setSeamDraft(null)
                    }
                  }}
                >
                  {tr('Remove')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mb-4 panel-chrome p-3">
        <p className="text-small font-medium mb-2">{tr('Construction')}</p>
        <div className="flex items-center gap-2">
          <label className="text-small flex-1">
            <span
              className="block mb-1"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {tr('Seam allowance')}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={effectiveSeamAllowance.defaultMm > 0}
                onChange={(e) => {
                  pushSnapshot(pieces, grading)
                  const next = e.target.checked
                    ? Math.max(10, effectiveSeamAllowance.defaultMm || 10)
                    : 0
                  setPiece((p) => ({
                    ...p,
                    seamAllowance: p.seamAllowance
                      ? { ...p.seamAllowance, defaultMm: next }
                      : { defaultMm: next },
                  }))
                }}
                aria-label={tr('Enable seam allowance')}
              />
              <LengthInput
                valueMm={Math.max(0, effectiveSeamAllowance.defaultMm)}
                units={settings.units}
                width={96}
                disabled={!(effectiveSeamAllowance.defaultMm > 0)}
                ariaLabel={tr('Seam allowance for the whole piece')}
                onCommit={(v) => {
                  pushSnapshot(pieces, grading)
                  setPiece((p) => ({
                    ...p,
                    seamAllowance: p.seamAllowance
                      ? { ...p.seamAllowance, defaultMm: Math.min(200, v) }
                      : { defaultMm: Math.min(200, v) },
                  }))
                }}
              />
            </div>
          </label>
        </div>
        <p
          className="text-xs mt-2"
          style={{ color: 'var(--color-text-muted)' }}
        >
          {tr('The dashed outline is the cutting line; the solid line is where you sew.')}
        </p>
        <div
          className="mt-3 border-t pt-3"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <label className="flex items-center gap-2 text-small">
            <input
              type="checkbox"
              checked={Boolean(piece.grainLineLocked)}
              onChange={(e) => {
                pushSnapshot(pieces, grading)
                setPiece((p) => ({ ...p, grainLineLocked: e.target.checked }))
              }}
              aria-label={tr('Lock grainline')}
            />
            {tr('Lock grainline')}
          </label>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              onClick={() => {
                pushSnapshot(pieces, grading)
                setPiece((p) => ({ ...p, grainLine: null }))
                setGrainlineDraft(null)
                grainlineDragRef.current = null
                setMessage(tr('Grainline cleared.'), 1500)
              }}
              disabled={!piece.grainLine && !grainlineDraft}
            >
              {tr('Clear grainline')}
            </button>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              onClick={() => setActiveTool('grainline')}
              title={tr('Grainline (G)')}
            >
              {tr('Set grainline')}
            </button>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              onClick={() => setActiveTool('notch')}
              title={tr('Notch (N)')}
            >
              {tr('Add notch')}
            </button>
          </div>
          <div className="flex items-center justify-between mt-2">
            <span
              className="text-xs"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {tr('Notches: {0}', (piece.notches ?? []).length)}
            </span>
            <button
              type="button"
              className="text-xs hover:underline"
              style={{ color: 'var(--color-error)' }}
              disabled={!selectedNotchId}
              onClick={() => {
                if (!selectedNotchId) return
                pushSnapshot(pieces, grading)
                setPiece((p) => ({
                  ...p,
                  notches: (p.notches ?? []).filter(
                    (n) => n.id !== selectedNotchId
                  ),
                }))
                setSelectedNotchId(null)
                setMessage(tr('Notch removed.'), 1200)
              }}
            >
              {tr('Remove selected notch')}
            </button>
          </div>
          <div className="flex items-center justify-between mt-2">
            <span
              className="text-xs"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {tr('Darts: {0}', (piece.darts ?? []).length)}
            </span>
            <button
              type="button"
              className="text-xs hover:underline"
              disabled={!selectedDartId}
              onClick={() => {
                if (!selectedDartId) return
                setDartMoveId(selectedDartId)
                setMessage(tr('Move dart: click the outline where the dart should go.'), 4000)
              }}
            >
              {dartMoveId ? tr('Click the outline…') : tr('Move dart…')}
            </button>
            <button
              type="button"
              className="text-xs hover:underline"
              style={{ color: 'var(--color-error)' }}
              disabled={!selectedDartId}
              onClick={() => {
                if (!selectedDartId) return
                pushSnapshot(pieces, grading)
                setPiece((p) => ({
                  ...p,
                  darts: (p.darts ?? []).filter((d) => d.id !== selectedDartId),
                }))
                setSelectedDartId(null)
                setDartMoveId(null)
                setMessage(tr('Dart removed.'), 1200)
              }}
            >
              {tr('Remove selected dart')}
            </button>
          </div>
          {selectedSegment != null && (
            <>
              <div
                className="mt-3 pt-3 border-t flex flex-wrap items-center gap-2"
                style={{ borderColor: 'var(--color-border-subtle)' }}
              >
                <span
                  className="text-small"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {tr('Seam allowance (this edge)')}
                </span>
                <LengthInput
                  valueMm={effectiveSeamAllowance.perSegment[selectedSegment.index] ?? effectiveSeamAllowance.defaultMm}
                  units={settings.units}
                  ariaLabel={tr('Seam allowance for this edge')}
                  width={96}
                  onCommit={(v) => {
                    pushSnapshot(pieces, grading)
                    setPiece((p) => {
                      const base = p.seamAllowance ?? { defaultMm: effectiveSeamAllowance.defaultMm }
                      return { ...p, seamAllowance: { ...base, perSegment: { ...(base.perSegment ?? {}), [selectedSegment.index]: v } } }
                    })
                  }}
                />
                {effectiveSeamAllowance.perSegment[selectedSegment.index] != null && (
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-small"
                    title={tr("Use the piece's seam allowance on this edge again")}
                    onClick={() => {
                      pushSnapshot(pieces, grading)
                      setPiece((p) => {
                        const base = p.seamAllowance ?? { defaultMm: effectiveSeamAllowance.defaultMm }
                        const perSegment = { ...(base.perSegment ?? {}) }
                        delete perSegment[selectedSegment.index]
                        return { ...p, seamAllowance: { ...base, perSegment } }
                      })
                    }}
                  >
                    {tr('Same as piece')}
                  </button>
                )}
              </div>
              <div
                className="mt-3 pt-3 border-t flex flex-wrap items-center gap-2"
                style={{ borderColor: 'var(--color-border-subtle)' }}
              >
                <span
                  className="text-small"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {tr('Add notch at distance')}
                </span>
                <input
                  inputMode="decimal"
                  value={notchAtDistanceMm}
                  onChange={(e) => setNotchAtDistanceMm(e.target.value)}
                  className="input-base w-20 px-2 py-1 text-small font-mono"
                  placeholder={settings.units}
                  aria-label={tr('Distance along the edge ({0})', settings.units)}
                />
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small"
                  onClick={() => {
                    const mm = parseLengthToMm(notchAtDistanceMm, settings.units)
                    if (
                      mm == null ||
                      mm < 0 ||
                      selectedSegment == null
                    )
                      return
                    const t = arcLengthToT(piece, selectedSegment.index, mm)
                    const a0 = piece.points[selectedSegment.index]
                    const id = `notch-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
                    pushSnapshot(pieces, grading)
                    setPiece((p) => ({
                      ...p,
                      notches: [
                        ...(p.notches ?? []),
                        {
                          id,
                          pointId: a0.id,
                          t,
                          side: 'left',
                          type: 'v',
                          depthMm: 5,
                        },
                      ],
                    }))
                    setNotchAtDistanceMm('')
                    setMessage(tr('Notch added.'), 1200)
                  }}
                >
                  {tr('Add')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {activeTool === 'measure' && (
        <div className="mb-4 panel-chrome p-3">
          <p className="text-small font-medium mb-2">{tr('Measure')}</p>
          <label className="flex items-center gap-2 text-small mb-2">
            <input
              type="checkbox"
              checked={measureChainMode}
              onChange={(e) => {
                setMeasureChainMode(e.target.checked)
                if (!e.target.checked) setMeasureChainIds([])
              }}
              aria-label={tr('Chain measure mode')}
            />
            {tr('Chain (click points along path for seam length)')}
          </label>
          {measureChainMode && measureChainIds.length >= 2 && (
            <div className="flex items-center gap-2">
              <span className="text-small font-mono">
                {tr('Seam length: {0}', formatLengthMm(pathLengthThroughPointIds(gradedPiece, measureChainIds), settings.units))}
              </span>
              <button
                type="button"
                className="btn-secondary px-2 py-1 text-small"
                onClick={() => setMeasureChainIds([])}
              >
                {tr('Clear chain')}
              </button>
            </div>
          )}
        </div>
      )}
      {selectedSegmentIndices.length === 2 &&
        isEditingBase &&
        gradedPiece &&
        (() => {
          const [i, j] = selectedSegmentIndices
          const lenA = getSegmentLengthMm(gradedPiece, i)
          const lenB = getSegmentLengthMm(gradedPiece, j)
          const diff = Math.abs(lenA - lenB)
          return (
            <div className="mb-4 panel-chrome p-3">
              <p className="text-small font-medium mb-2">
                {tr('Curve length comparison')}
              </p>
              <p className="text-xs font-mono mb-1">
                {tr('Edge {0}: {1}', i + 1, formatLengthMm(lenA, settings.units))}
              </p>
              <p className="text-xs font-mono mb-1">
                {tr('Edge {0}: {1}', j + 1, formatLengthMm(lenB, settings.units))}
              </p>
              <p
                className="text-xs font-mono"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {tr('Difference: {0}', formatLengthMm(diff, settings.units))}
              </p>
            </div>
          )
        })()}
      {selectedSegmentIndices.length >= 1 && isEditingBase && (
        <div className="mb-4 panel-chrome p-3">
          <p className="text-small font-medium mb-2">{tr('Batch adjust')}</p>
          <p
            className="text-xs mb-2"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tn(selectedSegmentIndices.length, '{0} segment selected (Shift+click to add/remove).', '{0} segments selected (Shift+click to add/remove).')}
          </p>
          <div className="flex items-center gap-2">
            <input
              inputMode="decimal"
              value={batchLengthMm}
              onChange={(e) => setBatchLengthMm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyBatchLength()
              }}
              className="input-base w-24 px-2 py-1 text-small font-mono"
              aria-label={tr('Target length ({0})', settings.units)}
            />
            <span
              className="text-small"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {settings.units}
            </span>
            <button
              type="button"
              className="btn-primary px-3 py-1.5 text-small"
              onClick={applyBatchLength}
            >
              {tr('Set all to length')}
            </button>
          </div>
        </div>
      )}
      {selectedPoint && (
        <div className="mb-3">
          <p
            className="text-small mb-1"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Point {0}…', selectedPoint.id.slice(0, 8))}
          </p>
          {selectedPoint.curve ? (
            <button
              type="button"
              onClick={() => {
                pushSnapshot(pieces, grading)
                setPointCurve(selectedPoint.id, undefined)
              }}
              className="btn-secondary px-2 py-1 text-small"
            >
              {tr('Straighten')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                pushSnapshot(pieces, grading)
                setPointCurve(selectedPoint.id, {
                  in: { x: selectedPoint.x, y: selectedPoint.y },
                  out: { x: selectedPoint.x, y: selectedPoint.y },
                })
              }}
              className="btn-secondary px-2 py-1 text-small"
            >
              {tr('Add curve')}
            </button>
          )}
        </div>
      )}
      <h3 className="text-panel-title mb-2">{tr('Grading')}</h3>
      <p
        className="text-small mb-2"
        style={{ color: 'var(--color-text-muted)' }}
      >
        {tr('Base size: {0}. Select a point and set dx/dy for other sizes.', grading.baseSize)}
      </p>
      {grading.sizes.length >= 2 && (
        <div className="panel-chrome p-3 mb-3">
          <h4 className="text-small font-medium mb-2">
            {tr('Interpolate between sizes')}
          </h4>
          <p
            className="text-xs mb-2"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Blend two graded sizes and apply to base piece. t=0 → size A, t=1 → size B.')}
          </p>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <select
              className="input-base px-2 py-1.5 text-small"
              value={blendSizeA}
              onChange={(e) => setBlendSizeA(e.target.value)}
              aria-label={tr('Size A')}
            >
              <option value="">{tr('Size A')}</option>
              {grading.sizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              className="input-base px-2 py-1.5 text-small"
              value={blendSizeB}
              onChange={(e) => setBlendSizeB(e.target.value)}
              aria-label={tr('Size B')}
            >
              <option value="">{tr('Size B')}</option>
              {grading.sizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-small">
              <span style={{ color: 'var(--color-text-muted)' }}>t</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={blendT}
                onChange={(e) => setBlendT(Number(e.target.value))}
                className="w-20"
              />
              <span className="font-mono w-8">{decimal(blendT.toFixed(2))}</span>
            </label>
          </div>
          <button
            type="button"
            className="btn-secondary px-3 py-1.5 text-small"
            disabled={!blendSizeA || !blendSizeB || blendSizeA === blendSizeB}
            onClick={() => {
              if (!blendSizeA || !blendSizeB || blendSizeA === blendSizeB)
                return
              const pa = applyGradingToPiece(piece, grading, blendSizeA)
              const pb = applyGradingToPiece(piece, grading, blendSizeB)
              const blended = blendPieces(pa, pb, blendT)
              pushSnapshot(pieces, grading)
              setPiece((p) => ({ ...p, points: blended.points }))
              setMessage(tr('Blend applied to base piece.'), 2000)
            }}
          >
            {tr('Apply blend to base')}
          </button>
        </div>
      )}
      {selectedPoint && (
        <div className="space-y-2">
          <p className="text-small font-medium">
            {tr('Point {0}…', selectedPoint.id.slice(0, 8))}
          </p>
          {grading.sizes
            .filter((s) => s !== grading.baseSize)
            .map((sizeName) => {
              const d = grading.deltas[sizeName]?.[selectedPoint.id] ?? {
                dx: 0,
                dy: 0,
              }
              const rule = computeBoundRulesDeltaMm(
                grading,
                selectedPoint.id,
                sizeName
              )
              const total = { dx: rule.dx + d.dx, dy: rule.dy + d.dy }
              const breakdown = computePointGradingBreakdown(
                grading,
                selectedPoint.id,
                sizeName
              )
              return (
                <div key={sizeName} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 text-small">
                    <span className="w-6">{sizeName}</span>
                    <input
                      type="number"
                      placeholder={tr('dx')}
                      value={d.dx}
                      onChange={(e) =>
                        setPointGrading(
                          sizeName,
                          selectedPoint.id,
                          Number(e.target.value) || 0,
                          d.dy
                        )
                      }
                      className="input-base w-14 px-2 py-1 text-small font-mono"
                      title={tr('Manual dx ({0})', settings.units)}
                    />
                    <input
                      type="number"
                      placeholder={tr('dy')}
                      value={d.dy}
                      onChange={(e) =>
                        setPointGrading(
                          sizeName,
                          selectedPoint.id,
                          d.dx,
                          Number(e.target.value) || 0
                        )
                      }
                      className="input-base w-14 px-2 py-1 text-small font-mono"
                      title={tr('Manual dy (mm)')}
                    />
                    <span
                      className="text-xs font-mono"
                      style={{ color: 'var(--color-text-muted)' }}
                      title={tr('Rules + manual')}
                    >
                      = {xy(total.dx, total.dy)}
                    </span>
                  </div>
                  {breakdown.ruleContributions.length > 0 && (
                    <div
                      className="pl-6 space-y-0.5"
                      title={tr('Which grade rule contributed what, before the manual override is added')}
                    >
                      {breakdown.ruleContributions.map((c) => (
                        <div
                          key={c.ruleId}
                          className="text-xs font-mono pl-2"
                          style={{
                            borderLeft: '2px solid var(--color-computed)',
                            color: 'var(--color-text-muted)',
                          }}
                        >
                          {c.ruleName}:{' '}
                          <span style={{ color: 'var(--color-computed)' }}>
                            {xy(c.dx, c.dy)}
                          </span>
                        </div>
                      ))}
                      {breakdown.ruleContributions.length > 1 && (
                        <div
                          className="text-xs font-mono pl-2"
                          style={{ color: 'var(--color-text-muted)' }}
                        >
                          {tr('= rules:')}{' '}
                          <span style={{ color: 'var(--color-computed)' }}>
                            {xy(breakdown.ruleDx, breakdown.ruleDy)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
        </div>
      )}

      <div
        className="mt-4 border-t pt-3"
        style={{ borderColor: 'var(--color-border-subtle)' }}
      >
        <h4 className="text-small font-medium mb-2">{tr('Grade table')}</h4>
        <GradeTable
          piece={piece}
          grading={grading}
          onSetPointGrading={setPointGrading}
          units={settings.units}
        />
      </div>
      <div
        className="mt-4 border-t pt-3"
        style={{ borderColor: 'var(--color-border-subtle)' }}
      >
        <h4 className="text-small font-medium mb-2">{tr('Grade rules')}</h4>
        <p
          className="text-xs mb-2"
          style={{ color: 'var(--color-text-muted)' }}
        >
          {tr('Rules compute dx/dy per size step. Variables:')}{' '}
          <span className="font-mono">{tr('step')}</span>,{' '}
          <span className="font-mono">absStep</span>,{' '}
          <span className="font-mono">{tr('sign')}</span>.
        </p>
        <div className="flex items-center gap-2 mb-2">
          <button
            type="button"
            className="btn-secondary px-2 py-1 text-small"
            disabled={(grading.rules ?? []).length === 0}
            title={tr('Save these grade rules to a standalone file others can import')}
            onClick={() => {
              const json = serializeGradeRules(
                grading.rules ?? [],
                tr('{0} grade rules', tName(piece?.name || '') || tr('Pattern'))
              )
              const blob = new Blob([json], { type: 'application/json' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = 'grade-rules.json'
              a.click()
              URL.revokeObjectURL(url)
              setMessage(tr('Exported grade rules.'), 1800)
            }}
          >
            {tr('Export rules')}
          </button>
          <label
            className="btn-secondary px-2 py-1 text-small cursor-pointer"
            title={tr('Import grade rules from a file (added alongside existing rules, not bound to any point yet)')}
          >
            {tr('Import rules')}
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label={tr('Import grade rules')}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => {
                  try {
                    const lib = parseGradeRuleLibrary(
                      String(reader.result ?? '')
                    )
                    pushSnapshot(pieces, grading)
                    setGrading((g) => ({
                      ...g,
                      rules: [
                        ...(g.rules ?? []),
                        ...lib.rules.map((r) => ({
                          ...r,
                          id: createGradeRuleId(),
                        })),
                      ],
                    }))
                    setMessage(
                      tn(lib.rules.length, 'Imported {0} grade rule.', 'Imported {0} grade rules.'),
                      2200
                    )
                  } catch (err) {
                    setMessage(
                      err instanceof Error
                        ? err.message
                        : tr('Failed to import grade rules.'),
                      3000
                    )
                  }
                }
                reader.readAsText(file)
                e.target.value = ''
              }}
            />
          </label>
        </div>

        {(grading.rules ?? []).length === 0 ? (
          <div
            className="text-small"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('No rules yet.')}
          </div>
        ) : (
          <ul className="space-y-2 mb-3">
            {(grading.rules ?? []).map((r) => (
              <li key={r.id} className="panel-chrome p-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-small font-medium truncate">
                      {r.name}
                    </div>
                    <div
                      className="text-xs font-mono"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      {tr('dx:')}{' '}{r.dxExpr || '0'}{' '}{tr('· dy:')}{' '}{r.dyExpr || '0'}
                      {r.stepThreshold != null &&
                      ((r.dxExprAbove ?? '').trim() ||
                        (r.dyExprAbove ?? '').trim()) ? (
                        <span
                          className="block mt-0.5"
                          style={{ color: 'var(--color-accent)' }}
                        >
                          {tr('+ above step {0}', r.stepThreshold)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-xs hover:underline"
                    style={{ color: 'var(--color-error)' }}
                    onClick={() => {
                      pushSnapshot(pieces, grading)
                      setGrading((g) => {
                        const nextRules = (g.rules ?? []).filter(
                          (x) => x.id !== r.id
                        )
                        const nextBindings: Record<string, string[]> = {}
                        for (const [pid, ids] of Object.entries(
                          g.bindings ?? {}
                        )) {
                          const filtered = (ids ?? []).filter(
                            (id) => id !== r.id
                          )
                          if (filtered.length) nextBindings[pid] = filtered
                        }
                        const nextSeamAllowanceBindings: Record<
                          string,
                          string[]
                        > = {}
                        for (const [pid, ids] of Object.entries(
                          g.seamAllowanceBindings ?? {}
                        )) {
                          const filtered = (ids ?? []).filter(
                            (id) => id !== r.id
                          )
                          if (filtered.length)
                            nextSeamAllowanceBindings[pid] = filtered
                        }
                        return {
                          ...g,
                          rules: nextRules,
                          bindings: nextBindings,
                          seamAllowanceBindings: nextSeamAllowanceBindings,
                        }
                      })
                      if (assignRuleId === r.id) setAssignRuleId('')
                      if (assignSeamAllowanceRuleId === r.id)
                        setAssignSeamAllowanceRuleId('')
                    }}
                    title={tr('Remove rule')}
                  >
                    {tr('Remove')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-1 gap-2 mb-3">
          <input
            className="input-base px-3 py-2 text-small"
            placeholder={tr('Rule name (e.g. Shoulder width)')}
            value={newRuleName}
            onChange={(e) => setNewRuleName(e.target.value)}
          />
          <label className="text-small">
            <span
              className="block mb-1"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {tr('Preset')}
            </span>
            <select
              className="input-base px-3 py-2 text-small w-full"
              value={gradeRulePreset}
              onChange={(e) => {
                const v = e.target.value as 'custom' | 'linear' | 'quadratic'
                setGradeRulePreset(v)
                if (v === 'linear') {
                  setNewRuleDx('step * 4')
                  setNewRuleDy('0')
                } else if (v === 'quadratic') {
                  setNewRuleDx('sign * 4 * step * step')
                  setNewRuleDy('0')
                }
              }}
              aria-label={tr('Grade rule preset')}
            >
              <option value="custom">{tr('Custom')}</option>
              <option value="linear">{tr('Linear (e.g. step * 4)')}</option>
              <option value="quadratic">
                {tr('Quadratic (e.g. sign * 4 * step²)')}
              </option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              className="input-base px-3 py-2 text-small font-mono"
              placeholder={tr('dx expr (e.g. 4*step)')}
              value={newRuleDx}
              onChange={(e) => {
                setNewRuleDx(e.target.value)
                setGradeRulePreset('custom')
              }}
            />
            <input
              className="input-base px-3 py-2 text-small font-mono"
              placeholder={tr('dy expr (e.g. 0)')}
              value={newRuleDy}
              onChange={(e) => {
                setNewRuleDy(e.target.value)
                setGradeRulePreset('custom')
              }}
            />
          </div>
          <div
            className="text-xs mb-1"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Plus-size: use larger increments above a step')}
          </div>
          <div className="grid grid-cols-3 gap-2 mb-2">
            <input
              type="number"
              className="input-base px-3 py-2 text-small"
              placeholder={tr('Above step')}
              value={newRuleStepThreshold}
              onChange={(e) => setNewRuleStepThreshold(e.target.value)}
              title={tr('When step > this value, dx/dy above are used')}
            />
            <input
              className="input-base px-3 py-2 text-small font-mono"
              placeholder={tr('dx above')}
              value={newRuleDxAbove}
              onChange={(e) => setNewRuleDxAbove(e.target.value)}
            />
            <input
              className="input-base px-3 py-2 text-small font-mono"
              placeholder={tr('dy above')}
              value={newRuleDyAbove}
              onChange={(e) => setNewRuleDyAbove(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn-secondary px-3 py-2 text-small"
            onClick={() => {
              const name = newRuleName.trim()
              if (!name) return
              const stepThreshold = newRuleStepThreshold.trim()
                ? Math.max(0, parseInt(newRuleStepThreshold, 10) || 0)
                : undefined
              const dxAbove = newRuleDxAbove.trim() || undefined
              const dyAbove = newRuleDyAbove.trim() || undefined
              const rule = {
                id: createGradeRuleId(),
                name,
                dxExpr: newRuleDx.trim(),
                dyExpr: newRuleDy.trim(),
                ...(stepThreshold != null && (dxAbove ?? dyAbove)
                  ? {
                      stepThreshold,
                      dxExprAbove: dxAbove,
                      dyExprAbove: dyAbove,
                    }
                  : {}),
              }
              pushSnapshot(pieces, grading)
              setGrading((g) => ({
                ...g,
                rules: [...(g.rules ?? []), rule],
                bindings: g.bindings ?? {},
              }))
              setNewRuleName('')
              setNewRuleDx('')
              setNewRuleDy('')
              setNewRuleStepThreshold('')
              setNewRuleDxAbove('')
              setNewRuleDyAbove('')
              setAssignRuleId(rule.id)
            }}
          >
            {tr('Add rule')}
          </button>
        </div>

        {selectedPoint ? (
          <div className="panel-chrome p-3">
            <div className="text-small font-medium mb-2">
              {tr('Bind rules to selected point')}
            </div>
            <div className="flex items-center gap-2 mb-2">
              <select
                className="input-base px-2 py-2 text-small flex-1"
                value={assignRuleId}
                onChange={(e) => setAssignRuleId(e.target.value)}
                aria-label={tr('Rule to assign')}
              >
                <option value="">{tr('Select a rule…')}</option>
                {(grading.rules ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-primary px-3 py-2 text-small"
                disabled={!assignRuleId}
                onClick={() => {
                  if (!assignRuleId) return
                  pushSnapshot(pieces, grading)
                  setGrading((g) => {
                    const pid = selectedPoint.id
                    const existing = getBoundRuleIds(g, pid)
                    if (existing.includes(assignRuleId)) return g
                    return {
                      ...g,
                      bindings: {
                        ...(g.bindings ?? {}),
                        [pid]: [...existing, assignRuleId],
                      },
                    }
                  })
                }}
              >
                {tr('Bind')}
              </button>
            </div>
            {(() => {
              const bound = getBoundRuleIds(grading, selectedPoint.id)
              if (!bound.length) {
                return (
                  <div
                    className="text-xs"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    {tr('No bound rules for this point.')}
                  </div>
                )
              }
              const rulesById = new Map(
                (grading.rules ?? []).map((r) => [r.id, r])
              )
              return (
                <ul className="space-y-1">
                  {bound.map((id) => (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-xs truncate">
                        {rulesById.get(id)?.name ?? id}
                      </span>
                      <button
                        type="button"
                        className="text-xs hover:underline"
                        style={{ color: 'var(--color-error)' }}
                        onClick={() => {
                          pushSnapshot(pieces, grading)
                          setGrading((g) => {
                            const pid = selectedPoint.id
                            const next = getBoundRuleIds(g, pid).filter(
                              (x) => x !== id
                            )
                            const nextBindings = { ...(g.bindings ?? {}) }
                            if (next.length) nextBindings[pid] = next
                            else delete nextBindings[pid]
                            return { ...g, bindings: nextBindings }
                          })
                        }}
                      >
                        {tr('Unbind')}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            })()}
          </div>
        ) : (
          <div
            className="text-small"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Select a point to bind rules.')}
          </div>
        )}

        {piece && (
          <div className="panel-chrome p-3 mt-3">
            <div className="text-small font-medium mb-1">
              {tr('Bind rules to seam allowance (active piece)')}
            </div>
            <p
              className="text-xs mb-2"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {tr("Optional — seam allowance conventionally stays constant across sizes. Bind a rule here only if this piece's allowance should genuinely change by size (e.g. a wider allowance for plus sizes). Uses each rule's")}{' '}<span className="font-mono">dxExpr</span>{' '}{tr('as the mm delta;')}{' '}<span className="font-mono">dyExpr</span>{' '}{tr('is unused.')}
            </p>
            <div className="flex items-center gap-2 mb-2">
              <select
                className="input-base px-2 py-2 text-small flex-1"
                value={assignSeamAllowanceRuleId}
                onChange={(e) => setAssignSeamAllowanceRuleId(e.target.value)}
                aria-label={tr('Rule to assign to seam allowance')}
              >
                <option value="">{tr('Select a rule…')}</option>
                {(grading.rules ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-primary px-3 py-2 text-small"
                disabled={!assignSeamAllowanceRuleId}
                onClick={() => {
                  if (!assignSeamAllowanceRuleId) return
                  pushSnapshot(pieces, grading)
                  setGrading((g) => {
                    const pid = piece.id
                    const existing = getBoundSeamAllowanceRuleIds(g, pid)
                    if (existing.includes(assignSeamAllowanceRuleId)) return g
                    return {
                      ...g,
                      seamAllowanceBindings: {
                        ...(g.seamAllowanceBindings ?? {}),
                        [pid]: [...existing, assignSeamAllowanceRuleId],
                      },
                    }
                  })
                }}
              >
                {tr('Bind')}
              </button>
            </div>
            {(() => {
              const bound = getBoundSeamAllowanceRuleIds(grading, piece.id)
              if (!bound.length) {
                return (
                  <div
                    className="text-xs"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    {tr('No bound rules — seam allowance is fixed across sizes for this piece.')}
                  </div>
                )
              }
              const rulesById = new Map(
                (grading.rules ?? []).map((r) => [r.id, r])
              )
              return (
                <ul className="space-y-1">
                  {bound.map((id) => (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-xs truncate">
                        {rulesById.get(id)?.name ?? id}
                      </span>
                      <button
                        type="button"
                        className="text-xs hover:underline"
                        style={{ color: 'var(--color-error)' }}
                        onClick={() => {
                          pushSnapshot(pieces, grading)
                          setGrading((g) => {
                            const pid = piece.id
                            const next = getBoundSeamAllowanceRuleIds(
                              g,
                              pid
                            ).filter((x) => x !== id)
                            const nextBindings = {
                              ...(g.seamAllowanceBindings ?? {}),
                            }
                            if (next.length) nextBindings[pid] = next
                            else delete nextBindings[pid]
                            return { ...g, seamAllowanceBindings: nextBindings }
                          })
                        }}
                      >
                        {tr('Unbind')}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            })()}
          </div>
        )}
      </div>
    </>
  )
  const pieceInspectorFooter = (
    <div
      className="panel-chrome p-4 shrink-0 border-t"
      style={{ borderColor: 'var(--color-border-subtle)' }}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-panel-title">{tr('Save to my patterns')}</h3>
        {canSave && (
          <span
            className="text-small"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Unsaved changes')}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          placeholder={openedPattern?.name ?? tr('Pattern name')}
          id="visual-pattern-name"
          className="input-base px-3 py-2 text-small w-56"
        />
        <button
          type="button"
          onClick={async () => {
            try {
              const res = await saveToRepository()
              const msg = (res as { message?: string } | void)?.message
              setMessage(msg ?? tr('Saved.'), 2200)
            } catch (e) {
              setSaveError(e instanceof Error ? e.message : tr('Save failed'))
            }
          }}
          className="btn-primary px-4 py-2 text-small"
        >
          {openedPattern?.id ? tr('Save changes') : tr('Save to my patterns')}
        </button>
      </div>
      {saveError && (
        <p className="text-small mt-2" style={{ color: 'var(--color-error)' }}>
          {saveError}
        </p>
      )}
    </div>
  )

  // Layout is a mode of this same editor (Draft/Detail/Grade/Layout), not a separate document —
  // LayoutView still takes a PatternRecord (its existing, unchanged contract), so synthesize one
  // from live state the same way "Send to Layout" used to when it opened a new document tab.
  const layoutOpenedPattern: PatternRecord = openedPattern
    ? { ...openedPattern, visual: { pieces, grading } }
    : {
        id: 'unsaved',
        type: 'visual',
        name: 'Untitled',
        description: '',
        tags: [],
        sizes: grading.sizes,
        thumbnailPath: null,
        projectPath: null,
        createdAt: '',
        updatedAt: '',
        visual: { pieces, grading },
      }

  // Only rebuilt when the dialog opens or the pieces change, not on every render.
  const open3d = () => {
    if (!pieces.some((p) => isPieceVisible(p) && (p.points?.length ?? 0) >= 3)) {
      setMessage(tr('Nothing to preview in 3D yet — add at least 3 points to a piece.'), 3000)
      return
    }
    setPreview3dOpen(true)
  }
  // The size on screen, on a dress form made to that size's measurements.
  const preview3dMeasurements = useMemo((): BodyMeasurements => {
    const saved = grading.draftSource?.measurementsBySize?.[viewSize] ?? grading.draftSource?.measurementsBySize?.[grading.baseSize]
    return saved ? { ...DEFAULT_BODY_MEASUREMENTS, ...(saved as Partial<BodyMeasurements>) } : DEFAULT_BODY_MEASUREMENTS
  }, [grading, viewSize])
  const preview3dPieces = useMemo(
    () => (preview3dOpen ? gradedPieces.filter((p) => isPieceVisible(p)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- visibility lives on the pieces/layers
    [preview3dOpen, gradedPieces, layers]
  )

  const onBackgroundFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
                  setImportError(null)
                  const file = e.target.files?.[0]
                  if (!file) return
                  markUsed('features', 'trace_photo')
                  const isPdf = file.type === 'application/pdf'
                  if (isPdf) {
                    try {
                      const arrayBuffer = await file.arrayBuffer()
                      const { pdfFirstPageToDataUrl } = await import('../services/pdfToImage')
                      const dataUrl = await pdfFirstPageToDataUrl(arrayBuffer)
                      const img = new Image()
                      img.onload = () => {
                        setCanvasBackground({
                          dataUrl,
                          xMm: 0,
                          yMm: 0,
                          widthMm: img.naturalWidth,
                          heightMm: img.naturalHeight,
                        })
                        setActiveTool('measure')
                        setMessage(tr('PDF page added behind your pieces. Now drag along a length you know (a ruler, a printed square) to set its size.'), 7000)
                      }
                      img.onerror = () =>
                        setImportError(tr('Failed to load PDF preview.'))
                      img.src = dataUrl
                    } catch (err) {
                      setImportError(
                        err instanceof Error
                          ? err.message
                          : tr('Failed to load PDF.')
                      )
                    }
                    e.target.value = ''
                    return
                  }
                  const reader = new FileReader()
                  reader.onload = () => {
                    const dataUrl = reader.result as string
                    const img = new Image()
                    img.onload = () => {
                      setCanvasBackground({
                        dataUrl,
                        xMm: 0,
                        yMm: 0,
                        widthMm: img.naturalWidth,
                        heightMm: img.naturalHeight,
                      })
                      setActiveTool('measure')
                      setMessage(tr('Photo added behind your pieces. Now drag along a length you know (a ruler, a printed square) to set its size.'), 7000)
                    }
                    img.onerror = () => setImportError(tr('Failed to load image.'))
                    img.src = dataUrl
                  }
                  reader.readAsDataURL(file)
                  e.target.value = ''
                }

  const calibrationControl =
    canvasBackground && measureLine ? (
              <span
                className="flex items-center gap-2 px-2 py-1 rounded text-small"
                style={{ background: 'var(--color-panel)' }}
              >
                <label className="flex items-center gap-1.5">
                  {tr('This line is')}
                  <input
                    type="number"
                    min={0.1}
                    step={settings.units === 'in' ? 0.1 : 1}
                    value={calibrationMmInput}
                    onChange={(e) => setCalibrationMmInput(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === 'Enter' &&
                      (e.target as HTMLInputElement).form?.requestSubmit()
                    }
                    className="input-base w-20 px-2 py-1 text-small font-mono"
                    placeholder={(() => {
                      const L = Math.hypot(
                        measureLine.b.x - measureLine.a.x,
                        measureLine.b.y - measureLine.a.y
                      )
                      const inUnit = mmToUnit(L, settings.units)
                      return settings.units === 'in'
                        ? inUnit.toFixed(2)
                        : inUnit.toFixed(1)
                    })()}
                    aria-label={tr('Calibration length in {0}', settings.units)}
                  />
                  {settings.units}
                </label>
                <button
                  type="button"
                  className="btn-primary px-2 py-1 text-small"
                  onClick={() => {
                    const userValue = Number.parseFloat(calibrationMmInput)
                    if (!Number.isFinite(userValue) || userValue <= 0) {
                      setMessage(
                        tr('Enter a positive number ({0}) to calibrate.', settings.units),
                        3000
                      )
                      return
                    }
                    const userMm = unitToMm(userValue, settings.units)
                    const L = Math.hypot(
                      measureLine.b.x - measureLine.a.x,
                      measureLine.b.y - measureLine.a.y
                    )
                    if (L < 1e-6) {
                      setMessage(tr('Line too short to calibrate.'), 2000)
                      return
                    }
                    const s = userMm / L
                    const { widthMm, heightMm } = canvasBackground
                    const cx = (measureLine.a.x + measureLine.b.x) / 2
                    const cy = (measureLine.a.y + measureLine.b.y) / 2
                    const newW = widthMm * s
                    const newH = heightMm * s
                    setCanvasBackground({
                      ...canvasBackground,
                      // Scale about the measured line's middle, so what was measured stays under it.
                      xMm: cx - (cx - canvasBackground.xMm) * s,
                      yMm: cy - (cy - canvasBackground.yMm) * s,
                      widthMm: newW,
                      heightMm: newH,
                    })
                    setMeasureLine(null)
                    setCalibrationMmInput('')
                    setMessage(
                      tr('Scale calibrated. Rulers now match the background.'),
                      3000
                    )
                  }}
                  title={tr('Apply scale calibration from this line')}
                >
                  {tr('Apply')}
                </button>
              </span>
    ) : null

  return (
    <div
      className="flex flex-col h-full min-h-0"
      style={{ gap: 'var(--space-4)' }}
    >
      {selectedDimSeg != null && dimAnchor && isEditingBase &&
        createPortal(
          <div
            role="dialog"
            aria-label={tr('Edge length')}
            data-dim-editor
            className="fixed z-50 flex items-center gap-2 panel-chrome"
            style={{
              left: Math.min(dimAnchor.x - 20, window.innerWidth - 300),
              top: Math.min(dimAnchor.y + 14, window.innerHeight - 60),
              padding: '6px 8px',
              boxShadow: 'var(--shadow-lg)',
              background: 'var(--color-surface)',
            }}
          >
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              {tr('Length')}
            </span>
            <input
              autoFocus
              inputMode="decimal"
              value={dimValue}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setDimValue(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Enter') {
                  applyDim()
                  setSelectedDimSeg(null)
                  setDimAnchor(null)
                } else if (e.key === 'Escape') {
                  setSelectedDimSeg(null)
                  setDimAnchor(null)
                }
              }}
              className="input-base px-2 py-1 text-small font-mono"
              style={{ width: 80 }}
              aria-label={tr('Edge length in {0}', settings.units)}
            />
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              {settings.units}
            </span>
            <button
              type="button"
              className="btn-primary px-2 py-1 text-small"
              onClick={() => {
                applyDim()
                setSelectedDimSeg(null)
                setDimAnchor(null)
              }}
            >
              {tr('Set')}
            </button>
            <button
              type="button"
              className="btn-secondary px-2 py-1 text-small"
              aria-label={tr('Close')}
              onClick={() => {
                setSelectedDimSeg(null)
                setDimAnchor(null)
              }}
            >
              ×
            </button>
          </div>,
          document.body
        )}
      <HeadsUpInput
        x={headsUpScreenPos?.x ?? 0}
        y={headsUpScreenPos?.y ?? 0}
        visible={!!lineDraft && !!headsUpScreenPos}
        placeholder={tr('Length ({0}) or length, angle°', settings.units)}
        units={settings.units}
        onSubmit={commitLineFromHeadsUp}
        onCancel={() => {
          setLineDraft(null)
          setHeadsUpScreenPos(null)
        }}
      />
      <div
        className="toolbelt flex flex-wrap items-center shrink-0"
        hidden={inEditorShell && canvasViewMode === 'layout'}
        style={{
          gap: 'var(--space-3)',
          minHeight: 'var(--space-7)',
          margin: inEditorShell
            ? 'calc(var(--panel-padding) * -1) calc(var(--panel-padding) * -1) 0'
            : undefined,
          padding: inEditorShell
            ? 'var(--space-2) var(--panel-padding)'
            : undefined,
        }}
      >
        {inEditorShell ? (
          <>
            {grading.sizes.length > 1 ? (
              <label className="flex items-center text-small" style={{ gap: 6, color: 'var(--color-text-muted)' }}>
                {tr('Size')}
                <select
                  value={viewSize}
                  onChange={(e) => setViewSize(e.target.value)}
                  className="input-base text-small"
                  style={{ padding: '3px 6px' }}
                  title={tr("Which size you're viewing and editing")}
                >
                  {grading.sizes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className="text-small" style={{ color: 'var(--color-text-muted)' }} title={tr('Size this pattern is drafted for')}>
                {/^(one|one size|default|base)$/i.test(grading.sizes[0] ?? '') ? (
                  tr('One size')
                ) : (
                  <>
                    {isSizeLikeName(grading.sizes[0] ?? '') ? tr('Size') : tr('For')}{' '}
                    <strong style={{ color: 'var(--color-text)', fontWeight: 500 }}>{grading.sizes[0] ?? '—'}</strong>
                  </>
                )}
              </span>
            )}
            <button
              type="button"
              className="toggle-chip"
              onClick={() => setSizesOpen(true)}
              title={tr('Add or remove sizes')}
            >
              {grading.sizes.length > 1 ? tr('Sizes…') : tr('+ Add sizes')}
            </button>
            {draftedFromMeasurements && (
              <button
                type="button"
                className="toggle-chip"
                onClick={() => setMeasurementsOpen(true)}
                title={tr('Change the measurements this pattern is drafted from ({0}) — your changes by hand are kept', grading.baseSize)}
              >
                {tr('Measurements…')}
              </button>
            )}
            <span className="w-px h-4 bg-[var(--color-border)]" aria-hidden />
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              {tr('Snap')}<span className="max-[1199px]:hidden">{' '}{tr('to')}</span>
            </span>
            <button
              type="button"
              onClick={() => setSnapToGrid((s) => !s)}
              className="toggle-chip"
              aria-pressed={snapToGrid}
              title={tr('Snap to grid — points jump to the grid while you drag')}
            >
              {tr('Grid')}
            </button>
            <button
              type="button"
              onClick={() => setSnapToPoints((s) => !s)}
              className="toggle-chip"
              aria-pressed={snapToPoints}
              title={tr('Snap to points — points jump to nearby points and edges')}
            >
              {tr('Points')}
            </button>
            <span className="flex-1" />
            {calibrationControl}
            <button
              type="button"
              className="toggle-chip"
              onClick={() => {
                const result = validateForProduction(pieces, grading)
                setValidationResult(result)
                setValidateOpen(true)
              }}
              title={tr("Check pattern — open outlines, missing grainlines, seams that don't match…")}
              aria-label={tr('Check pattern')}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 8.5 6.5 12 13 4.5" />
              </svg>
              <span className="max-[1199px]:hidden">{tr('Check pattern')}</span>
              <span className="min-[1200px]:hidden">{tr('Check')}</span>
            </button>
            <button type="button" className="toggle-chip" title={tr('See the garment on a dress form, in 3D')} onClick={open3d}>
              {tr('3D view')}
            </button>
            {hasSewingGuide(grading.draftSource?.blockId) && (
              <button
                type="button"
                className="toggle-chip"
                title={tr('What to buy, and the sewing steps in order')}
                onClick={() => setSewingGuideOpen(true)}
              >
                {tr('How to sew it')}
              </button>
            )}
            <details className="relative">
              <summary className="toggle-chip list-none" title={tr('More actions')}>
                {tr('More')}
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                  <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </summary>
              <div
                className="absolute right-0 top-full z-50 mt-1 w-56 panel-chrome dropdown-menu"
                role="menu"
                onChange={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}
                onClick={(e) => {
                  if ((e.target as Element).closest('button[role="menuitem"]')) e.currentTarget.closest('details')?.removeAttribute('open')
                }}
              >
                <label className="menu-item cursor-pointer" role="menuitem" title={tr('Put a photo or PDF of a pattern behind your pieces and draw over it')}>
                  {tr('Trace a photo or PDF…')}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp,application/pdf,.pdf"
                    className="sr-only"
                    aria-label={tr('Trace a photo or PDF')}
                    onChange={onBackgroundFile}
                  />
                </label>
                {canvasBackground && (
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => {
                      setCanvasBackground(null)
                      setMeasureLine(null)
                      setMessage(tr('Photo removed.'), 2000)
                    }}
                  >
                    {tr('Remove the photo')}
                  </button>
                )}
                <label className="menu-item cursor-pointer" role="menuitem">
                  {tr('Import SVG outline…')}
                  <input
                    type="file"
                    accept=".svg"
                    className="sr-only"
                    aria-label={tr('Import SVG')}
                onChange={(e) => {
                  setImportError(null)
                  const file = e.target.files?.[0]
                  if (!file) return
                  const reader = new FileReader()
                  reader.onload = () => {
                    const text = reader.result as string
                    const { pieces: imported, hadUnsupportedCommands } =
                      svgStringToPieces(text)
                    if (
                      imported.length === 0 ||
                      imported.every((p) => p.points.length === 0)
                    ) {
                      setImportError(tr('No paths found in SVG.'))
                      return
                    }
                    pushSnapshot(pieces, grading)
                    setPieces(imported)
                    setActivePieceIndex(0)
                    setSelectedPointId(null)
                    if (hadUnsupportedCommands) {
                      setImportError(
                        tr('Some unsupported path commands were skipped — the imported shape may be incomplete.')
                      )
                    }
                  }
                  reader.readAsText(file)
                  e.target.value = ''
                }}
                  />
                </label>
                <button
                  type="button"
                  className="menu-item"
                  onClick={open3d}
                  role="menuitem"
                >
                  {tr('3D preview…')}
                </button>
                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  title={tr('Show the pattern at true size on a projector above your cutting table')}
                  onClick={() => {
                    if (!visibleGradedPieces.some((p) => p.points.length >= 2)) {
                      setMessage(tr('Nothing to project yet: draw or draft a piece first.'), 3000)
                      return
                    }
                    setProjectorOpen(true)
                  }}
                >
                  {tr('Projector mode…')}
                </button>
              </div>
            </details>
          </>
        ) : (
          <>
            <span
              className="text-panel-title"
              style={{ color: 'var(--color-text)' }}
            >
              {tr('Visual pattern editor')}
            </span>
            <div
              className="flex items-center"
              style={{ gap: 'var(--space-2)' }}
              role="group"
              aria-label={tr('History')}
            >
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-small disabled:opacity-50"
                title={tr('Undo (Ctrl/Cmd+Z)')}
                aria-label={tr('Undo')}
                disabled={!undoRedo?.canUndo}
                onClick={() => {
                  undoRedo?.onUndo()
                  setMessage(tr('Undone'), 1500)
                }}
              >
                {tr('Undo')}
              </button>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-small disabled:opacity-50"
                title={tr('Redo (Ctrl/Cmd+Shift+Z)')}
                aria-label={tr('Redo')}
                disabled={!undoRedo?.canRedo}
                onClick={() => {
                  undoRedo?.onRedo()
                  setMessage(tr('Redone'), 1500)
                }}
              >
                {tr('Redo')}
              </button>
            </div>
            <button
              type="button"
              className="btn-primary px-3 py-1.5 text-small disabled:opacity-50"
              title={tr('Save (Ctrl/Cmd+S)')}
              aria-label={tr('Save')}
              disabled={!canSave || saving}
              onClick={() => requestSave()}
            >
              {saving ? tr('Saving…') : tr('Save')}
            </button>
            <span
              className="shrink-0 w-px bg-[var(--color-border)]"
              style={{ height: 'var(--space-5)' }}
              aria-hidden
            />
            <span
              className="flex items-center shrink-0"
              style={{ gap: 'var(--space-1)' }}
            >
              <button
                type="button"
                className="rounded text-xs font-medium shrink-0 focus-outline"
                style={{
                  padding: 'var(--space-1) var(--space-2)',
                  borderRadius: 'var(--radius-sm)',
                  background:
                    canvasViewMode === 'draft'
                      ? 'var(--color-accent-subtle)'
                      : 'var(--color-surface-elevated)',
                  color:
                    canvasViewMode === 'draft'
                      ? 'var(--color-accent)'
                      : 'var(--color-text-muted)',
                }}
                title={tr('Draft mode')}
                onClick={() => setCanvasViewMode('draft')}
              >
                {tr('Draft')}
              </button>
              <button
                type="button"
                className="rounded text-xs font-medium shrink-0 focus-outline"
                style={{
                  padding: 'var(--space-1) var(--space-2)',
                  borderRadius: 'var(--radius-sm)',
                  background:
                    canvasViewMode === 'detail'
                      ? 'var(--color-accent-subtle)'
                      : 'var(--color-surface-elevated)',
                  color:
                    canvasViewMode === 'detail'
                      ? 'var(--color-accent)'
                      : 'var(--color-text-muted)',
                }}
                title={tr('Detail mode')}
                onClick={() => setCanvasViewMode('detail')}
              >
                {tr('Detail')}
              </button>
              <button
                type="button"
                className="rounded text-xs font-medium shrink-0 focus-outline"
                style={{
                  padding: 'var(--space-1) var(--space-2)',
                  borderRadius: 'var(--radius-sm)',
                  background:
                    canvasViewMode === 'grade'
                      ? 'var(--color-accent-subtle)'
                      : 'var(--color-surface-elevated)',
                  color:
                    canvasViewMode === 'grade'
                      ? 'var(--color-accent)'
                      : 'var(--color-text-muted)',
                }}
                title={tr('Grade mode — overlay all sizes')}
                onClick={() => setCanvasViewMode('grade')}
              >
                {tr('Grade')}
              </button>
              <button
                type="button"
                className="rounded text-xs font-medium shrink-0 focus-outline disabled:opacity-50"
                style={{
                  padding: 'var(--space-1) var(--space-2)',
                  borderRadius: 'var(--radius-sm)',
                  background:
                    canvasViewMode === 'layout'
                      ? 'var(--color-accent-subtle)'
                      : 'var(--color-surface-elevated)',
                  color:
                    canvasViewMode === 'layout'
                      ? 'var(--color-accent)'
                      : 'var(--color-text-muted)',
                }}
                disabled={!pieces.some((p) => (p.points?.length ?? 0) > 0)}
                title={tr('Layout mode — arrange pieces on fabric for print/export')}
                onClick={() => setCanvasViewMode('layout')}
              >
                {tr('Layout')}
              </button>
            </span>
            <div
              className="flex items-center gap-0 border-b-2 border-transparent"
              style={{ borderColor: 'var(--color-border-subtle)' }}
              role="toolbar"
              aria-label={tr('Draft tools')}
            >
              {VISUAL_TOOLS_ORDER.map((tool) => {
                const IconComponent = VISUAL_TOOL_ICONS[tool]
                const shortcut = VISUAL_TOOL_SHORTCUTS[tool]
                const customTitle = VISUAL_TOOL_TITLES[tool]
                const onClick =
                  tool === 'constrainedPoint'
                    ? () => {
                        setActiveTool('constrainedPoint')
                        setConstrainedRefPoint(null)
                      }
                    : tool === 'compass'
                      ? () => {
                          setActiveTool('compass')
                          setCompassState(null)
                        }
                      : () => setActiveTool(tool)
                return (
                  <ToolButton
                    key={tool}
                    icon={IconComponent ? <IconComponent /> : null}
                    label={VISUAL_TOOL_LABELS[tool]}
                    shortcut={shortcut}
                    title={customTitle}
                    pressed={activeTool === tool}
                    onClick={onClick}
                    variant="horizontal"
                  />
                )
              })}
            </div>
            <span className="w-px h-5 bg-[var(--color-border)]" aria-hidden />
            <label className="text-small font-medium">{tr('View size')}</label>
            <select
              value={viewSize}
              onChange={(e) => setViewSize(e.target.value)}
              className="input-base px-3 py-2 text-small"
            >
              {grading.sizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setActiveTool('addPoint')
                addPoint()
              }}
              disabled={!isEditingBase}
              className="btn-primary px-4 py-2 text-small disabled:opacity-50"
              aria-label={tr('Add point to piece')}
            >
              {tr('Add point')}
            </button>
            <span className="w-px h-5 bg-[var(--color-border)]" aria-hidden />
            <button
              type="button"
              className="btn-secondary px-4 py-2 text-small"
              onClick={() => {
                const result = validateForProduction(pieces, grading)
                setValidationResult(result)
                setValidateOpen(true)
              }}
              title={tr('Validate for production')}
            >
              {tr('Validate…')}
            </button>
            <button
              type="button"
              className="btn-secondary px-4 py-2 text-small"
              onClick={() => setExportOpen(true)}
              title={tr('Export to file')}
            >
              {tr('Export…')}
            </button>
            <button
              type="button"
              className="btn-secondary px-4 py-2 text-small"
              onClick={() => {
                const printable = pieces.filter((p) => isPieceVisible(p))
                if (!printable.some((p) => p.points.length > 0)) {
                  setMessage(
                    tr('Nothing to print yet — add points or import an SVG first.'),
                    3000
                  )
                  return
                }
                setPrintOpen(true)
              }}
              title={tr('Print with preview')}
            >
              {tr('Print…')}
            </button>
            <button
              type="button"
              className="btn-secondary px-4 py-2 text-small"
              onClick={open3d}
              title={tr('See the garment on a dress form')}
            >
              3D…
            </button>
            {pieces.some((p) => (p.points?.length ?? 0) > 0) && (
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-small"
                onClick={() => setCanvasViewMode('layout')}
                title={tr('Arrange for print — switch to Layout mode')}
              >
                {tr('Send to Layout')}
              </button>
            )}
            <label className="btn-secondary px-4 py-2 text-small cursor-pointer">
              {tr('Import SVG')}
              <input
                type="file"
                accept=".svg"
                className="sr-only"
                aria-label={tr('Import SVG')}
                onChange={(e) => {
                  setImportError(null)
                  const file = e.target.files?.[0]
                  if (!file) return
                  const reader = new FileReader()
                  reader.onload = () => {
                    const text = reader.result as string
                    const { pieces: imported, hadUnsupportedCommands } =
                      svgStringToPieces(text)
                    if (
                      imported.length === 0 ||
                      imported.every((p) => p.points.length === 0)
                    ) {
                      setImportError(
                        tr('No paths found in SVG. Make sure it contains one or more <path d="..."> elements.')
                      )
                      return
                    }
                    pushSnapshot(pieces, grading)
                    setPieces(imported)
                    setActivePieceIndex(0)
                    setSelectedPointId(null)
                    if (hadUnsupportedCommands) {
                      setImportError(
                        tr('Some unsupported path commands were skipped — the imported shape may be incomplete.')
                      )
                    }
                  }
                  reader.readAsText(file)
                  e.target.value = ''
                }}
              />
            </label>
            <label className="btn-secondary px-4 py-2 text-small cursor-pointer">
              {tr('Import background')}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp,application/pdf,.pdf"
                className="sr-only"
                aria-label={tr('Import background image or PDF')}
                onChange={onBackgroundFile}
              />
            </label>
            {canvasBackground && (
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-small"
                onClick={() => {
                  setCanvasBackground(null)
                  setMeasureLine(null)
                  setMessage(tr('Background removed.'), 2000)
                }}
                title={tr('Remove background image')}
              >
                {tr('Remove background')}
              </button>
            )}
            {calibrationControl}
            <span className="w-px h-5 bg-[var(--color-border)]" aria-hidden />
            <TabButton
              onClick={() => setSnapToGrid((s) => !s)}
              active={snapToGrid}
              aria-pressed={snapToGrid}
              title={tr('Snap to grid')}
            >
              {tr('Snap')}
            </TabButton>
            <TabButton
              onClick={() => setSnapToPoints((s) => !s)}
              active={snapToPoints}
              aria-pressed={snapToPoints}
              title={tr('Snap to point')}
            >
              {tr('Snap pts')}
            </TabButton>
            <TabButton
              onClick={() => setShowDimensions((s) => !s)}
              active={showDimensions}
              aria-pressed={showDimensions}
              title={tr('Dimensions')}
            >
              {tr('Dims')}
            </TabButton>
            {isEditingBase && selectedPointIds.length > 1 && (
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => rotateSelection(-15)}
                  className="btn-secondary px-2 py-1 text-small"
                  title={tr('Rotate selection -15°')}
                >
                  ⟲ 15°
                </button>
                <button
                  type="button"
                  onClick={() => rotateSelection(15)}
                  className="btn-secondary px-2 py-1 text-small"
                  title={tr('Rotate selection +15°')}
                >
                  ⟳ 15°
                </button>
                <button
                  type="button"
                  onClick={() => rotateSelection(-90)}
                  className="btn-secondary px-2 py-1 text-small"
                  title={tr('Rotate selection -90°')}
                >
                  ⟲ 90°
                </button>
                <button
                  type="button"
                  onClick={() => rotateSelection(90)}
                  className="btn-secondary px-2 py-1 text-small"
                  title={tr('Rotate selection +90°')}
                >
                  ⟳ 90°
                </button>
              </span>
            )}
            {(viewSize !== grading.baseSize ||
              Boolean(activeLayer?.locked)) && (
              <span
                className="text-small"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {viewSize !== grading.baseSize
                  ? tr('Switch to base size ({0}) to edit points.', grading.baseSize)
                  : tr('Active layer is locked.')}
              </span>
            )}
          </>
        )}
      </div>
      {importError && (
        <div
          className="rounded px-4 py-2 text-small shrink-0"
          style={{
            background: 'var(--color-warning)',
            color: 'var(--color-ink)',
          }}
        >
          {importError}
        </div>
      )}

      {canvasViewMode === 'layout' ? (
        <LayoutView openedPattern={layoutOpenedPattern} />
      ) : (
        <div className="flex flex-1 min-h-0" style={{ gap: 'var(--space-4)' }}>
          <div
            className={
              inEditorShell
                ? 'flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden'
                : 'flex-[0_0_70%] min-w-0 min-h-0 flex flex-col overflow-hidden'
            }
          >
            <CanvasErrorBoundary fallbackTitle={tr('Canvas error')}>
              <div className="flex-1 min-h-0 flex flex-col panel-chrome overflow-hidden relative">
                {activeTool !== 'select' && TOOL_INSTRUCTIONS[activeTool] && (
                  <div
                    className="absolute z-10 text-small pointer-events-none flex items-center"
                    role="status"
                    style={{
                      // Bottom-centre: patterns start at the top, where you usually click (waist).
                      bottom: 'calc(var(--space-3) + 40px)',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      maxWidth: 'min(560px, calc(100% - 80px))',
                      gap: 'var(--space-2)',
                      padding: '6px 14px',
                      borderRadius: 'var(--radius-full)',
                      background: 'var(--color-surface-elevated)',
                      color: 'var(--color-text)',
                      border: 'var(--border-width) solid var(--color-accent)',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <strong style={{ color: 'var(--color-accent)', whiteSpace: 'nowrap' }}>{VISUAL_TOOL_LABELS[activeTool]}</strong>
                    <span>{TOOL_INSTRUCTIONS[activeTool]}</span>
                    <span style={{ color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{tr('· Esc to stop')}</span>
                  </div>
                )}
                {(canvasViewMode === 'grade' || !isEditingBase) && (
                  <div
                    className="absolute z-10 text-small pointer-events-none flex flex-wrap items-center"
                    style={{
                      // Bottom-left: pieces start at the top-left, the zoom controls sit bottom-right.
                      bottom: 'var(--space-3)',
                      left: 'calc(var(--space-2) + 30px)',
                      maxWidth: 'calc(100% - 260px)',
                      gap: 'var(--space-3)',
                      padding: 'var(--space-1) var(--space-3)',
                      borderRadius: 'var(--radius-full)',
                      background: 'var(--color-surface-elevated)',
                      color: 'var(--color-text)',
                      border: 'var(--border-width) solid var(--color-border-subtle)',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                    aria-live="polite"
                  >
                    {canvasViewMode === 'grade' ? (
                      grading.sizes.length > 1 ? (
                        <>
                          <span style={{ color: 'var(--color-text-muted)' }}>{tr('Sizes')}</span>
                          {grading.sizes.map((sz) => {
                            const others = grading.sizes.filter((x) => x !== grading.baseSize)
                            const style =
                              sz === grading.baseSize
                                ? { color: 'var(--pattern-boundary-stroke)', dash: '' }
                                : sizeLineStyle(others.indexOf(sz))
                            return (
                              <span key={sz} className="inline-flex items-center" style={{ gap: 4 }}>
                                <svg width="16" height="4" aria-hidden style={{ overflow: 'visible' }}>
                                  <line
                                    x1="1"
                                    y1="2"
                                    x2="15"
                                    y2="2"
                                    stroke={style.color}
                                    strokeWidth={2.5}
                                    strokeDasharray={style.dash ? style.dash.split(' ').map((v) => Number(v) * 0.75).join(' ') : undefined}
                                  />
                                </svg>
                                {sz}
                                {sz === grading.baseSize ? tr(' (base)') : ''}
                              </span>
                            )
                          })}
                          <button type="button" className="toggle-chip pointer-events-auto" onClick={() => setSizesOpen(true)}>
                            {tr('Sizes…')}
                          </button>
                        </>
                      ) : (
                        <span className="inline-flex items-center" style={{ gap: 'var(--space-2)' }}>
                          <span style={{ color: 'var(--color-text-muted)' }}>{tr('This pattern has one size.')}</span>
                          <button
                            type="button"
                            className="toggle-chip pointer-events-auto"
                            onClick={() => setSizesOpen(true)}
                          >
                            {tr('Add sizes…')}
                          </button>
                        </span>
                      )
                    ) : (
                      <span>
                        {tr('Viewing size')}{' '}<strong>{viewSize}</strong>
                        <span style={{ color: 'var(--color-text-muted)' }}>{' '}{tr('— edits are saved as grading from {0}', grading.baseSize)}</span>
                      </span>
                    )}
                  </div>
                )}
                <PatternCanvas
                  viewBox={canvasViewBox}
                  onUnitsPerPxChange={setUpp}
                  selectionBounds={selectionBounds}
                  fitAllBounds={{
                    minX: canvasViewBox.minX,
                    minY: canvasViewBox.minY,
                    maxX: canvasViewBox.minX + canvasViewBox.width,
                    maxY: canvasViewBox.minY + canvasViewBox.height,
                  }}
                  toolName={
                    activeTool === 'curve'
                      ? tr('Curve — Click segment to convert, or point to add curve')
                      : activeTool === 'addPoint'
                        ? tr('Add point — Click segment or empty space to add point')
                        : activeTool === 'rectangle'
                          ? tr('Rectangle — Drag to draw')
                          : activeTool === 'line'
                            ? tr('Line — Drag to draw')
                            : VISUAL_TOOL_LABELS[activeTool]
                  }
                  activeMeasurement={activeMeasurementText}
                  snap={snapToGrid}
                  gridSize={snapGrid}
                  showRulers={settings.canvas.showRulers}
                  units={settings.units}
                  onPointerDown={handleSvgPointerDown}
                  onPointerMove={handleSvgPointerMove}
                  onPointerUp={handleSvgPointerUp}
                  onPointerLeave={handleSvgPointerLeave}
                  onKeyDown={handleCanvasKeyDown}
                  backgroundImage={
                    canvasBackground
                      ? {
                          dataUrl: canvasBackground.dataUrl,
                          x: canvasBackground.xMm,
                          y: canvasBackground.yMm,
                          width: canvasBackground.widthMm,
                          height: canvasBackground.heightMm,
                        }
                      : null
                  }
                >
                  {textureDefs}
                  <defs>
                    <marker
                      id="ps-grain-arrow"
                      viewBox="0 0 10 10"
                      refX="9"
                      refY="5"
                      markerWidth="9"
                      markerHeight="9"
                      markerUnits="userSpaceOnUse"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--pattern-grainline)" />
                    </marker>
                  </defs>
                  {gradedPieces.every((p) => p.points.length === 0) && (
                    <g aria-hidden>
                      <text
                        x={canvasViewBox.minX + canvasViewBox.width / 2}
                        y={canvasViewBox.minY + canvasViewBox.height / 2}
                        textAnchor="middle"
                        fontSize={14 * upp}
                        fill="var(--color-text-muted)"
                      >
                        {tr('Add point tool: click to draw. Or import SVG / choose a template (New → Visual).')}
                      </text>
                    </g>
                  )}
                  {canvasViewMode === 'grade' &&
                    (grading.sizes?.length ?? 0) > 1 &&
                    (() => {
                      // Every size nested on every visible piece; the selected piece stands out.
                      const others = (grading.sizes ?? []).filter((s) => s !== grading.baseSize)
                      return (
                        <g aria-hidden style={{ pointerEvents: 'none' }}>
                          {pieces.map((piece, idx) => {
                            if (!isPieceVisible(piece)) return null
                            const active = idx === activePieceIndex
                            return (
                              <g key={piece.id} opacity={active ? 1 : 0.6}>
                                <path
                                  d={pieceToPathD(applyGradingToPiece(piece, grading, grading.baseSize))}
                                  fill="none"
                                  stroke="var(--pattern-boundary-stroke)"
                                  strokeWidth={active ? 1.8 : 1.2}
                                />
                                {others.map((sizeName, i) => (
                                  <path
                                    key={sizeName}
                                    d={pieceToPathD(applyGradingToPiece(piece, grading, sizeName))}
                                    fill="none"
                                    stroke={sizeLineStyle(i).color}
                                    strokeDasharray={sizeLineStyle(i).dash || undefined}
                                    strokeWidth={1}
                                    opacity={0.6}
                                  />
                                ))}
                              </g>
                            )
                          })}
                        </g>
                      )
                    })()}
                  {gradedPieces.map((gp, idx) => {
                    const basePiece = pieces[idx]
                    if (basePiece && !isPieceVisible(basePiece)) return null
                    const tex = gp.appearance?.texture ?? 'none'
                    const color = gp.appearance?.color ?? '#ffffff'
                    const baseOpacity = idx === activePieceIndex ? 1 : 0.72
                    const texId = (t: string, c: string) =>
                      `ps-tex-${t}-${c.replace('#', '')}`
                    const d = pieceToPathD(gp)
                    const seamD = pieceToSeamAllowancePathD(gp)
                    const grain =
                      idx === activePieceIndex
                        ? (grainlineDraft ?? gp.grainLine ?? null)
                        : (gp.grainLine ?? null)
                    return (
                      <g key={gp.id} style={{ opacity: baseOpacity }}>
                        {(tex === 'solid' ||
                          tex === 'diagonal' ||
                          tex === 'dots') && (
                          <path
                            d={d}
                            fill={color}
                            fillOpacity={0.12}
                            stroke="none"
                          />
                        )}
                        {(tex === 'diagonal' || tex === 'dots') && (
                          <path
                            d={d}
                            fill={`url(#${texId(tex, color)})`}
                            stroke="none"
                          />
                        )}
                        <path
                          d={d}
                          fill="none"
                          stroke="var(--pattern-boundary-stroke)"
                          strokeWidth={1.5}
                        />
                        {idx === activePieceIndex &&
                          hoveredSegmentIndex != null &&
                          (() => {
                            const pts = gp.points
                            const segCount = gp.closed
                              ? pts.length
                              : pts.length - 1
                            if (
                              hoveredSegmentIndex < 0 ||
                              hoveredSegmentIndex >= segCount
                            )
                              return null
                            const a = pts[hoveredSegmentIndex]
                            const b =
                              pts[(hoveredSegmentIndex + 1) % pts.length]
                            return (
                              <line
                                x1={a.x}
                                y1={a.y}
                                x2={b.x}
                                y2={b.y}
                                stroke="var(--color-accent)"
                                strokeWidth={2.5}
                                opacity={0.6}
                                style={{ pointerEvents: 'none' }}
                                aria-hidden
                              />
                            )
                          })()}
                        {seamD && (
                          <path
                            d={seamD}
                            fill="none"
                            stroke="var(--pattern-seam-stroke)"
                            strokeWidth={1}
                            strokeDasharray="6 4"
                            style={{
                              pointerEvents: 'none',
                              transition: 'opacity 0.2s ease-out',
                            }}
                            aria-hidden
                          />
                        )}
                        {grain && (
                          <g aria-hidden style={{ pointerEvents: 'none' }}>
                            <line
                              x1={grain.from.x}
                              y1={grain.from.y}
                              x2={grain.to.x}
                              y2={grain.to.y}
                              stroke="var(--pattern-grainline)"
                              strokeWidth={1.5}
                              markerStart="url(#ps-grain-arrow)"
                              markerEnd="url(#ps-grain-arrow)"
                            />
                          </g>
                        )}
                        {(gp.internalPaths ?? []).map((pathPts, pathIdx) => {
                          if (pathPts.length < 2) return null
                          const d = pieceToSvgPathData(pathPts, false)
                          return (
                            <path
                              key={`internal-${gp.id}-${pathIdx}`}
                              d={d}
                              fill="none"
                              stroke="var(--pattern-construction)"
                              strokeWidth={1}
                              strokeDasharray="4 3"
                              style={{ pointerEvents: 'none' }}
                              aria-hidden
                            />
                          )
                        })}
                        {(gp.notches ?? []).map((notch) => {
                          const pathD = notchPath(gp, notch)
                          const isSel =
                            idx === activePieceIndex &&
                            selectedNotchId === notch.id
                          const isHovered =
                            idx === activePieceIndex &&
                            hoveredNotchId === notch.id
                          const stroke = isSel
                            ? 'var(--color-accent)'
                            : isHovered
                              ? 'var(--color-accent)'
                              : 'var(--pattern-notch)'
                          if (pathD) {
                            return (
                              <path
                                key={notch.id}
                                d={pathD}
                                fill="none"
                                stroke={stroke}
                                strokeWidth={isSel ? 2.5 : isHovered ? 2 : 1.5}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                style={{
                                  cursor:
                                    idx === activePieceIndex
                                      ? 'pointer'
                                      : 'default',
                                }}
                              />
                            )
                          }
                          const seg = notchLine(gp, notch)
                          if (!seg) return null
                          return (
                            <line
                              key={notch.id}
                              x1={seg.a.x}
                              y1={seg.a.y}
                              x2={seg.b.x}
                              y2={seg.b.y}
                              stroke={stroke}
                              strokeWidth={isSel ? 2.5 : isHovered ? 2 : 1.5}
                              strokeLinecap="round"
                              style={{
                                cursor:
                                  idx === activePieceIndex
                                    ? 'pointer'
                                    : 'default',
                              }}
                            />
                          )
                        })}
                        {(gp.darts ?? []).map((dart) => {
                          const wedge = dartWedge(gp, dart)
                          if (!wedge) return null
                          const d = `M ${wedge.apex.x} ${wedge.apex.y} L ${wedge.leg1.x} ${wedge.leg1.y} L ${wedge.dartPoint.x} ${wedge.dartPoint.y} L ${wedge.leg2.x} ${wedge.leg2.y} Z`
                          const isSel =
                            idx === activePieceIndex &&
                            selectedDartId === dart.id
                          return (
                            <path
                              key={dart.id}
                              d={d}
                              fill={
                                isSel
                                  ? 'var(--color-accent)'
                                  : 'var(--color-surface)'
                              }
                              fillOpacity={0.4}
                              stroke={
                                isSel
                                  ? 'var(--color-accent)'
                                  : 'var(--color-drawing)'
                              }
                              strokeWidth={isSel ? 2 : 1}
                              style={{
                                cursor:
                                  idx === activePieceIndex
                                    ? 'pointer'
                                    : 'default',
                              }}
                            />
                          )
                        })}
                        <PieceCanvasLabel piece={gp} grain={grain} sizeLabel={sizeLabelFor(gp, grading.baseSize, viewSize)} upp={upp} />
                      </g>
                    )
                  })}
                  {isEditingBase &&
                    selectedSegment &&
                    gradedPiece.points.length >= 2 &&
                    (() => {
                      const n = gradedPiece.points.length
                      const segCount = gradedPiece.closed ? n : n - 1
                      if (segCount <= 0) return null
                      const i = selectedSegment.index
                      if (i < 0 || i >= segCount) return null
                      const a = gradedPiece.points[i]
                      const b = gradedPiece.points[(i + 1) % n]
                      const useCurve = !!a.curve?.out && !!b.curve?.in
                      const d =
                        useCurve && a.curve && b.curve
                          ? `M ${a.x} ${a.y} C ${a.curve.out.x} ${a.curve.out.y} ${b.curve.in.x} ${b.curve.in.y} ${b.x} ${b.y}`
                          : `M ${a.x} ${a.y} L ${b.x} ${b.y}`
                      return (
                        <path
                          d={d}
                          fill="none"
                          stroke="var(--color-accent)"
                          strokeWidth={4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ pointerEvents: 'none' }}
                          aria-hidden
                        />
                      )
                    })()}
                  {showDimensions && (
                    <g>
                      {(() => {
                        // Longest edges first, so when labels would collide the short edge's one
                        // is the one left out (zoom in to see it).
                        const placed: Array<{ minX: number; maxX: number; minY: number; maxY: number }> = []
                        const order = [...dimensionLabels].sort((p, q) => q.len - p.len)
                        const shown = new Map<number, XY>()
                        for (const d of order) {
                          const hw = (d.label.length * 3.1 + 3) * upp
                          const hh = 7 * upp
                          // Too short on screen to carry its own label.
                          if (d.len < hw * 1.2) continue
                          // Inside the piece, clear of the line; slide along the edge if that lands
                          // on the piece's name label, a dart or another measurement.
                          const placeAt = (q: { x: number; y: number; nx: number; ny: number }) => {
                            const off = (5 + Math.abs(q.nx) * d.label.length * 3 + Math.abs(q.ny) * 6) * upp
                            return { x: q.x + q.nx * off, y: q.y + q.ny * off }
                          }
                          const boxOf = (q: XY) => ({ minX: q.x - hw, maxX: q.x + hw, minY: q.y - hh, maxY: q.y + hh })
                          const overlaps = (q: XY, list: typeof placed) => {
                            const b = boxOf(q)
                            return list.some((o) => b.maxX > o.minX && b.minX < o.maxX && b.maxY > o.minY && b.minY < o.maxY)
                          }
                          const cands = d.samples.map(placeAt)
                          // No room inside: just outside the edge, beyond the seam allowance.
                          const sa =
                            gradedPiece.seamAllowance?.perSegment?.[d.i] ??
                            gradedPiece.seamAllowance?.defaultMm ??
                            gradedPiece.seamAllowanceMm ??
                            0
                          const outside = d.samples.slice(0, 3).map((q) => {
                            const off = (5 + Math.abs(q.nx) * d.label.length * 3 + Math.abs(q.ny) * 6) * upp + sa
                            return { x: q.x - q.nx * off, y: q.y - q.ny * off }
                          })
                          const pos =
                            cands.find((q) => !overlaps(q, labelObstacles) && !overlaps(q, placed)) ??
                            outside.find((q) => !overlaps(q, labelObstacles) && !overlaps(q, placed)) ??
                            cands.find((q) => !overlaps(q, placed))
                          if (!pos) continue
                          placed.push(boxOf(pos))
                          shown.set(d.i, pos)
                        }
                        return dimensionLabels.filter((d) => shown.has(d.i)).map((d) => ({ d, pos: shown.get(d.i)! }))
                      })().map(({ d, pos }) => {
                        return (
                        <text
                          key={`dim-${d.i}`}
                          x={pos.x}
                          y={pos.y}
                          dominantBaseline="middle"
                          fontSize={10 * upp}
                          fontFamily="'IBM Plex Mono', Consolas, Menlo, ui-monospace, monospace"
                          textAnchor="middle"
                          fill="var(--color-text-muted)"
                          stroke="var(--color-surface)"
                          strokeWidth={4 * upp}
                          paintOrder="stroke"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            if (!isEditingBase) {
                              setMessage(tr('Lengths are changed on the base size — switch the size picker back to it first.'), 3500)
                              return
                            }
                            setSelectedDimSeg(d.i)
                            const r = e.currentTarget.getBoundingClientRect()
                            setDimAnchor({ x: r.left, y: r.bottom - 10 })
                          }}
                          onPointerDown={(e) => e.stopPropagation()}
                          style={{ cursor: 'pointer', userSelect: 'none' }}
                        >
                          {d.label}
                        </text>
                        )
                      })}
                    </g>
                  )}
                  {snapIndicator && (
                    <circle
                      cx={snapIndicator.x}
                      cy={snapIndicator.y}
                      r={6 * upp}
                      fill="none"
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      aria-hidden
                    />
                  )}
                  {measureLine && (
                    <g aria-hidden style={{ pointerEvents: 'none' }}>
                      <line
                        x1={measureLine.a.x}
                        y1={measureLine.a.y}
                        x2={measureLine.b.x}
                        y2={measureLine.b.y}
                        stroke="var(--color-accent)"
                        strokeWidth={2}
                        strokeDasharray="6 4"
                      />
                      <circle
                        cx={measureLine.a.x}
                        cy={measureLine.a.y}
                        r={3 * upp}
                        fill="var(--color-accent)"
                      />
                      <circle
                        cx={measureLine.b.x}
                        cy={measureLine.b.y}
                        r={3 * upp}
                        fill="var(--color-accent)"
                      />
                      <text
                        x={(measureLine.a.x + measureLine.b.x) / 2}
                        y={(measureLine.a.y + measureLine.b.y) / 2 - 6}
                        fontSize={12 * upp}
                        fontFamily="'IBM Plex Mono', Consolas, Menlo, ui-monospace, monospace"
                        textAnchor="middle"
                        fill="var(--color-accent)"
                        stroke="var(--color-surface)"
                        strokeWidth={4 * upp}
                        paintOrder="stroke"
                      >
                        {formatLengthMm(
                          Math.hypot(
                            measureLine.b.x - measureLine.a.x,
                            measureLine.b.y - measureLine.a.y
                          ),
                          settings.units
                        )}
                      </text>
                    </g>
                  )}
                  {compassState && (
                    <g aria-hidden style={{ pointerEvents: 'none' }}>
                      <circle
                        cx={compassState.center.x}
                        cy={compassState.center.y}
                        r={compassState.radius}
                        fill="none"
                        stroke="var(--color-accent)"
                        strokeWidth={1.5}
                        strokeDasharray="6 4"
                      />
                      <circle
                        cx={compassState.center.x}
                        cy={compassState.center.y}
                        r={3 * upp}
                        fill="var(--color-accent)"
                      />
                      {'center2' in compassState && (
                        <>
                          <circle
                            cx={compassState.center2.x}
                            cy={compassState.center2.y}
                            r={compassState.radius2}
                            fill="none"
                            stroke="var(--color-accent)"
                            strokeWidth={1}
                            strokeDasharray="4 3"
                          />
                          <circle
                            cx={compassState.center2.x}
                            cy={compassState.center2.y}
                            r={2 * upp}
                            fill="var(--color-accent)"
                          />
                        </>
                      )}
                    </g>
                  )}
                  {rectangleDraft && (
                    <rect
                      x={Math.min(rectangleDraft.from.x, rectangleDraft.to.x)}
                      y={Math.min(rectangleDraft.from.y, rectangleDraft.to.y)}
                      width={Math.abs(
                        rectangleDraft.to.x - rectangleDraft.from.x
                      )}
                      height={Math.abs(
                        rectangleDraft.to.y - rectangleDraft.from.y
                      )}
                      fill="rgba(14,165,164,0.08)"
                      stroke="var(--color-accent)"
                      strokeWidth={1.5}
                      strokeDasharray="6 4"
                      style={{ pointerEvents: 'none' }}
                      aria-hidden
                    />
                  )}
                  {lineDraft && (
                    <line
                      x1={lineDraft.from.x}
                      y1={lineDraft.from.y}
                      x2={lineDraft.to.x}
                      y2={lineDraft.to.y}
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      style={{ pointerEvents: 'none' }}
                      aria-hidden
                    />
                  )}
                  {marquee && (
                    <rect
                      x={Math.min(marquee.a.x, marquee.b.x)}
                      y={Math.min(marquee.a.y, marquee.b.y)}
                      width={Math.abs(marquee.b.x - marquee.a.x)}
                      height={Math.abs(marquee.b.y - marquee.a.y)}
                      fill="rgba(14,165,164,0.10)"
                      stroke="var(--color-accent)"
                      strokeWidth={1.5}
                      strokeDasharray="6 4"
                      style={{ pointerEvents: 'none' }}
                      aria-hidden
                    />
                  )}
                  {gradedPiece.points.map((pt) => (
                    <g key={pt.id}>
                      {sharedRulePointIds.has(pt.id) && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={(HANDLE_R + 4) * upp}
                          fill="none"
                          stroke="var(--color-computed)"
                          strokeWidth={2}
                          strokeDasharray="3 2"
                          style={{ pointerEvents: 'none' }}
                          aria-hidden
                        >
                          <title>
                            {tr('Shares a grade rule with the selected point')}
                          </title>
                        </circle>
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={(HANDLE_R) * upp}
                        fill={
                          selectedPointId === pt.id
                            ? 'var(--color-accent)'
                            : selectedPointIds.includes(pt.id)
                              ? 'rgba(14,165,164,0.55)'
                              : 'var(--color-gray-500)'
                        }
                        stroke={
                          hoveredPointId === pt.id
                            ? 'var(--color-accent)'
                            : 'transparent'
                        }
                        strokeWidth={hoveredPointId === pt.id ? 2.5 : 0}
                        opacity={
                          hoveredPointId === pt.id &&
                          selectedPointId !== pt.id &&
                          !selectedPointIds.includes(pt.id)
                            ? 1
                            : undefined
                        }
                        className="cursor-move"
                      />
                    </g>
                  ))}
                  {isEditingBase &&
                    selectedPoint &&
                    selectedPoint.curve &&
                    (activeTool === 'curve' || activeTool === 'select') && (
                      <g aria-hidden>
                        <line
                          x1={selectedPoint.x}
                          y1={selectedPoint.y}
                          x2={selectedPoint.curve.in.x}
                          y2={selectedPoint.curve.in.y}
                          stroke="var(--color-accent)"
                          strokeWidth={1}
                          strokeDasharray="4 2"
                        />
                        <line
                          x1={selectedPoint.x}
                          y1={selectedPoint.y}
                          x2={selectedPoint.curve.out.x}
                          y2={selectedPoint.curve.out.y}
                          stroke="var(--color-accent)"
                          strokeWidth={1}
                          strokeDasharray="4 2"
                        />
                        <circle
                          cx={selectedPoint.curve.in.x}
                          cy={selectedPoint.curve.in.y}
                          r={HANDLE_HIT_R * upp}
                          fill="var(--color-accent)"
                          fillOpacity={0.4}
                          stroke="var(--color-accent)"
                          strokeWidth={1.5}
                          className="cursor-move"
                        />
                        <circle
                          cx={selectedPoint.curve.out.x}
                          cy={selectedPoint.curve.out.y}
                          r={HANDLE_HIT_R * upp}
                          fill="var(--color-accent)"
                          fillOpacity={0.4}
                          stroke="var(--color-accent)"
                          strokeWidth={1.5}
                          className="cursor-move"
                        />
                      </g>
                    )}
                  {(annotations?.length ?? 0) > 0 && (
                    <g
                      aria-label={tr('Annotations')}
                      style={{ pointerEvents: 'none' }}
                    >
                      {annotations.map((a) => {
                        if (a.kind === 'text') {
                          return (
                            <text
                              key={a.id}
                              x={a.x}
                              y={a.y}
                              fontSize={12 * upp}
                              fill="var(--color-drawing)"
                              stroke="var(--color-surface)"
                              strokeWidth={3 * upp}
                              paintOrder="stroke"
                            >
                              {a.text}
                            </text>
                          )
                        }
                        const mid = {
                          x: (a.from.x + a.to.x) / 2,
                          y: (a.from.y + a.to.y) / 2,
                        }
                        return (
                          <g key={a.id}>
                            <line
                              x1={a.from.x}
                              y1={a.from.y}
                              x2={a.to.x}
                              y2={a.to.y}
                              stroke="var(--color-drawing)"
                              strokeWidth={1.5}
                            />
                            {a.text && (
                              <text
                                x={mid.x}
                                y={mid.y}
                                fontSize={12 * upp}
                                fill="var(--color-drawing)"
                                stroke="var(--color-surface)"
                                strokeWidth={3 * upp}
                                paintOrder="stroke"
                              >
                                {a.text}
                              </text>
                            )}
                          </g>
                        )
                      })}
                    </g>
                  )}
                </PatternCanvas>
              </div>
            </CanvasErrorBoundary>
          </div>

          {!inEditorShell && (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col panel-chrome overflow-hidden">
              <div
                className="flex-1 min-h-0 overflow-auto p-4"
                style={{ scrollbarGutter: 'stable' }}
              >
                {pieceInspectorBody}
              </div>
              {pieceInspectorFooter}
            </div>
          )}
          {inEditorShell &&
            pieceSlot &&
            createPortal(
              <>
                {pieceInspectorBody}
                {pieceInspectorFooter}
              </>,
              pieceSlot
            )}
        </div>
      )}
      <ConfirmDialog
        open={confirmAction !== null}
        title={tr('Remove piece')}
        message={tr('Remove this piece? This cannot be undone.')}
        confirmLabel={tr('Remove')}
        variant="destructive"
        onConfirm={() => {
          if (confirmAction === 'remove-piece') {
            pushSnapshot(pieces, grading)
            setPieces((prev) => prev.filter((_, i) => i !== activePieceIndex))
            setActivePieceIndex((prev) => Math.max(0, prev - 1))
          }
          setConfirmAction(null)
        }}
        onCancel={() => setConfirmAction(null)}
      />
      <ConfirmDialog
        open={compassIntersectionChoice !== null}
        title={tr('Two intersections')}
        message={tr('Which intersection do you want to use?')}
        confirmLabel={tr('Use first')}
        secondaryConfirmLabel={tr('Use second')}
        variant="primary"
        onConfirm={() => {
          if (compassIntersectionChoice == null) return
          const { pt0 } = compassIntersectionChoice
          if (isEditingBase) {
            pushSnapshot(pieces, grading)
            const newId = createPointId()
            setPiece((p) => ({
              ...p,
              points: [...p.points, { id: newId, x: pt0.x, y: pt0.y }],
            }))
            setSelectedPointId(newId)
            setSelectedPointIds([newId])
          }
          setCompassState(null)
          setMessage(tr('Point added.'), 1200)
          setCompassIntersectionChoice(null)
        }}
        onSecondaryConfirm={() => {
          if (compassIntersectionChoice == null) return
          const { pt1 } = compassIntersectionChoice
          if (isEditingBase) {
            pushSnapshot(pieces, grading)
            const newId = createPointId()
            setPiece((p) => ({
              ...p,
              points: [...p.points, { id: newId, x: pt1.x, y: pt1.y }],
            }))
            setSelectedPointId(newId)
            setSelectedPointIds([newId])
          }
          setCompassState(null)
          setMessage(tr('Point added.'), 1200)
          setCompassIntersectionChoice(null)
        }}
        onCancel={() => {
          setCompassState(null)
          setCompassIntersectionChoice(null)
        }}
      />
      {promptState != null && (
        <PromptDialog
          open={true}
          title={promptState.title}
          message={promptState.message}
          defaultValue={promptState.defaultValue}
          placeholder={promptState.placeholder}
          submitLabel={promptState.submitLabel}
          onSubmit={(v) => promptState.onSubmit(v)}
          onCancel={() => promptState.onCancel()}
          validate={promptState.validate}
        />
      )}
      <DialogShell
        open={validateOpen && !!validationResult}
        onClose={() => {
          setValidateOpen(false)
          setValidationResult(null)
        }}
        header={tr('Check pattern')}
        maxWidth="max-w-lg"
      >
        <ValidationPanel
          result={validationResult}
          showValidateButton={false}
          onJumpToIssue={(issue: ValidationIssue) => {
            if (!issue.pieceId) return
            focusPiece(issue.pieceId, { segmentIndex: issue.segmentIndex, pointId: issue.targetId ?? undefined })
            setValidateOpen(false)
            setValidationResult(null)
          }}
        />
      </DialogShell>
      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={openedPattern?.name ?? tr('Pattern')}
        pieces={(viewSize === grading.baseSize ? pieces : gradedPieces).filter(
          (_, idx) => isPieceVisible(pieces[idx] as PatternPiece)
        )}
        grading={grading}
        basePieces={pieces.filter((p) => isPieceVisible(p))}
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
        defaultIncludeSeamAllowance={true}
        patternNotes={openedPattern?.notes}
      />
      <PrintPreviewDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={openedPattern?.name ?? tr('Pattern')}
        pieces={pieces.filter((p) => isPieceVisible(p))}
        grading={grading}
        sizeName={viewSize}
        sizes={grading.sizes}
        defaultPaperSize={settings.export.paperSize}
        defaultScalePercent={settings.export.scalePercent}
      />
      <AddPieceDialog
        open={addPieceOpen}
        pieces={pieces}
        onClose={() => setAddPieceOpen(false)}
        onDrawOwn={addPieceAction}
        onAdd={(newPiece, sizedTo) => {
          pushSnapshot(pieces, grading)
          // Beside everything else, top-aligned, so it lands in view and on nothing.
          const all = pieces.length ? getBoundsForPieces(pieces) : { minX: 0, minY: 0, maxX: -60, maxY: 0 }
          const b = getBounds(newPiece)
          const placed: PatternPiece = { ...translatePiece(newPiece, all.maxX + 60 - b.minX, all.minY - b.minY), sizedTo }
          setPieces((prev) => [...prev, placed])
          // A band sized to the waist or neckline grows and shrinks with it in every size.
          if (sizedTo && grading.sizes.length > 1) setGrading(gradeBandToEdge(placed, pieces, grading, sizedTo))
          setActivePieceIndex(pieces.length)
          setMessage(tr('{0} added. Undo with Ctrl+Z.', tName(placed.name)), 3000)
        }}
      />
      <OpeningDialog
        open={openingPieceId != null}
        piece={pieces.find((p) => p.id === openingPieceId) ?? null}
        grading={grading}
        onClose={() => setOpeningPieceId(null)}
        onApply={(result, message) => {
          const idx = pieces.findIndex((p) => p.id === openingPieceId)
          if (idx < 0) return
          pushSnapshot(pieces, grading)
          setPieces((prev) => prev.map((p, i) => (i === idx ? result.piece : p)))
          setGrading(result.grading)
          setMessage(message, 7000)
        }}
      />
      <FacingDialog
        open={facingPieceId != null}
        piece={pieces.find((p) => p.id === facingPieceId) ?? null}
        initialSegments={
          facingPieceId === piece?.id
            ? selectedSegmentIndices.length
              ? selectedSegmentIndices
              : selectedSegment
                ? [selectedSegment.index]
                : []
            : []
        }
        onClose={() => setFacingPieceId(null)}
        onCreate={(result, edge, widthMm) => {
          const idx = pieces.findIndex((p) => p.id === facingPieceId)
          if (idx < 0) return
          const src = pieces[idx]
          pushSnapshot(pieces, grading)
          // Beside all pieces, so it doesn't land on top of the garment.
          const all = getBoundsForPieces(pieces)
          const fb = getBounds(result.piece)
          const dx = all.maxX + 60 - fb.minX
          const dy = getBounds(src).minY - fb.minY
          const moved: PatternPiece = {
            ...translatePiece(result.piece, dx, dy),
            facingOf: { pieceId: src.id, startPointId: src.points[edge.start].id, count: edge.count, widthMm },
          }
          setPieces((prev) => {
            const next = [...prev]
            next.splice(idx + 1, 0, moved)
            return next
          })
          if (grading.sizes.length > 1) setGrading(gradeFacing(src, edge, widthMm, moved, grading))
          setActivePieceIndex(idx + 1)
          setMessage(
            result.warnings.length ? tr('{0} added. {1}', tName(moved.name), result.warnings[0]) : tr('{0} added. Undo with Ctrl+Z.', tName(moved.name)),
            result.warnings.length ? 9000 : 3500,
          )
        }}
      />
      <ChangeMeasurementsDialog
        open={measurementsOpen && draftedFromMeasurements}
        onClose={() => setMeasurementsOpen(false)}
        pieces={pieces}
        grading={grading}
        onApply={(result, message) => {
          pushSnapshot(pieces, grading)
          setPieces(result.pieces)
          setGrading(result.grading)
          setMessage(message, 6000)
        }}
      />
      <SizesDialog
        open={sizesOpen}
        onClose={() => setSizesOpen(false)}
        pieces={pieces}
        grading={grading}
        onApply={(next, message) => {
          pushSnapshot(pieces, grading)
          setGrading(next)
          if (!next.sizes.includes(viewSize)) setViewSize(next.baseSize)
          setMessage(message, 4000)
        }}
      />
      {projectorOpen && (
        <ProjectorView pieces={visibleGradedPieces} units={settings.units} onClose={() => setProjectorOpen(false)} />
      )}
      {sewingGuideOpen && (
        <SewingGuideDialog
          open
          onClose={() => setSewingGuideOpen(false)}
          guide={sewingGuide(grading.draftSource, grading.baseSize, pieces, settings.units)}
          title={openedPattern?.name ?? tr('Pattern')}
          units={settings.units}
        />
      )}
      {preview3dOpen && (
        <Suspense fallback={null}>
          <ThreeDPreviewDialog
            open
            onClose={() => setPreview3dOpen(false)}
            title={openedPattern?.name ?? tr('Pattern')}
            pieces={preview3dPieces}
            measurements={preview3dMeasurements}
            sizeName={viewSize}
          />
        </Suspense>
      )}
      <DialogShell
        open={historyDrawerOpen}
        onClose={() => setHistoryDrawerOpen(false)}
        header={tr('Version history')}
        maxWidth="max-w-2xl"
      >
        <VersionHistoryPanel
          snapshots={snapshots}
          loading={snapshotsLoading}
          currentProject={{
            version: 1,
            pieces,
            grading,
            layers,
            annotations,
            seams,
            metadata: {
              name: openedPattern?.name ?? '',
              description: openedPattern?.description ?? '',
            },
          }}
          onCreate={() => {
            if (!openedPattern?.id) {
              setMessage(
                tr('Save the pattern once first — then copies can be kept.'),
                2600
              )
              return
            }
            const snapshot = createSnapshot(
              openedPattern.id,
              {
                ...(parametricUpgraded
                  ? buildParametricMirror(pieces, grading)
                  : { version: 1 as const }),
                pieces,
                grading,
                layers,
                annotations,
                seams,
                metadata: {
                  name: openedPattern.name,
                  description: openedPattern.description ?? '',
                },
              },
              tr('Kept by hand')
            )
            addSnapshot(snapshot)
              .then(() => refreshSnapshots(openedPattern.id))
              .then(() => setMessage(tr('Copy kept in Version history.'), 1800))
              .catch((e) =>
                setMessage(
                  e instanceof Error ? e.message : tr('Failed to save snapshot.'),
                  3000
                )
              )
          }}
          onRestore={(snapshot) => {
            pushSnapshot(pieces, grading)
            setPieces(snapshot.project.pieces)
            setGrading(snapshot.project.grading)
            if (snapshot.project.layers) setLayers(snapshot.project.layers)
            if (snapshot.project.annotations)
              setAnnotations(snapshot.project.annotations)
            if (snapshot.project.seams) setSeams(snapshot.project.seams)
            setActivePieceIndex((i) =>
              Math.min(i, Math.max(0, snapshot.project.pieces.length - 1))
            )
            setHistoryDrawerOpen(false)
            setMessage(tr('Older version restored — undo (Ctrl+Z) to go back.'), 3500)
          }}
          onDelete={(snapshot) => {
            const patternId = openedPattern?.id
            removeSnapshot(snapshot.id)
              .then(() => {
                if (patternId) return refreshSnapshots(patternId)
              })
              .catch(() => {})
            setSnapshots((prev) => prev.filter((s) => s.id !== snapshot.id))
          }}
        />
      </DialogShell>
    </div>
  )
}
