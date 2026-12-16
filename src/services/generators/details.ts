/**
 * Small detail pieces, worked out from a few numbers: cuff, button placket, Peter Pan collar,
 * underarm gusset, belt loops, fly shield, kangaroo pocket and hood. Each comes with its
 * grainline, fold lines, how many to cut and how many to interface, like the pieces of a bought
 * pattern.
 */
import type { PatternPiece } from '../../types/visual'
import { buildPiece, label, notchAt, toPathPoints, type DraftPoint } from '../blocks/draftKit'
import { arcPoints } from './arcs'

const PI = Math.PI

/** A band folded in half lengthwise (cuff, placket, fly shield): fold line along the middle. */
function foldedBand(o: {
  name: string
  lengthMm: number
  /** Unfolded width: twice the finished width. */
  widthMm: number
  seamMm: number
  cutCount: number
  interfacing: number
  edgeNames: string[]
  notes?: string[]
  /** Buttonhole marks along the band (centre line, across). */
  buttons?: number
}): PatternPiece {
  const L = Math.max(20, o.lengthMm)
  const W = Math.max(10, o.widthMm)
  const points = toPathPoints([
    { x: 0, y: 0 },
    { x: L, y: 0 },
    { x: L, y: W },
    { x: 0, y: W },
  ])
  const internal: { x: number; y: number }[][] = [[{ x: 0, y: W / 2 }, { x: L, y: W / 2 }]]
  const n = o.buttons ?? 0
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? L / 2 : 20 + ((L - 40) * i) / (n - 1)
    internal.push([{ x: x - 7, y: W / 4 }, { x: x + 7, y: W / 4 }])
  }
  const piece = buildPiece({
    name: o.name,
    points,
    seamMm: o.seamMm,
    edgeNames: o.edgeNames,
    grain: { from: { x: L * 0.3, y: W * 0.75 }, to: { x: L * 0.7, y: W * 0.75 } },
    internal,
    annotations: [label(6, W / 2 - 2, 'Fold'), ...(o.notes ?? []).map((t, i) => label(6, W * 0.75 + 4 + i * 5, t))],
    cutCount: o.cutCount,
  })
  return { ...piece, interfacingCount: o.interfacing || undefined }
}

export function generateCuff(o: { wristMm: number; overlapMm: number; finishedWidthMm: number; seamMm: number; name?: string }): PatternPiece {
  return foldedBand({
    name: o.name ?? 'Cuff',
    lengthMm: o.wristMm + o.overlapMm,
    widthMm: o.finishedWidthMm * 2,
    seamMm: o.seamMm,
    cutCount: 2,
    interfacing: 2,
    edgeNames: ['Outer edge', 'Cuff end', 'Sewn edge', 'Cuff end'],
    buttons: 1,
    notes: [`Buttonhole ${Math.round(o.overlapMm / 2)} mm from the end`],
  })
}

export function generatePlacket(o: { lengthMm: number; finishedWidthMm: number; buttons: number; seamMm: number; name?: string }): PatternPiece {
  return foldedBand({
    name: o.name ?? 'Button placket',
    lengthMm: o.lengthMm,
    widthMm: o.finishedWidthMm * 2,
    seamMm: o.seamMm,
    cutCount: 1,
    interfacing: 1,
    edgeNames: ['Outer edge', 'Placket end', 'Sewn edge', 'Placket end'],
    buttons: Math.max(0, Math.round(o.buttons)),
    notes: ['Buttonholes on the right front (women), left (men)'],
  })
}

export function generateFlyShield(o: { lengthMm: number; finishedWidthMm: number; seamMm: number }): PatternPiece {
  return foldedBand({
    name: 'Fly shield',
    lengthMm: o.lengthMm,
    widthMm: o.finishedWidthMm * 2,
    seamMm: o.seamMm,
    cutCount: 1,
    interfacing: 1,
    edgeNames: ['Fold edge', 'Waist end', 'Sewn edge', 'Bottom end'],
    notes: ['Sits behind the zip on the left front'],
  })
}

