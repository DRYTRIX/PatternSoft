/**
 * DXF export — AAMA-style layer usage:
 * - PATTERN: piece boundary (cutting line when seam allowance is included via SEAM_ALLOW)
 * - SEAM_ALLOW: seam allowance outline (optional)
 * - GRAINLINE: grain line entity
 * - NOTCH: notch markers
 * Units: mm (DXF drawing units); variant R12 or R2000.
 */
import type { PatternPiece, PathPoint, Notch } from '../types/visual'

type XY = { x: number; y: number }

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t))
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpPt(a: XY, b: XY, t: number): XY {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
}

function arcCenter(a: XY, b: XY, r: number, sweep: 'cw' | 'ccw'): XY | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const chordLen = Math.hypot(dx, dy)
  const halfChord = chordLen / 2
  if (chordLen < 1e-9) return { x: a.x, y: a.y }
  if (r < halfChord - 1e-9) return null
  const d = Math.sqrt(Math.max(0, r * r - halfChord * halfChord))
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const perpX = -dy / chordLen
  const perpY = dx / chordLen
  const sign = sweep === 'cw' ? 1 : -1
  return { x: mx + sign * perpX * d, y: my + sign * perpY * d }
}

function arcPoints(a: XY, b: XY, r: number, sweep: 'cw' | 'ccw', curveSegments: number): XY[] {
  const center = arcCenter(a, b, r, sweep)
  if (!center || !Number.isFinite(r) || r < 1e-9) return [b]
  const out: XY[] = []
  const angleStart = Math.atan2(a.y - center.y, a.x - center.x)
  const angleEnd = Math.atan2(b.y - center.y, b.x - center.x)
  let start = angleStart
  let end = angleEnd
  const twoPi = 2 * Math.PI
  if (sweep === 'cw') {
    if (end >= start) end -= twoPi
  } else {
    if (end <= start) end += twoPi
  }
  for (let s = 1; s <= curveSegments; s++) {
    const t = s / curveSegments
    const angle = start + t * (end - start)
    out.push({ x: center.x + r * Math.cos(angle), y: center.y + r * Math.sin(angle) })
  }
  return out
}

function flattenPath(points: PathPoint[], closed: boolean, curveSegments = 18): XY[] {
  if (points.length === 0) return []
  const out: XY[] = []
  const n = points.length
  const segCount = closed ? n : n - 1
  for (let i = 0; i < segCount; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    if (i === 0) out.push({ x: a.x, y: a.y })
    const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
    if (useArc && a.arc) {
      const pts = arcPoints(
        { x: a.x, y: a.y },
        { x: b.x, y: b.y },
        a.arc.radius,
        a.arc.sweep,
        curveSegments
      )
      for (const p of pts) out.push(p)
    } else {
      const useCurve = !!a.curve?.out && !!b.curve?.in
      if (useCurve && a.curve && b.curve) {
        const p0 = { x: a.x, y: a.y }
        const p1 = { x: a.curve.out.x, y: a.curve.out.y }
        const p2 = { x: b.curve.in.x, y: b.curve.in.y }
        const p3 = { x: b.x, y: b.y }
        for (let s = 1; s <= curveSegments; s++) {
          const t = s / curveSegments
          out.push(cubicAt(p0, p1, p2, p3, t))
        }
      } else {
        out.push({ x: b.x, y: b.y })
      }
    }
  }
  return out
}

function polylineEntity(layer: string, pts: XY[], closed: boolean): string {
  // DXF R12 POLYLINE/VERTEX/SEQEND.
  const parts: string[] = []
  parts.push('0', 'POLYLINE')
  parts.push('8', layer)
  parts.push('66', '1') // vertices follow
  parts.push('70', closed ? '1' : '0') // closed flag
  for (const p of pts) {
    parts.push('0', 'VERTEX')
    parts.push('8', layer)
    parts.push('10', `${round(p.x)}`)
    parts.push('20', `${round(p.y)}`)
    parts.push('30', '0')
  }
  parts.push('0', 'SEQEND')
  parts.push('8', layer)
  return parts.join('\n') + '\n'
}

