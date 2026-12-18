/**
 * Multi-size support for patterns drafted from measurements.
 *
 * The block is re-drafted for each new size; for every point, the difference between that
 * draft and the base-size draft becomes the size's grading delta. Deltas are applied to the
 * pattern as it is *now*, so adjustments made by hand to the base size (a lengthened hem,
 * a reshaped curve) carry over to all sizes — the way a pattern maker grades a modified block.
 */
import type { DraftSource, GradingTable, PatternPiece, PathPoint, PointGradingDeltas } from '../../types/visual'
import { getBlock, type BlockId } from './index'
import { boundsOf, translatePiece } from './draftKit'
import { STANDARD_SIZES, type BodyMeasurements } from './bodyMeasurements'
import { t } from '../../i18n'

export interface NewSize {
  name: string
  measurements: BodyMeasurements
}

export interface AddSizesResult {
  grading: GradingTable
  /** Names of pieces that couldn't be sized because their outline was changed (points added or removed). */
  skippedPieces: string[]
}

/** Sorts size names: numbers numerically, then everything else in the given order. */
export function sortSizeNames(names: string[]): string[] {
  const num = (s: string) => (/^\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : null)
  return [...names].sort((a, b) => {
    const na = num(a)
    const nb = num(b)
    if (na != null && nb != null) return na - nb
    if (na != null) return -1
    if (nb != null) return 1
    return 0
  })
}

function draftPieces(source: DraftSource, m: Record<string, number>): PatternPiece[] {
  const block = getBlock(source.blockId as BlockId)
  return block.draft(m as BodyMeasurements, source.options)
}

function addPointDeltas(out: PointGradingDeltas, current: PathPoint[], base: PathPoint[], sized: PathPoint[]) {
  for (let i = 0; i < current.length; i++) {
    const dx = sized[i].x - base[i].x
    const dy = sized[i].y - base[i].y
    if (Math.abs(dx) > 1e-6 || Math.abs(dy) > 1e-6) out[current[i].id] = { dx, dy }
  }
}

/** True when the pattern can get more sizes by re-drafting (it was drafted from measurements). */
export function canDraftMoreSizes(pieces: PatternPiece[], grading: GradingTable): boolean {
  const src = grading.draftSource
  return Boolean(src && src.measurementsBySize[grading.baseSize] && pieces.some((p) => p.draftRef?.blockId === src.blockId))
}

export function addDraftedSizes(pieces: PatternPiece[], grading: GradingTable, sizes: NewSize[]): AddSizesResult {
  const src = grading.draftSource
  if (!src) throw new Error(t('This pattern was not drafted from measurements.'))
  const baseM = src.measurementsBySize[grading.baseSize]
  if (!baseM) throw new Error(`No measurements stored for the base size ${grading.baseSize}.`)
  const baseDraft = draftPieces(src, baseM)
  const skipped = new Set<string>()
  const deltas = { ...grading.deltas }
  const measurementsBySize = { ...src.measurementsBySize }
  const names = new Set(grading.sizes)

  for (const size of sizes) {
    const name = size.name.trim()
    if (!name || name === grading.baseSize) continue
    const sized = draftPieces(src, size.measurements)
    const d: PointGradingDeltas = {}
    for (const piece of pieces) {
      const ref = piece.draftRef
      if (!ref || ref.blockId !== src.blockId) continue
      const bp = baseDraft[ref.index]
      const sp0 = sized[ref.index]
      // Each size is drafted as a whole sheet with its pieces side by side, so a bigger front
      // pushes the back further along. Line the sized piece up on the base piece's top-left
      // corner (where the sheet layout puts every piece) so only its shape is graded and the
      // sizes nest on centre front/back.
      let sp = sp0
      if (bp && sp0) {
        const bb = boundsOf(bp)
        const sb = boundsOf(sp0)
        sp = translatePiece(sp0, bb.minX - sb.minX, bb.minY - sb.minY)
      }
      if (!bp || !sp || bp.points.length !== piece.points.length || sp.points.length !== bp.points.length) {
        skipped.add(piece.name || 'Piece')
        continue
      }
      addPointDeltas(d, piece.points, bp.points, sp.points)
      const ip = piece.internalPaths ?? []
      ip.forEach((path, k) => {
        const b = bp.internalPaths?.[k]
        const s = sp.internalPaths?.[k]
        if (b && s && b.length === path.length && s.length === path.length) addPointDeltas(d, path, b, s)
      })
      const ann = piece.pieceAnnotations ?? []
      ann.forEach((a, k) => {
        const b = bp.pieceAnnotations?.[k]
        const s = sp.pieceAnnotations?.[k]
        if (b && s && b.text === a.text) {
          const dx = s.x - b.x
          const dy = s.y - b.y
          if (dx || dy) d[a.id] = { dx, dy }
        }
      })
    }
    deltas[name] = d
    measurementsBySize[name] = { ...size.measurements }
    names.add(name)
  }

  return {
    grading: {
      ...grading,
      sizes: sortSizeNames([...names]),
      deltas,
      draftSource: { ...src, measurementsBySize },
    },
    skippedPieces: [...skipped],
  }
}