/** One long strip, its edges folded to the middle and folded again, then cut into loops. No allowance: cut as drawn. */
export function generateBeltLoops(o: { loops: number; loopLengthMm: number; finishedWidthMm: number }): PatternPiece {
  const n = Math.max(1, Math.round(o.loops))
  const L = n * o.loopLengthMm + 20
  const W = o.finishedWidthMm * 4
  const points = toPathPoints([
    { x: 0, y: 0 },
    { x: L, y: 0 },
    { x: L, y: W },
    { x: 0, y: W },
  ])
  const internal = [
    [{ x: 0, y: W / 4 }, { x: L, y: W / 4 }],
    [{ x: 0, y: W / 2 }, { x: L, y: W / 2 }],
    [{ x: 0, y: (3 * W) / 4 }, { x: L, y: (3 * W) / 4 }],
  ]
  for (let i = 1; i < n; i++) internal.push([{ x: 10 + i * o.loopLengthMm, y: 0 }, { x: 10 + i * o.loopLengthMm, y: W }])
  return buildPiece({
    name: 'Belt loops',
    points,
    seamMm: 0,
    edgeNames: ['Long edge', 'End', 'Long edge', 'End'],
    grain: { from: { x: L * 0.3, y: W / 2 }, to: { x: L * 0.7, y: W / 2 } },
    internal,
    annotations: [label(4, W + 5, `No allowance. Fold the edges to the middle, fold again, stitch; cut into ${n} loops of ${Math.round(o.loopLengthMm / 10)} cm`)],
    cutCount: 1,
  })
}

/**
 * Peter Pan collar: a flat collar whose sewn edge curves like the neckline it sits on (half of
 * it, centre back on the fold) and whose front end is rounded.
 */
export function generatePeterPanCollar(o: { neckMm: number; widthMm: number; seamMm: number }): PatternPiece {
  const half = Math.max(80, o.neckMm / 2)
  // A flat collar's neck edge turns through about 105° from centre back to centre front.
  const sweep = (105 * PI) / 180
  const r = half / sweep
  const R = r + Math.max(20, o.widthMm)
  // Centre back at the top (angle -90°), turning clockwise round to the front.
  const a0 = -PI / 2
  const a1 = a0 + sweep
  const inner = arcPoints(r, a1, a0) // front → centre back (sewn edge, traced backwards)
  const outer = arcPoints(R, a0, a1 - 0.0001) // centre back → front (outer edge)
  // Rounded front end: from the outer edge's end back to the inner edge's start.
  const iStart = inner[0]
  const oEnd = outer[outer.length - 1]
  const cb1 = inner[inner.length - 1]
  const cb0 = outer[0]
  cb1.curve = { in: cb1.curve!.in, out: { x: cb1.x, y: cb1.y } }
  cb0.curve = { in: { x: cb0.x, y: cb0.y }, out: cb0.curve!.out }
  const span = Math.hypot(oEnd.x - iStart.x, oEnd.y - iStart.y)
  const along = { x: Math.cos(a1 + PI / 2), y: Math.sin(a1 + PI / 2) } // direction of travel at the front
  oEnd.curve = { in: oEnd.curve!.in, out: { x: oEnd.x + along.x * span * 0.55, y: oEnd.y + along.y * span * 0.55 } }
  iStart.curve = { in: { x: iStart.x + along.x * span * 0.55, y: iStart.y + along.y * span * 0.55 }, out: iStart.curve!.out }
  const points = [...inner, ...outer]
  // Segments: 0..k-1 neck edge, k centre back (fold), then outer edge, last the front end.
  const k = inner.length - 1
  const names = points.map((_, i) => (i < k ? 'Neck edge' : i === k ? 'Centre back' : i === points.length - 1 ? 'Collar end' : 'Outer edge'))
  const mid = { x: ((r + R) / 2) * Math.cos(a0 + sweep * 0.45), y: ((r + R) / 2) * Math.sin(a0 + sweep * 0.45) }
  const piece = buildPiece({
    name: 'Collar',
    points,
    seamMm: o.seamMm,
    seamPerSegment: { [k]: 0 },
    edgeNames: names,
    grain: { from: { x: -10, y: -(r + R) / 2 + 5 }, to: { x: -10, y: -(r + R) / 2 + 5 + Math.min(40, R - r) } },
    notches: [notchAt(points, 0, Math.min(half * 0.5, 60))],
    annotations: [label(mid.x - 20, mid.y, 'Shoulder notch → shoulder seam')],
    cutCount: 4,
    cutOnFold: true,
  })
  return { ...piece, interfacingCount: 2 }
}