function lwPolylineEntity(layer: string, pts: XY[], closed: boolean): string {
  // DXF R2000+ LWPOLYLINE.
  const parts: string[] = []
  parts.push('0', 'LWPOLYLINE')
  parts.push('8', layer)
  parts.push('90', String(pts.length))
  parts.push('70', closed ? '1' : '0')
  for (const p of pts) {
    parts.push('10', `${round(p.x)}`)
    parts.push('20', `${round(p.y)}`)
  }
  return parts.join('\n') + '\n'
}

function lineEntity(layer: string, a: XY, b: XY): string {
  const parts: string[] = []
  parts.push('0', 'LINE')
  parts.push('8', layer)
  parts.push('10', `${round(a.x)}`)
  parts.push('20', `${round(a.y)}`)
  parts.push('30', '0')
  parts.push('11', `${round(b.x)}`)
  parts.push('21', `${round(b.y)}`)
  parts.push('31', '0')
  return parts.join('\n') + '\n'
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}

function notchPosition(piece: PatternPiece, notch: Notch): { p: XY; tangent: XY } | null {
  const pts = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === notch.pointId)
  if (i < 0 || i >= segCount) return null
  const a = pts[i]
  const b = pts[(i + 1) % n]
  const t = clamp01(notch.t)
  const useArc = a.arc && Number.isFinite(a.arc.radius) && a.arc.radius > 0
  const at = (() => {
    if (useArc && a.arc) {
      const arc = a.arc
      const cen = arcCenter({ x: a.x, y: a.y }, { x: b.x, y: b.y }, arc.radius, arc.sweep)
      if (!cen) return (tt: number) => lerpPt({ x: a.x, y: a.y }, { x: b.x, y: b.y }, clamp01(tt))
      return (tt: number) => {
        const angleStart = Math.atan2(a.y - cen.y, a.x - cen.x)
        const angleEnd = Math.atan2(b.y - cen.y, b.x - cen.x)
        let span = angleEnd - angleStart
        if (arc.sweep === 'cw' && span > 0) span -= 2 * Math.PI
        if (arc.sweep === 'ccw' && span < 0) span += 2 * Math.PI
        const angle = angleStart + clamp01(tt) * span
        return { x: cen.x + arc.radius * Math.cos(angle), y: cen.y + arc.radius * Math.sin(angle) }
      }
    }
    if (!!a.curve?.out && !!b.curve?.in && a.curve && b.curve) {
      const ac = a.curve
      const bc = b.curve
      return (tt: number) => cubicAt(
        { x: a.x, y: a.y },
        { x: ac.out.x, y: ac.out.y },
        { x: bc.in.x, y: bc.in.y },
        { x: b.x, y: b.y },
        clamp01(tt)
      )
    }
    return (tt: number) => lerpPt({ x: a.x, y: a.y }, { x: b.x, y: b.y }, clamp01(tt))
  })()
  const p = at(t)
  const p2 = at(Math.min(1, t + 0.02))
  const tangent = { x: p2.x - p.x, y: p2.y - p.y }
  return { p, tangent }
}

