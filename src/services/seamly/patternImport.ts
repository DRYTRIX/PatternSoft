/**
 * Opens Seamly2D (`.sm2d`) and Valentina (`.val`) pattern files as PatternSoft pieces.
 *
 * Both apps draft with tools: each point, curve or operation is computed from earlier ones with
 * formulas over the body measurements. This replays those tools for one set of measurements
 * (the person's `.smis` / `.vit` file, or the base size of a multisize `.smms` / `.vst`) and
 * turns each pattern piece's outline into a PatternSoft piece, curves included, in mm.
 *
 * What comes across: the piece outlines with their curves, names, seam allowance width, cut
 * count and fold. What doesn't: the formulas themselves (the pieces are fixed shapes for these
 * measurements), notches, internal paths, labels and the few rare tools listed in `skipped`.
 * A piece that depends on a tool that couldn't be computed is left out and named in the result.
 */

import type { PathPoint, PatternPiece } from '../../types/visual'
import { createPieceId, createPointId } from '../../types/visual'
import { evaluateFormula, FormulaError } from './formula'
import {
  angleOf,
  arcCubics,
  atLength,
  circleCircle,
  curveCurveIntersections,
  curveLength,
  curveLineIntersections,
  dist,
  foot,
  lineCircle,
  lineIntersection,
  mirror,
  nearest,
  polar,
  reverseCurve,
  rotate,
  splitCurveAt,
  type Cubic,
  type P,
} from './geometry'

export type SeamlyUnit = 'mm' | 'cm' | 'inch'
const MM: Record<SeamlyUnit, number> = { mm: 1, cm: 10, inch: 25.4 }

export class SeamlyImportError extends Error {}

function parseUnit(raw: string | null | undefined): SeamlyUnit | null {
  const u = (raw ?? '').trim().toLowerCase()
  if (u === 'mm' || u === 'cm') return u
  if (u === 'inch' || u === 'in') return 'inch'
  return null
}

function parseXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new SeamlyImportError('The file is not valid XML.')
  return doc
}

const kids = (el: Element, tag?: string): Element[] => Array.from(el.children).filter((c) => !tag || c.nodeName === tag)
const kid = (el: Element, tag: string): Element | null => kids(el, tag)[0] ?? null

// ─── Measurements ───────────────────────────────────────────────────────────

export interface SeamlyMeasurements {
  unit: SeamlyUnit
  /** Values in the file's unit; formulas already worked out. */
  values: Map<string, number>
  multisize: boolean
}

/** Reads `.smis`, `.vit` (one person) or `.smms`, `.vst` (multisize: the base size is used). */
export function readSeamlyMeasurements(xml: string): SeamlyMeasurements {
  const root = parseXml(xml).documentElement
  const kind = root.nodeName
  if (!['smis', 'vit', 'smms', 'vst'].includes(kind)) throw new SeamlyImportError('This is not a Seamly2D or Valentina measurement file.')
  const multisize = kind === 'smms' || kind === 'vst'
  const unit = parseUnit(kid(root, 'unit')?.textContent) ?? 'cm'
  const values = new Map<string, number>()
  if (multisize) {
    const size = Number(kid(root, 'size')?.getAttribute('base'))
    const height = Number(kid(root, 'height')?.getAttribute('base'))
    if (Number.isFinite(size)) values.set('size', size)
    if (Number.isFinite(height)) values.set('height', height)
  }
  const raw: [string, string][] = []
  for (const m of Array.from(kid(root, 'body-measurements')?.getElementsByTagName('m') ?? [])) {
    const name = m.getAttribute('name')
    const value = m.getAttribute(multisize ? 'base' : 'value')
    if (name && value != null) raw.push([name, value.replace(',', '.')])
  }
  // Values can be formulas over other measurements, in any order: settle them in passes.
  let pending = raw
  for (let pass = 0; pass < 10 && pending.length; pass++) {
    const next: [string, string][] = []
    for (const [name, value] of pending) {
      try {
        values.set(name, evaluateFormula(value, (n) => values.get(n)))
      } catch {
        next.push([name, value])
      }
    }
    if (next.length === pending.length) break
    pending = next
  }
  return { unit, values, multisize }
}

// ─── The pattern file ───────────────────────────────────────────────────────

export interface SeamlyPatternInfo {
  unit: SeamlyUnit
  /** The measurement file the pattern was made with, as stored (often a relative path). */
  measurementsPath: string | null
  /** Measurement names the formulas use (standard ones and `@custom` ones). */
  measurementNames: string[]
}

const FORMULA_ATTRS = ['length', 'angle', 'formula', 'radius', 'radius1', 'radius2', 'angle1', 'angle2', 'length1', 'length2', 'c1Radius', 'c2Radius', 'cRadius', 'width', 'rotationAngle']
const KNOWN_CONSTANTS: Record<string, true> = { _pi: true, _e: true }