/** A diamond gusset for a kimono or cut-on sleeve underarm. */
export function generateGusset(o: { lengthMm: number; widthMm: number; seamMm: number }): PatternPiece {
  const L = Math.max(40, o.lengthMm)
  const W = Math.max(30, o.widthMm)
  const points = toPathPoints([
    { x: 0, y: L / 2 },
    { x: W / 2, y: 0 },
    { x: W, y: L / 2 },
    { x: W / 2, y: L },
  ])
  return buildPiece({
    name: 'Underarm gusset',
    points,
    seamMm: o.seamMm,
    edgeNames: ['Gusset seam', 'Gusset seam', 'Gusset seam', 'Gusset seam'],
    grain: { from: { x: W / 2, y: L * 0.25 }, to: { x: W / 2, y: L * 0.75 } },
    annotations: [label(W * 0.15, L / 2 + 1.5, 'Bias: stretches in')],
    cutCount: 2,
  })
}

/**
 * Kangaroo pocket for a hoodie or sweatshirt: cut on the fold at the centre front, with curved
 * hand openings on the sides. Its placement is marked on the front.
 */
export function generateKangarooPocket(o: { halfWidthMm: number; heightMm: number; seamMm: number }): PatternPiece {
  const w = Math.max(80, o.halfWidthMm)
  const h = Math.max(80, o.heightMm)
  const top = w * 0.62
  const pts: DraftPoint[] = [
    { x: 0, y: 0 },
    { x: top, y: 0, out: { x: top + (w - top) * 0.15, y: h * 0.35 } },
    { x: w, y: h * 0.62, in: { x: w - (w - top) * 0.25, y: h * 0.55 } },
    { x: w, y: h },
    { x: 0, y: h },
  ]
  const points = toPathPoints(pts)
  return buildPiece({
    name: 'Kangaroo pocket',
    points,
    seamMm: o.seamMm,
    seamPerSegment: { 1: 10, 4: 0 },
    edgeNames: ['Top edge', 'Hand opening', 'Side edge', 'Band seam', 'Centre front'],
    grain: { from: { x: w * 0.3, y: h * 0.3 }, to: { x: w * 0.3, y: h * 0.8 } },
    annotations: [label(w * 0.45, h * 0.35, 'Turn and topstitch the hand openings')],
    cutCount: 1,
    cutOnFold: true,
  })
}

/** Placement outline of a piece sewn onto another (pocket), as internal lines, shifted by (dx, dy). */
export function placementLines(points: { x: number; y: number }[], dx: number, dy: number, mirror = false): { x: number; y: number }[] {
  return points.map((p) => ({ x: (mirror ? -p.x : p.x) + dx, y: p.y + dy }))
}

/** Hood with a centre seam: neck edge as long as half the neckline. */
export function generateHood(o: { halfNecklineMm: number; heightMm: number; depthMm: number; seamMm: number }): PatternPiece {
  const H = Math.max(200, o.heightMm)
  const a = (12 * PI) / 180
  const half = Math.max(100, o.halfNecklineMm)
  const neck = { x: half * Math.cos(a), y: H - half * Math.sin(a) }
  const W = Math.max(Math.max(200, o.depthMm), neck.x + 30)
  const points = toPathPoints([
    { x: 0, y: 0, out: { x: W * 0.45, y: -12 } },
    { x: W * 0.85, y: H * 0.18, in: { x: W * 0.7, y: 0 }, out: { x: W * 1.0, y: H * 0.35 } },
    { x: neck.x, y: neck.y, in: { x: W, y: neck.y - H * 0.3 } },
    { x: 0, y: H },
  ])
  return buildPiece({
    name: 'Hood',
    edgeNames: ['Hood centre seam', 'Hood centre seam', 'Neck edge', 'Front edge'],
    points,
    seamMm: o.seamMm,
    seamPerSegment: { 3: 30 },
    grain: { from: { x: W * 0.4, y: H * 0.3 }, to: { x: W * 0.4, y: H * 0.75 } },
    notches: [notchAt(points, 2, half * 0.45)],
    annotations: [label(10, H * 0.5, 'Fold front edge 3 cm')],
    cutCount: 2,
  })
}