/** Removes a non-base size and everything stored for it. */
export function removeSize(grading: GradingTable, name: string): GradingTable {
  if (name === grading.baseSize) return grading
  const deltas = { ...grading.deltas }
  delete deltas[name]
  let draftSource = grading.draftSource
  if (draftSource) {
    const measurementsBySize = { ...draftSource.measurementsBySize }
    delete measurementsBySize[name]
    draftSource = { ...draftSource, measurementsBySize }
  }
  return { ...grading, sizes: grading.sizes.filter((s) => s !== name), deltas, draftSource }
}

/**
 * Builds the pieces and grading for a freshly drafted pattern, recording where it came from
 * so more sizes can be drafted later.
 */
export function createDraftedPattern(
  blockId: BlockId,
  sizeName: string,
  measurements: BodyMeasurements,
  options: DraftSource['options']
): { pieces: PatternPiece[]; grading: GradingTable } {
  const pieces = getBlock(blockId)
    .draft(measurements, options)
    .map((p, index) => ({ ...p, labelSize: sizeName, draftRef: { blockId, index } }))
  const grading: GradingTable = {
    baseSize: sizeName,
    sizes: [sizeName],
    deltas: {},
    draftSource: { blockId, options: { ...options }, measurementsBySize: { [sizeName]: { ...measurements } } },
  }
  return { pieces, grading }
}

/**
 * A garment drafted in every standard size (EU 34–54), the base size editable and the rest
 * graded from it: the "buy a multi-size pattern" starting point.
 */
export function createStandardSizedPattern(
  blockId: BlockId,
  options: DraftSource['options'] = { seamMm: 15, hemMm: 30 },
  baseSizeId = '40'
): { pieces: PatternPiece[]; grading: GradingTable } {
  const base = STANDARD_SIZES.find((s) => s.id === baseSizeId) ?? STANDARD_SIZES[0]
  const { pieces, grading } = createDraftedPattern(blockId, base.id, base.m, options)
  const others = STANDARD_SIZES.filter((s) => s.id !== base.id).map((s) => ({ name: s.id, measurements: s.m }))
  return { pieces, grading: addDraftedSizes(pieces, grading, others).grading }
}

export interface RedraftResult {
  pieces: PatternPiece[]
  grading: GradingTable
  /** Pieces left as they were because their outline was changed by hand (points added or removed). */
  skippedPieces: string[]
}

/**
 * New measurements for the base size of a drafted pattern ("my waist changed", "I measured the
 * hip wrong"). The block is drafted again with the old and the new numbers; every point, curve
 * handle, grainline, dart and label then moves by the difference between the two drafts. Hand
 * changes made since drafting (a lengthened hem, a moved notch, a reshaped curve, pieces moved
 * on the sheet) are kept. Other drafted sizes are graded again from the new base.
 */