const INTERNAL = /^(Line_|AngleLine_|Spl_|SplPath_|Arc_|ElArc_|Angle1|Angle2|C1Length|C2Length|Radius|Seg_|CurrentLength$|CurrentSeamAllowance$)/

function patternRoot(xml: string): Element {
  const root = parseXml(xml).documentElement
  if (root.nodeName !== 'pattern') throw new SeamlyImportError('This is not a Seamly2D or Valentina pattern file.')
  return root
}

function blocks(root: Element): Element[] {
  return kids(root).filter((c) => c.nodeName === 'draw' || c.nodeName === 'draftBlock')
}

function variableElements(root: Element): Element[] {
  return [...kids(root, 'increments'), ...kids(root, 'variables')].flatMap((s) => kids(s))
}

/** Unit, measurement file and the measurement names a pattern needs, without drafting it. */
export function readSeamlyPatternInfo(xml: string): SeamlyPatternInfo {
  const root = patternRoot(xml)
  const unit = parseUnit(kid(root, 'unit')?.textContent) ?? 'cm'
  const measurementsPath = kid(root, 'measurements')?.textContent?.trim() || null
  const names = new Set<string>()
  // Only formula attributes can name measurements.
  for (const el of Array.from(root.getElementsByTagName('*'))) {
    for (const attr of FORMULA_ATTRS) {
      const value = el.getAttribute(attr)
      if (!value) continue
      for (const m of value.matchAll(/[@#]?[\p{L}_][\p{L}\p{N}_]*/gu)) {
        const n = m[0]
        if (value[(m.index ?? 0) + n.length] === '(' || n.startsWith('#') || INTERNAL.test(n) || n in KNOWN_CONSTANTS) continue
        names.add(n)
      }
    }
  }
  // Names defined by the pattern itself are not measurements.
  for (const v of variableElements(root)) names.delete(v.getAttribute('name') ?? '')
  return { unit, measurementsPath, measurementNames: [...names].sort() }
}

// ─── Drafting ───────────────────────────────────────────────────────────────

type Obj =
  | { kind: 'point'; p: P; name: string }
  | {
      kind: 'curve'
      segs: Cubic[]
      name: string
      arc?: { center: P; r: number }
      /** "Spl" or "SplPath" and the names of its end points, for the names of its parts. */
      parts?: { prefix: string; start: string; end: string }
    }

export interface SeamlyImportResult {
  /** Pieces in mm, laid out side by side is left to the caller. */
  pieces: PatternPiece[]
  /** Pattern pieces that couldn't be built, with why. */
  skippedPieces: { name: string; reason: string }[]
  /** Tool types this importer doesn't know (each listed once). */
  unsupportedTools: string[]
  /** Measurements the formulas need that the measurement file didn't have. */
  missingMeasurements: string[]
}

class ToolError extends Error {}

/**
 * Drafts the pattern with these measurements (null: the pattern uses none, or they are missing)
 * and returns its pieces in mm.
 */
export function importSeamlyPattern(xml: string, measurements: SeamlyMeasurements | null): SeamlyImportResult {
  const root = patternRoot(xml)
  const unit = parseUnit(kid(root, 'unit')?.textContent) ?? 'cm'
  const toMm = MM[unit]

  const vars = new Map<string, number>()
  if (measurements) {
    const k = MM[measurements.unit] / toMm
    for (const [name, v] of measurements.values) {
      // Angles are not lengths.
      vars.set(name, /angle/i.test(name) ? v : v * k)
    }
  }

  const missing = new Set<string>()
  const objects = new Map<string, Obj>()
  const failed = new Map<string, string>()
  const pointsByName = new Map<string, P>()
  const curvesByName = new Map<string, Cubic[]>()
  const unsupported = new Set<string>()

  const lookupWith = (extra: Record<string, number>) => (name: string): number | undefined => {
    if (name in extra) return extra[name]
    const v = vars.get(name)
    if (v !== undefined) return v
    const line = /^(Line|AngleLine)_(.+)$/.exec(name)
    if (line) {
      // Point names can contain "_": try every split.
      const parts = line[2].split('_')
      for (let i = 1; i < parts.length; i++) {
        const a = pointsByName.get(parts.slice(0, i).join('_'))
        const b = pointsByName.get(parts.slice(i).join('_'))
        if (a && b) return line[1] === 'Line' ? dist(a, b) : angleOf(a, b)
      }
    }
    const curve = curvesByName.get(name)
    if (curve) return curveLength(curve)
    return undefined
  }

  const evalF = (formula: string | null, extra: Record<string, number> = {}): number => {
    if (formula == null || formula === '') throw new ToolError('A formula is missing')
    try {
      return evaluateFormula(formula, lookupWith(extra))
    } catch (e) {
      if (e instanceof FormulaError && e.unknown && !/^[#]/.test(e.unknown) && !INTERNAL.test(e.unknown)) missing.add(e.unknown)
      throw new ToolError(e instanceof Error ? e.message : String(e))
    }
  }

  // Variables (increments), in file order; ones that fail are simply unknown later on.
  for (const v of variableElements(root)) {
    const name = v.getAttribute('name')
    if (!name) continue
    try {
      vars.set(name, evalF(v.getAttribute('formula')))
    } catch {
      // A missing measurement shows up through the tools that need this variable.
    }
  }

  const get = (id: string | null): Obj => {
    if (!id) throw new ToolError('A reference is missing')
    const o = objects.get(id)
    if (!o) throw new ToolError(failed.get(id) ?? `Object ${id} is missing`)
    return o
  }
  const pt = (el: Element, attr: string): P => {
    const o = get(el.getAttribute(attr))
    if (o.kind !== 'point') throw new ToolError(`${attr} is not a point`)
    return o.p
  }
  const curveOf = (el: Element, attr: string): Obj & { kind: 'curve' } => {
    const o = get(el.getAttribute(attr))
    if (o.kind !== 'curve') throw new ToolError(`${attr} is not a curve`)
    return o
  }
  const f = (el: Element, attr: string, extra?: Record<string, number>) => evalF(el.getAttribute(attr), extra)
  const nameOf = (id: string | null) => {
    const o = id ? objects.get(id) : undefined
    return o?.name ?? ''
  }

  const addPoint = (id: string | null, name: string, p: P) => {
    if (!id) return
    objects.set(id, { kind: 'point', p, name })
    if (name) pointsByName.set(name, p)
  }
  const addCurve = (id: string | null, name: string, segs: Cubic[], arc?: { center: P; r: number }) => {
    if (!id || !segs.length) return
    const m = /^(Spl|SplPath)_/.exec(name)
    let parts: { prefix: string; start: string; end: string } | undefined
    if (m) {
      // Names of curves are Spl_<start>_<end>; find the split that matches the end points.
      const startP = segs[0][0]
      const endP = segs[segs.length - 1][3]
      const rest = name.slice(m[0].length).split('_')
      for (let i = 1; i < rest.length && !parts; i++) {
        const a = rest.slice(0, i).join('_')
        const b = rest.slice(i).join('_')
        const pa = pointsByName.get(a)
        const pb = pointsByName.get(b)
        if (pa && pb && dist(pa, startP) < 1e-6 && dist(pb, endP) < 1e-6) parts = { prefix: m[1], start: a, end: b }
      }
    }
    objects.set(id, { kind: 'curve', segs, name, arc, parts })
    if (name) curvesByName.set(name, segs)
  }

  /** A point cutting a curve also names the curve's two parts (Spl_A_X and Spl_X_B). */
  const nameParts = (c: Obj & { kind: 'curve' }, cutName: string, s: number, t: number) => {
    if (!c.parts || !cutName) return
    const [a, b] = splitCurveAt(c.segs, s, t)
    if (a.length) curvesByName.set(`${c.parts.prefix}_${c.parts.start}_${cutName}`, a)
    if (b.length) curvesByName.set(`${c.parts.prefix}_${cutName}_${c.parts.end}`, b)
  }

  /** The handle length of the old (pre-0.4) splines: kCurve · (chord/√2) · 4/3 · tan(22.5°). */
  const legacyL = (a: P, b: P, kCurve: number) => kCurve * (dist(a, b) / Math.SQRT2) * (4 / 3) * Math.tan(Math.PI / 8)

  const pointTool = (el: Element): void => {
    const id = el.getAttribute('id')
    const name = el.getAttribute('name') ?? ''
    const type = el.getAttribute('type') ?? ''
    switch (type) {
      case 'single':
        return addPoint(id, name, { x: Number(el.getAttribute('x')), y: Number(el.getAttribute('y')) })
      case 'endLine':
        return addPoint(id, name, polar(pt(el, 'basePoint'), f(el, 'angle'), f(el, 'length')))
      case 'alongLine': {
        const a = pt(el, 'firstPoint')
        const b = pt(el, 'secondPoint')
        const len = f(el, 'length', { CurrentLength: dist(a, b) })
        return addPoint(id, name, polar(a, angleOf(a, b), len))
      }
      case 'normal': {
        const a = pt(el, 'firstPoint')
        const b = pt(el, 'secondPoint')
        const len = f(el, 'length', { CurrentLength: dist(a, b) })
        return addPoint(id, name, polar(a, angleOf(a, b) + 90 + Number(el.getAttribute('angle') ?? 0), len))
      }
      case 'bisector': {
        const a = pt(el, 'firstPoint')
        const v = pt(el, 'secondPoint')
        const c = pt(el, 'thirdPoint')
        const a1 = angleOf(v, a)
        const between = (((angleOf(v, c) - a1) % 360) + 360) % 360
        return addPoint(id, name, polar(v, a1 + between / 2, f(el, 'length')))
      }
      case 'shoulder': {
        const p1 = pt(el, 'p1Line')
        const p2 = pt(el, 'p2Line')
        const s = pt(el, 'pShoulder')
        const hits = lineCircle(p1, p2, s, f(el, 'length'))
        if (!hits.length) throw new ToolError('The shoulder length does not reach the line')
        return addPoint(id, name, hits.reduce((a, b) => (b.t > a.t ? b : a)).p)
      }
      case 'pointOfIntersection':
      case 'intersectXY':
        return addPoint(id, name, { x: pt(el, 'firstPoint').x, y: pt(el, 'secondPoint').y })
      case 'height':
        return addPoint(id, name, foot(pt(el, 'basePoint'), pt(el, 'p1Line'), pt(el, 'p2Line')))
      case 'lineIntersectAxis': {
        const b = pt(el, 'basePoint')
        const x = lineIntersection(b, polar(b, f(el, 'angle'), 1), pt(el, 'p1Line'), pt(el, 'p2Line'))
        if (!x) throw new ToolError('The axis is parallel to the line')
        return addPoint(id, name, x)
      }
      case 'lineIntersect': {
        const x = lineIntersection(pt(el, 'p1Line1'), pt(el, 'p2Line1'), pt(el, 'p1Line2'), pt(el, 'p2Line2'))
        if (!x) throw new ToolError('The lines are parallel')
        return addPoint(id, name, x)
      }
      case 'triangle': {
        // On the axis, walking from where it meets the hypotenuse towards axisP2, the point that
        // sees firstPoint and secondPoint at a right angle.
        const a1 = pt(el, 'axisP1')
        const a2 = pt(el, 'axisP2')
        const p1 = pt(el, 'firstPoint')
        const p2 = pt(el, 'secondPoint')
        const start = lineIntersection(a1, a2, p1, p2)
        if (!start) throw new ToolError('The axis is parallel to the hypotenuse')
        const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }
        const hits = lineCircle(a1, a2, mid, dist(p1, p2) / 2)
        const axisLen2 = dist(a1, a2) ** 2 || 1
        const tStart = ((start.x - a1.x) * (a2.x - a1.x) + (start.y - a1.y) * (a2.y - a1.y)) / axisLen2
        const ahead = hits.filter((h) => h.t > tStart + 1e-9).sort((a, b) => a.t - b.t)
        const pick = ahead[0] ?? hits[0]
        if (!pick) throw new ToolError('No right-angle point on the axis')
        return addPoint(id, name, pick.p)
      }
      case 'pointOfContact': {
        const a = pt(el, 'firstPoint')
        const hits = lineCircle(a, pt(el, 'secondPoint'), pt(el, 'center'), f(el, 'radius'))
        if (!hits.length) throw new ToolError('The line misses the circle')
        return addPoint(id, name, hits.reduce((x, y) => (dist(a, y.p) < dist(a, x.p) ? y : x)).p)
      }
      case 'pointOfIntersectionCircles': {
        const hits = circleCircle(pt(el, 'c1Center'), f(el, 'c1Radius'), pt(el, 'c2Center'), f(el, 'c2Radius'))
        if (!hits.length) throw new ToolError('The circles do not meet')
        return addPoint(id, name, pickCross(hits, el.getAttribute('crossPoint')))
      }
      case 'pointFromCircleAndTangent': {
        const c = pt(el, 'cCenter')
        const tp = pt(el, 'tangent')
        const hits = circleCircle(c, f(el, 'cRadius'), { x: (c.x + tp.x) / 2, y: (c.y + tp.y) / 2 }, dist(c, tp) / 2)
        if (!hits.length) throw new ToolError('The point is inside the circle')
        return addPoint(id, name, pickCross(hits, el.getAttribute('crossPoint')))
      }
      case 'pointFromArcAndTangent': {
        const arc = curveOf(el, 'arc')
        if (!arc.arc) throw new ToolError('Not an arc')
        const tp = pt(el, 'tangent')
        const c = arc.arc.center
        const hits = circleCircle(c, arc.arc.r, { x: (c.x + tp.x) / 2, y: (c.y + tp.y) / 2 }, dist(c, tp) / 2).filter(
          (h) => nearest(arc.segs, h).d < 0.5 * toMmInv(toMm),
        )
        if (!hits.length) throw new ToolError('No tangent point on the arc')
        return addPoint(id, name, pickCross(hits, el.getAttribute('crossPoint')))
      }
      case 'pointOfIntersectionArcs': {
        const a = curveOf(el, 'firstArc')
        const b = curveOf(el, 'secondArc')
        if (!a.arc || !b.arc) throw new ToolError('Not an arc')
        const hits = circleCircle(a.arc.center, a.arc.r, b.arc.center, b.arc.r).filter(
          (h) => nearest(a.segs, h).d < 0.5 * toMmInv(toMm) && nearest(b.segs, h).d < 0.5 * toMmInv(toMm),
        )
        if (!hits.length) throw new ToolError('The arcs do not meet')
        return addPoint(id, name, pickCross(hits, el.getAttribute('crossPoint')))
      }
      case 'cutSpline':
      case 'cutSplinePath':
      case 'cutArc': {
        const attr = type === 'cutSpline' ? 'spline' : type === 'cutSplinePath' ? 'splinePath' : 'arc'
        const c = curveOf(el, attr)
        const total = curveLength(c.segs)
        let len = f(el, 'length', { CurrentLength: total })
        if (el.getAttribute('direction') === 'backward') len = total - len
        const at = atLength(c.segs, len)
        nameParts(c, name, at.s, at.t)
        return addPoint(id, name, at.p)
      }
      case 'curveIntersectAxis': {
        const b = pt(el, 'basePoint')
        const angle = f(el, 'angle')
        const c = curveOf(el, 'curve')
        const hits = curveLineIntersections(c.segs, b, polar(b, angle, 1))
        if (!hits.length) throw new ToolError('The axis misses the curve')
        const d = polar({ x: 0, y: 0 }, angle, 1)
        const ahead = hits.filter((h) => (h.x - b.x) * d.x + (h.y - b.y) * d.y > -1e-9)
        const pool = ahead.length ? ahead : hits
        const hit = pool.reduce((x, y) => (dist(b, y) < dist(b, x) ? y : x))
        const on = nearest(c.segs, hit)
        nameParts(c, name, on.s, on.t)
        return addPoint(id, name, hit)
      }
      case 'pointOfIntersectionCurves': {
        const hits = curveCurveIntersections(curveOf(el, 'curve1').segs, curveOf(el, 'curve2').segs)
        if (!hits.length) throw new ToolError('The curves do not meet')
        // vCrossPoint 1 = highest (smallest y), 2 = lowest; hCrossPoint 1 = leftmost, 2 = rightmost.
        const ys = hits.map((h) => h.y)
        const yPick = el.getAttribute('vCrossPoint') === '2' ? Math.max(...ys) : Math.min(...ys)
        const row = hits.filter((h) => Math.abs(h.y - yPick) < 1e-6)
        const xs = row.map((h) => h.x)
        const xPick = el.getAttribute('hCrossPoint') === '2' ? Math.max(...xs) : Math.min(...xs)
        return addPoint(id, name, row.find((h) => h.x === xPick) ?? row[0])
      }
      case 'trueDarts': {
        // Points on the dart legs such that, closed, the dart's base line runs straight.
        const b1 = pt(el, 'baseLineP1')
        const b2 = pt(el, 'baseLineP2')
        const d1 = pt(el, 'dartP1')
        const d2 = pt(el, 'dartP2')
        const d3 = pt(el, 'dartP3')
        const theta = angleOf(d2, d1) - angleOf(d2, d3)
        const b2r = rotate(b2, d2, theta)
        const p1 = lineIntersection(b1, b2r, d2, d1)
        if (!p1) throw new ToolError('The dart cannot be closed')
        const p2 = rotate(p1, d2, -theta)
        addPoint(el.getAttribute('point1'), el.getAttribute('name1') ?? '', p1)
        addPoint(el.getAttribute('point2'), el.getAttribute('name2') ?? '', p2)
        return
      }
      default:
        unsupported.add(`point:${type}`)
        throw new ToolError(`The "${type}" tool is not supported`)
    }
  }

  const splineTool = (el: Element): void => {
    const id = el.getAttribute('id')
    const type = el.getAttribute('type') ?? ''
    const pathPoints = kids(el, 'pathPoint')
    const ends = (a: string | null, b: string | null) => `${nameOf(a)}_${nameOf(b)}`
    switch (type) {
      case 'simpleInteractive': {
        const a = pt(el, 'point1')
        const b = pt(el, 'point4')
        const segs: Cubic[] = [[a, polar(a, f(el, 'angle1'), f(el, 'length1')), polar(b, f(el, 'angle2'), f(el, 'length2')), b]]
        return addCurve(id, `Spl_${ends(el.getAttribute('point1'), el.getAttribute('point4'))}`, segs)
      }
      case 'simple': {
        const a = pt(el, 'point1')
        const b = pt(el, 'point4')
        const L = legacyL(a, b, Number(el.getAttribute('kCurve') ?? 1))
        const segs: Cubic[] = [
          [a, polar(a, Number(el.getAttribute('angle1')), Number(el.getAttribute('kAsm1')) * L), polar(b, Number(el.getAttribute('angle2')), Number(el.getAttribute('kAsm2')) * L), b],
        ]
        return addCurve(id, `Spl_${ends(el.getAttribute('point1'), el.getAttribute('point4'))}`, segs)
      }
      case 'cubicBezier': {
        const segs: Cubic[] = [[pt(el, 'point1'), pt(el, 'point2'), pt(el, 'point3'), pt(el, 'point4')]]
        return addCurve(id, `Spl_${ends(el.getAttribute('point1'), el.getAttribute('point4'))}`, segs)
      }
      case 'pathInteractive':
      case 'path':
      case 'cubicBezierPath': {
        const ps = pathPoints.map((pp) => pt(pp, 'pSpline'))
        const segs: Cubic[] = []
        if (type === 'cubicBezierPath') {
          for (let i = 0; i + 3 < ps.length; i += 3) segs.push([ps[i], ps[i + 1], ps[i + 2], ps[i + 3]])
        } else {
          for (let i = 0; i + 1 < ps.length; i++) {
            const a = pathPoints[i]
            const b = pathPoints[i + 1]
            if (type === 'pathInteractive') {
              segs.push([ps[i], polar(ps[i], f(a, 'angle2'), f(a, 'length2')), polar(ps[i + 1], f(b, 'angle1'), f(b, 'length1')), ps[i + 1]])
            } else {
              const L = legacyL(ps[i], ps[i + 1], Number(el.getAttribute('kCurve') ?? 1))
              segs.push([
                ps[i],
                polar(ps[i], Number(a.getAttribute('angle')), Number(a.getAttribute('kAsm2')) * L),
                polar(ps[i + 1], Number(b.getAttribute('angle')) + 180, Number(b.getAttribute('kAsm1')) * L),
                ps[i + 1],
              ])
            }
          }
        }
        if (!segs.length) throw new ToolError('The curve has too few points')
        const first = pathPoints[0]?.getAttribute('pSpline') ?? null
        const last = pathPoints[pathPoints.length - 1]?.getAttribute('pSpline') ?? null
        return addCurve(id, `SplPath_${ends(first, last)}`, segs)
      }
      default:
        unsupported.add(`spline:${type}`)
        throw new ToolError(`The "${type}" curve is not supported`)
    }
  }

  const arcTool = (el: Element): void => {
    const id = el.getAttribute('id')
    const type = el.getAttribute('type') ?? ''
    const c = pt(el, 'center')
    const centerName = nameOf(el.getAttribute('center'))
    if (el.nodeName === 'elArc') {
      const r1 = f(el, 'radius1')
      const r2 = f(el, 'radius2')
      const rot = el.getAttribute('rotationAngle') ? f(el, 'rotationAngle') : 0
      return addCurve(id, `ElArc_${centerName}_${id}`, arcCubics(c, r1, r2, f(el, 'angle1'), f(el, 'angle2'), rot))
    }
    const r = f(el, 'radius')
    if (!(r > 0)) throw new ToolError('The radius must be more than 0')
    const a1 = f(el, 'angle1')
    let a2: number
    if (type === 'simple') a2 = f(el, 'angle2')
    else if (type === 'arcWithLength') a2 = a1 + ((f(el, 'length') / r) * 180) / Math.PI
    else {
      unsupported.add(`arc:${type}`)
      throw new ToolError(`The "${type}" arc is not supported`)
    }
    const segs = a2 < a1 && type === 'arcWithLength' ? reverseCurve(arcCubics(c, r, r, a2, a1)) : arcCubics(c, r, r, a1, a2)
    return addCurve(id, `Arc_${centerName}_${id}`, segs, { center: c, r })
  }

  const operationTool = (el: Element): void => {
    const type = el.getAttribute('type') ?? ''
    const suffix = el.getAttribute('suffix') ?? ''
    const sources = kids(kid(el, 'source') ?? el, 'item').map((i) => get(i.getAttribute('idObject')))
    const dests = kids(kid(el, 'destination') ?? el, 'item').map((i) => i.getAttribute('idObject'))
    let map: (p: P) => P
    switch (type) {
      case 'rotation': {
        const c = pt(el, 'center')
        const a = f(el, 'angle')
        map = (p) => rotate(p, c, a)
        break
      }
      case 'flippingByLine': {
        const a = pt(el, 'p1Line')
        const b = pt(el, 'p2Line')
        map = (p) => mirror(p, a, b)
        break
      }
      case 'flippingByAxis': {
        const c = pt(el, 'center')
        // axisType 1: a vertical axis through the centre, 2: a horizontal one.
        const vertical = el.getAttribute('axisType') !== '2'
        map = (p) => (vertical ? { x: 2 * c.x - p.x, y: p.y } : { x: p.x, y: 2 * c.y - p.y })
        break
      }
      case 'moving': {
        const off = polar({ x: 0, y: 0 }, f(el, 'angle'), f(el, 'length'))
        const turn = el.getAttribute('rotationAngle') ? f(el, 'rotationAngle') : 0
        const centerId = el.getAttribute('center')
        let origin: P | null = centerId && centerId !== '0' ? { ...pt(el, 'center') } : null
        if (turn && !origin) {
          const all = sources.flatMap((o) => (o.kind === 'point' ? [o.p] : o.segs.flat()))
          const xs = all.map((p) => p.x)
          const ys = all.map((p) => p.y)
          origin = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
        }
        const o = origin ? { x: origin.x + off.x, y: origin.y + off.y } : null
        map = (p) => {
          const moved = { x: p.x + off.x, y: p.y + off.y }
          return turn && o ? rotate(moved, o, turn) : moved
        }
        break
      }
      default:
        unsupported.add(`operation:${type}`)
        throw new ToolError(`The "${type}" operation is not supported`)
    }
    sources.forEach((src, i) => {
      const id = dests[i]
      if (!id) return
      const name = src.name ? `${src.name}${suffix}` : ''
      if (src.kind === 'point') addPoint(id, name, map(src.p))
      else
        addCurve(
          id,
          name,
          src.segs.map((s) => s.map(map) as Cubic),
          src.arc ? { center: map(src.arc.center), r: src.arc.r } : undefined,
        )
    })
  }

  const allIdsOf = (el: Element): string[] => {
    const ids = [el.getAttribute('id'), el.getAttribute('point1'), el.getAttribute('point2')]
    for (const d of kids(kid(el, 'destination') ?? el, 'item')) ids.push(d.getAttribute('idObject'))
    return ids.filter((x): x is string => !!x)
  }

  const pieceEls: Element[] = []
  for (const block of blocks(root)) {
    for (const section of kids(block)) {
      if (section.nodeName === 'calculation') {
        for (const el of kids(section)) {
          try {
            if (el.nodeName === 'point') pointTool(el)
            else if (el.nodeName === 'spline') splineTool(el)
            else if (el.nodeName === 'arc' || el.nodeName === 'elArc') arcTool(el)
            else if (el.nodeName === 'operation') operationTool(el)
            // line: just drawn, nothing to compute
          } catch (e) {
            const reason = e instanceof Error ? e.message : String(e)
            for (const id of allIdsOf(el)) failed.set(id, reason)
          }
        }
      } else if (section.nodeName === 'modeling') {
        for (const el of kids(section)) {
          const id = el.getAttribute('id')
          const src = el.getAttribute('idObject')
          if (!id || !src) continue
          const o = objects.get(src)
          if (o) objects.set(id, o)
          else failed.set(id, failed.get(src) ?? `Object ${src} is missing`)
        }
      } else if (section.nodeName === 'details' || section.nodeName === 'pieces') {
        pieceEls.push(...kids(section).filter((c) => c.nodeName === 'detail' || c.nodeName === 'piece'))
      }
    }
  }

  const pieces: PatternPiece[] = []
  const skippedPieces: { name: string; reason: string }[] = []
  pieceEls.forEach((el, i) => {
    const name = el.getAttribute('name')?.trim() || `Piece ${i + 1}`
    try {
      pieces.push(buildPiece(el, name))
    } catch (e) {
      skippedPieces.push({ name, reason: e instanceof Error ? e.message : String(e) })
    }
  })

  function buildPiece(el: Element, name: string): PatternPiece {
    const nodeEls = kids(kid(el, 'nodes') ?? el, 'node').filter(
      (n) => n.getAttribute('excluded') !== 'true' && (n.getAttribute('nodeType') ?? 'Contour') === 'Contour',
    )
    type Item = { kind: 'point'; p: P } | { kind: 'curve'; segs: Cubic[]; reverse: boolean }
    const items: Item[] = nodeEls.map((n) => {
      const o = get(n.getAttribute('idObject'))
      const isCurve = n.getAttribute('type') !== 'NodePoint'
      if (isCurve !== (o.kind === 'curve')) throw new ToolError('A node has the wrong kind of object')
      if (o.kind === 'point') return { kind: 'point', p: o.p }
      return { kind: 'curve', segs: o.segs, reverse: ['1', 'true'].includes(n.getAttribute('reverse') ?? '') }
    })
    if (items.length < 2) throw new ToolError('The piece has fewer than two points')

    // A curve runs between the points next to it when they lie on it (Seamly2D cuts it there),
    // from the one before to the one after. Only when that leaves the direction open does the
    // node's reverse flag decide it.
    const tol = 0.5 / toMm
    const neighbour = (i: number, step: 1 | -1): P => {
      const n = items[(i + step + items.length) % items.length]
      if (n.kind === 'point') return n.p
      const segs = n.reverse ? reverseCurve(n.segs) : n.segs
      return step === -1 ? segs[segs.length - 1][3] : segs[0][0]
    }
    const between = (segs: Cubic[], from: { s: number; t: number }, to: { s: number; t: number }): Cubic[] => {
      const head = splitCurveAt(segs, to.s, to.t)[0]
      // Cutting at `to` re-scales the parameter of the segment it was in.
      const t = from.s === to.s ? (to.t > 0 ? from.t / to.t : 0) : from.t
      return splitCurveAt(head, from.s, t)[1]
    }
    const START = { s: 0, t: 0 }
    const trimmed = items.map((it, i): Item => {
      if (it.kind !== 'curve') return it
      const segs = it.segs
      const end = { s: segs.length - 1, t: 1 }
      const pos = (h: { s: number; t: number }) => h.s + h.t
      const hb = nearest(segs, neighbour(i, -1))
      const ha = nearest(segs, neighbour(i, 1))
      const onB = hb.d < tol
      const onA = ha.d < tol
      let out: Cubic[]
      if (onB && onA && Math.abs(pos(hb) - pos(ha)) > 1e-6) {
        out = pos(hb) < pos(ha) ? between(segs, hb, ha) : reverseCurve(between(segs, ha, hb))
      } else if (onB) {
        out = it.reverse ? reverseCurve(between(segs, START, hb)) : between(segs, hb, end)
      } else if (onA) {
        out = it.reverse ? reverseCurve(between(segs, ha, end)) : between(segs, START, ha)
      } else {
        out = it.reverse ? reverseCurve(segs) : segs
      }
      return { kind: 'curve', segs: out.length ? out : segs, reverse: false }
    })

    const out: PathPoint[] = []
    const same = (a: P, b: P) => dist(a, b) < 1e-6
    const push = (p: P): PathPoint => {
      const last = out[out.length - 1]
      if (last && same(last, p)) return last
      const q: PathPoint = { id: createPointId(), x: p.x, y: p.y }
      out.push(q)
      return q
    }
    const handles = (q: PathPoint) => {
      q.curve ??= { in: { x: q.x, y: q.y }, out: { x: q.x, y: q.y } }
      return q.curve
    }
    for (const it of trimmed) {
      if (it.kind === 'point') {
        push(it.p)
        continue
      }
      for (const [a, c1, c2, b] of it.segs) {
        handles(push(a)).out = { ...c1 }
        const end = push(b)
        handles(end).in = { ...c2 }
      }
    }
    if (out.length > 2 && same(out[0], out[out.length - 1])) {
      const last = out.pop()!
      if (last.curve) handles(out[0]).in = last.curve.in
    }
    if (out.length < 3) throw new ToolError('The piece outline has fewer than three points')

    // To mm.
    const s = (p: { x: number; y: number }) => ({ x: p.x * toMm, y: p.y * toMm })
    for (const q of out) {
      Object.assign(q, s(q))
      if (q.curve) q.curve = { in: s(q.curve.in), out: s(q.curve.out) }
    }

    const saOn = ['1', 'true'].includes(el.getAttribute('seamAllowance') ?? el.getAttribute('supplement') ?? '')
    let saMm = 0
    if (saOn) {
      try {
        saMm = Math.max(0, evalF(el.getAttribute('width') ?? '0')) * toMm
      } catch {
        saMm = 10
      }
    }
    const data = kid(el, 'data')
    const quantity = Number(data?.getAttribute('quantity') ?? kid(data ?? el, 'mcp')?.getAttribute('cutNumber') ?? 1)
    const piece: PatternPiece = {
      id: createPieceId(),
      name,
      points: out,
      closed: true,
      seamAllowance: saOn ? { defaultMm: Math.round(saMm * 10) / 10, perSegment: {} } : undefined,
      notches: [],
    }
    // Grainline: the file's direction (straight down when it has none), through the middle.
    const grain = kid(el, 'grainline')
    let grainDeg = 90
    if (grain?.getAttribute('visible') === 'true' && grain.getAttribute('rotation')) {
      try {
        grainDeg = evalF(grain.getAttribute('rotation'))
      } catch {
        // keep straight
      }
    }
    const xs = out.map((q) => q.x)
    const ys = out.map((q) => q.y)
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
    const w = Math.max(...xs) - Math.min(...xs)
    const h = Math.max(...ys) - Math.min(...ys)
    const rad = (grainDeg * Math.PI) / 180
    const half = Math.min(Math.abs(Math.cos(rad)) * w + Math.abs(Math.sin(rad)) * h, Math.hypot(w, h)) * 0.3
    piece.grainLine = { from: polar(mid, grainDeg, half), to: polar(mid, grainDeg + 180, half) }
    if (Number.isFinite(quantity) && quantity > 1) piece.cutCount = quantity
    if (data?.getAttribute('onFold') === 'true') piece.cutOnFold = true
    return piece
  }

  return {
    pieces,
    skippedPieces,
    unsupportedTools: [...unsupported].sort(),
    missingMeasurements: [...missing].sort(),
  }
}

/**
 * Of two crossing points, Seamly2D's "first point" is the higher one on the page (smaller y) and
 * the "second point" the lower one.
 */
function pickCross(hits: P[], which: string | null): P {
  if (hits.length < 2) return hits[0]
  const [hi, lo] = hits[0].y <= hits[1].y ? [hits[0], hits[1]] : [hits[1], hits[0]]
  return which === '2' ? lo : hi
}

/** One mm in the pattern's unit, for tolerances. */
function toMmInv(toMm: number): number {
  return 1 / toMm
}