/**
 * Shirt collar stand: the band that stands up round the neck, under the collar. Its lower edge
 * is sewn to the neckline and curves up toward the front so it hugs the neck; it runs on past
 * the centre front by the button extension, where a button and buttonhole close it. Drawn whole
 * (centre back in the middle); cut 2, one interfaced.
 */
export function generateCollarStand(o: { necklineMm: number; backNeckMm: number; heightMm: number; extensionMm: number; seamMm: number }): PatternPiece {
  const L = Math.max(150, o.necklineMm / 2)
  const H = Math.max(20, o.heightMm)
  const ext = Math.max(8, o.extensionMm)
  const rise = Math.min(18, H * 0.5)
  const end = L + ext
  const tip = L + ext * 0.35
  // Clockwise: the top (collar seam) left to right, down the front end, the neck edge back.
  const pts: DraftPoint[] = [
    { x: -tip, y: -rise * 0.6, in: { x: -end, y: -rise * 0.6 + 4 }, out: { x: -tip + L * 0.4, y: -rise * 0.1 } },
    { x: 0, y: 0, in: { x: -L * 0.45, y: 0 }, out: { x: L * 0.45, y: 0 } },
    { x: tip, y: -rise * 0.6, in: { x: tip - L * 0.4, y: -rise * 0.1 }, out: { x: end, y: -rise * 0.6 + 4 } },
    { x: end, y: H - rise, in: { x: end + 2, y: H - rise - H * 0.55 }, out: { x: end - L * 0.45, y: H - rise * 0.15 } },
    { x: 0, y: H, in: { x: L * 0.45, y: H }, out: { x: -L * 0.45, y: H } },
    { x: -end, y: H - rise, in: { x: -end + L * 0.45, y: H - rise * 0.15 }, out: { x: -end - 2, y: H - rise - H * 0.55 } },
  ]
  const points = toPathPoints(pts)
  // Notches on the neck edge: centre back, shoulders, centre front.
  const front = L - o.backNeckMm
  const piece = buildPiece({
    name: 'Collar stand',
    points,
    seamMm: Math.min(o.seamMm, 10),
    edgeNames: ['Collar seam', 'Collar seam', 'Stand end', 'Neckline seam', 'Neckline seam', 'Stand end'],
    grain: { from: { x: -L * 0.3, y: H * 0.45 }, to: { x: L * 0.3, y: H * 0.45 } },
    notches: [notchAt(points, 4, 0), notchAt(points, 4, o.backNeckMm), notchAt(points, 4, L), notchAt(points, 3, ext), notchAt(points, 3, ext + front)],
    annotations: [label(-L * 0.35, H * 0.55, 'Collar stand: notches at CB, shoulders and CF'), label(L + 2, H * 0.3, 'Buttonhole'), label(-end + 2, H * 0.3, 'Button')],
    internal: [[{ x: tip - 6, y: H * 0.4 - 6 }, { x: tip - 6, y: H * 0.4 + 6 }]],
    cutCount: 2,
  })
  return { ...piece, interfacingCount: 1 }
}

/**
 * Shirt collar (the fall), sewn into the top of the stand: its neck edge is as long as the
 * stand's top edge between the centre front notches; pointed ends. Drawn whole; cut 2, one
 * interfaced.
 */