export function redraftBaseSize(
  pieces: PatternPiece[],
  grading: GradingTable,
  measurements: BodyMeasurements
): RedraftResult {
  const src = grading.draftSource
  if (!src) throw new Error(t('This pattern was not drafted from measurements.'))
  const oldM = src.measurementsBySize[grading.baseSize]
  if (!oldM) throw new Error(`No measurements stored for the base size ${grading.baseSize}.`)
  const oldDraft = draftPieces(src, oldM)
  const newDraft = draftPieces(src, measurements)
  const skipped = new Set<string>()

  const shift = (p: PathPoint, o: PathPoint, n: PathPoint): PathPoint => {
    const dx = n.x - o.x
    const dy = n.y - o.y
    const moved: PathPoint = { ...p, x: p.x + dx, y: p.y + dy }
    if (p.curve) {
      // Follow the new draft's handles where both drafts have them; otherwise carry them along.
      const hin = o.curve && n.curve ? { x: n.curve.in.x - o.curve.in.x, y: n.curve.in.y - o.curve.in.y } : { x: dx, y: dy }
      const hout = o.curve && n.curve ? { x: n.curve.out.x - o.curve.out.x, y: n.curve.out.y - o.curve.out.y } : { x: dx, y: dy }
      moved.curve = {
        in: { x: p.curve.in.x + hin.x, y: p.curve.in.y + hin.y },
        out: { x: p.curve.out.x + hout.x, y: p.curve.out.y + hout.y },
      }
    }
    if (p.arc && o.arc && n.arc) moved.arc = { ...p.arc, radius: Math.max(0.1, p.arc.radius + n.arc.radius - o.arc.radius) }
    return moved
  }

  const nextPieces = pieces.map((piece) => {
    const ref = piece.draftRef
    if (!ref || ref.blockId !== src.blockId) return piece
    const op = oldDraft[ref.index]
    const np = newDraft[ref.index]
    if (!op || !np || op.points.length !== piece.points.length || np.points.length !== op.points.length) {
      skipped.add(piece.name || 'Piece')
      return piece
    }
    const next: PatternPiece = { ...piece, points: piece.points.map((p, i) => shift(p, op.points[i], np.points[i])) }
    if (piece.internalPaths) {
      next.internalPaths = piece.internalPaths.map((path, k) => {
        const o = op.internalPaths?.[k]
        const n = np.internalPaths?.[k]
        return o && n && o.length === path.length && n.length === path.length ? path.map((p, i) => shift(p, o[i], n[i])) : path
      })
    }
    if (piece.pieceAnnotations) {
      next.pieceAnnotations = piece.pieceAnnotations.map((a, k) => {
        const o = op.pieceAnnotations?.[k]
        const n = np.pieceAnnotations?.[k]
        return o && n && o.text === a.text ? { ...a, x: a.x + n.x - o.x, y: a.y + n.y - o.y } : a
      })
    }
    if (piece.grainLine && op.grainLine && np.grainLine) {
      const g = piece.grainLine
      next.grainLine = {
        from: { x: g.from.x + np.grainLine.from.x - op.grainLine.from.x, y: g.from.y + np.grainLine.from.y - op.grainLine.from.y },
        to: { x: g.to.x + np.grainLine.to.x - op.grainLine.to.x, y: g.to.y + np.grainLine.to.y - op.grainLine.to.y },
      }
    }
    if (piece.darts?.length && op.darts?.length === piece.darts.length && np.darts?.length === op.darts.length) {
      next.darts = piece.darts.map((d, k) => ({
        ...d,
        widthMm: Math.max(0, d.widthMm + np.darts![k].widthMm - op.darts![k].widthMm),
        lengthMm: Math.max(0, d.lengthMm + np.darts![k].lengthMm - op.darts![k].lengthMm),
      }))
    }
    return next
  })

  let nextGrading: GradingTable = {
    ...grading,
    draftSource: {
      ...src,
      measurementsBySize: { ...src.measurementsBySize, [grading.baseSize]: { ...measurements } },
    },
  }
  const others = grading.sizes
    .filter((s) => s !== grading.baseSize && src.measurementsBySize[s])
    .map((s) => ({ name: s, measurements: src.measurementsBySize[s] as unknown as BodyMeasurements }))
  if (others.length) {
    const regraded = addDraftedSizes(nextPieces, nextGrading, others)
    nextGrading = regraded.grading
    regraded.skippedPieces.forEach((n) => skipped.add(n))
  }
  return { pieces: nextPieces, grading: nextGrading, skippedPieces: [...skipped] }
}