export function piecesToDxf(
  pieces: PatternPiece[],
  opts?: {
    includeGrainlines?: boolean
    includeNotches?: boolean
    curveSegments?: number
    includeSeamAllowance?: boolean
    variant?: 'R12' | 'R2000'
  }
): string {
  const includeGrainlines = opts?.includeGrainlines ?? true
  const includeNotches = opts?.includeNotches ?? true
  const curveSegments = Math.max(6, Math.min(80, opts?.curveSegments ?? 18))
  const includeSeamAllowance = opts?.includeSeamAllowance ?? true
  const variant = opts?.variant ?? 'R12'

  const header = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER',
    '1', variant === 'R2000' ? 'AC1015' : 'AC1009',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ].join('\n') + '\n'

  const entities: string[] = []
  for (const piece of pieces) {
    const basePts = flattenPath(piece.points, piece.closed, curveSegments)
    if (basePts.length >= 2) {
      entities.push(variant === 'R2000' ? lwPolylineEntity('PATTERN', basePts, piece.closed) : polylineEntity('PATTERN', basePts, piece.closed))
    }
    if (includeSeamAllowance && (piece.seamAllowanceMm ?? 0) > 0 && piece.closed && piece.points.length >= 2) {
      // Approximate seam allowance by offsetting the flattened polyline outward using a simple vertex-normal method.
      // This is intentionally conservative (MVP) and should be verified for complex shapes.
      const off = offsetClosedPolyline(basePts, Number(piece.seamAllowanceMm ?? 0))
      if (off.length >= 2) {
        entities.push(variant === 'R2000' ? lwPolylineEntity('SEAM_ALLOW', off, true) : polylineEntity('SEAM_ALLOW', off, true))
      }
    }
    if (includeGrainlines && piece.grainLine) {
      entities.push(lineEntity('GRAINLINE', piece.grainLine.from, piece.grainLine.to))
    }
    if (includeNotches && (piece.notches?.length ?? 0) > 0) {
      for (const notch of piece.notches) {
        const np = notchPosition(piece, notch)
        if (!np) continue
        const tx = np.tangent.x
        const ty = np.tangent.y
        const tl = Math.hypot(tx, ty) || 1
        const ux = tx / tl
        const uy = ty / tl
        const nLeft = { x: -uy, y: ux }
        const nRight = { x: uy, y: -ux }
        const nn = notch.side === 'left' ? nLeft : nRight
        const a = { x: np.p.x + nn.x * 2, y: np.p.y + nn.y * 2 }
        const b = { x: np.p.x + nn.x * 10, y: np.p.y + nn.y * 10 }
        entities.push(lineEntity('NOTCH', a, b))
      }
    }
  }

  const footer = ['0', 'ENDSEC', '0', 'EOF'].join('\n') + '\n'
  return header + entities.join('') + footer
}

function polygonArea(pts: XY[]): number {
  let a = 0
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % n]
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}

function unit(v: XY): XY | null {
  const l = Math.hypot(v.x, v.y)
  if (!Number.isFinite(l) || l <= 1e-9) return null
  return { x: v.x / l, y: v.y / l }
}

function add(a: XY, b: XY): XY {
  return { x: a.x + b.x, y: a.y + b.y }
}

function sub(a: XY, b: XY): XY {
  return { x: a.x - b.x, y: a.y - b.y }
}

function mul(a: XY, k: number): XY {
  return { x: a.x * k, y: a.y * k }
}

function perpRight(v: XY): XY {
  return { x: v.y, y: -v.x }
}

function lineIntersection(a1: XY, a2: XY, b1: XY, b2: XY): XY | null {
  const dax = a2.x - a1.x
  const day = a2.y - a1.y
  const dbx = b2.x - b1.x
  const dby = b2.y - b1.y
  const denom = dax * dby - day * dbx
  if (Math.abs(denom) < 1e-9) return null
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom
  return { x: a1.x + dax * t, y: a1.y + day * t }
}

function offsetClosedPolyline(pts: XY[], offset: number): XY[] {
  const n = pts.length
  if (n < 3 || !Number.isFinite(offset) || Math.abs(offset) < 1e-6) return pts
  const winding = polygonArea(pts)
  const outwardSign = winding >= 0 ? 1 : -1
  const o = offset * outwardSign
  const result: XY[] = []

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n]
    const curr = pts[i]
    const next = pts[(i + 1) % n]
    const ePrev = unit(sub(curr, prev))
    const eNext = unit(sub(next, curr))
    if (!ePrev || !eNext) {
      result.push(curr)
      continue
    }
    const n1 = unit(perpRight(ePrev))
    const n2 = unit(perpRight(eNext))
    if (!n1 || !n2) {
      result.push(curr)
      continue
    }
    const a1 = add(prev, mul(n1, o))
    const a2 = add(curr, mul(n1, o))
    const b1 = add(curr, mul(n2, o))
    const b2 = add(next, mul(n2, o))
    const ix = lineIntersection(a1, a2, b1, b2)
    if (ix) result.push(ix)
    else {
      const nn = unit(add(n1, n2)) ?? n1
      result.push(add(curr, mul(nn, o)))
    }
  }

  return result
}