export function generateShirtCollar(o: { neckEdgeMm: number; backNeckMm: number; depthMm: number; pointMm: number; seamMm: number }): PatternPiece {
  const L = Math.max(140, o.neckEdgeMm / 2)
  const D = Math.max(30, o.depthMm)
  const P = Math.max(D, o.pointMm)
  const spring = 8
  // Clockwise: the outer edge left to right, down the front point, the neck edge back.
  const pts: DraftPoint[] = [
    { x: -L - 22, y: D - spring - P },
    { x: 0, y: 0, in: { x: -L * 0.5, y: -2 }, out: { x: L * 0.5, y: -2 } },
    { x: L + 22, y: D - spring - P },
    { x: L, y: D - spring, out: { x: L * 0.55, y: D } },
    { x: 0, y: D, in: { x: L * 0.45, y: D }, out: { x: -L * 0.45, y: D } },
    { x: -L, y: D - spring, in: { x: -L * 0.55, y: D } },
  ]
  const points = toPathPoints(pts)
  const piece = buildPiece({
    name: 'Collar',
    points,
    seamMm: Math.min(o.seamMm, 10),
    edgeNames: ['Outer edge', 'Outer edge', 'Collar point', 'Stand seam', 'Stand seam', 'Collar point'],
    grain: { from: { x: -L * 0.3, y: D * 0.5 }, to: { x: L * 0.3, y: D * 0.5 } },
    notches: [notchAt(points, 4, 0), notchAt(points, 4, o.backNeckMm), notchAt(points, 3, L - o.backNeckMm)],
    annotations: [label(-L * 0.4, D * 0.6, 'Collar: sew into the top of the stand')],
    cutCount: 2,
  })
  return { ...piece, interfacingCount: 1 }
}

/**
 * Continuous placket for a sleeve slit: one strip bound round both sides of the slit, folded to
 * the inside at the back. No allowance: cut as drawn.
 */
export function generateSleevePlacket(o: { slitMm: number; finishedWidthMm: number }): PatternPiece {
  const L = Math.max(60, o.slitMm) * 2 + 10
  const W = Math.max(8, o.finishedWidthMm) * 2 + 20
  const points = toPathPoints([
    { x: 0, y: 0 },
    { x: L, y: 0 },
    { x: L, y: W },
    { x: 0, y: W },
  ])
  return buildPiece({
    name: 'Sleeve placket',
    points,
    seamMm: 0,
    edgeNames: ['Sewn edge', 'End', 'Folded edge', 'End'],
    grain: { from: { x: L * 0.3, y: W / 2 }, to: { x: L * 0.7, y: W / 2 } },
    notches: [notchAt(points, 0, L / 2)],
    internal: [[{ x: 0, y: W / 2 }, { x: L, y: W / 2 }]],
    annotations: [label(4, W + 5, 'No allowance. Sew to the slit (notch at its top), fold over, stitch')],
    cutCount: 2,
  })
}

/** The welt of a welt pocket: a strip folded in half lengthwise that fills the pocket opening. */
export function generateWelt(o: { openingMm: number; finishedWidthMm: number; seamMm: number }): PatternPiece {
  return foldedBand({
    name: 'Welt',
    lengthMm: o.openingMm + 2 * Math.min(o.seamMm, 10) + 10,
    widthMm: o.finishedWidthMm * 2 + 2 * Math.min(o.seamMm, 10),
    seamMm: 0,
    cutCount: 2,
    interfacing: 2,
    edgeNames: ['Fold edge', 'Welt end', 'Sewn edge', 'Welt end'],
    notes: ['Allowance included'],
  })
}

/** A welt pocket's bag: one piece folded at the bottom, sewn up both sides. */
export function generateWeltPocketBag(o: { openingMm: number; depthMm: number; seamMm: number }): PatternPiece {
  const W = o.openingMm + 50
  const H = Math.max(120, o.depthMm) * 2
  const points = toPathPoints([
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: H },
    { x: 0, y: H },
  ])
  return buildPiece({
    name: 'Welt pocket bag',
    points,
    seamMm: Math.min(o.seamMm, 10),
    edgeNames: ['Top edge', 'Side edge', 'Top edge', 'Side edge'],
    grain: { from: { x: W / 2, y: H * 0.2 }, to: { x: W / 2, y: H * 0.8 } },
    internal: [[{ x: 0, y: H / 2 }, { x: W, y: H / 2 }]],
    annotations: [label(6, H / 2 - 3, 'Fold'), label(6, 12, 'Top edges to the welt and the facing')],
    cutCount: 2,
  })
}
