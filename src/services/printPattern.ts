import type { GradingTable, PatternPiece } from '../types/visual'
import { applyGradingToPiece, getBoundsForPieces, pieceToPathD, pieceToSeamAllowancePathD } from './visualEngine'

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

function notchLine(piece: PatternPiece, notch: PatternPiece['notches'][number]): { a: XY; b: XY } | null {
  const pts = piece.points
  const n = pts.length
  const segCount = piece.closed ? n : n - 1
  const i = pts.findIndex((pp) => pp.id === notch.pointId)
  if (i < 0 || i >= segCount) return null
  const a0 = pts[i]
  const b0 = pts[(i + 1) % n]
  const t = clamp01(notch.t)
  const useCurve = !!a0.curve?.out && !!b0.curve?.in
  const at = (() => {
    if (useCurve && a0.curve && b0.curve) {
      const ac = a0.curve
      const bc = b0.curve
      return (tt: number) => cubicAt(
        { x: a0.x, y: a0.y },
        { x: ac.out.x, y: ac.out.y },
        { x: bc.in.x, y: bc.in.y },
        { x: b0.x, y: b0.y },
        clamp01(tt)
      )
    }
    return (tt: number) => lerpPt({ x: a0.x, y: a0.y }, { x: b0.x, y: b0.y }, clamp01(tt))
  })()
  const p = at(t)
  const p2 = at(Math.min(1, t + 0.02))
  const tx = p2.x - p.x
  const ty = p2.y - p.y
  const tl = Math.hypot(tx, ty) || 1
  const ux = tx / tl
  const uy = ty / tl
  const nLeft = { x: -uy, y: ux }
  const nRight = { x: uy, y: -ux }
  const nn = notch.side === 'left' ? nLeft : nRight
  const a = { x: p.x + nn.x * 2, y: p.y + nn.y * 2 }
  const b = { x: p.x + nn.x * 10, y: p.y + nn.y * 10 }
  return { a, b }
}

function openPrintWindow(html: string, title: string) {
  const win = window.open('', '_blank', 'noopener,noreferrer,width=1024,height=768')
  if (!win) {
    throw new Error(
      'Unable to open the print window. Your browser likely blocked the popup — please allow popups for this app and try again.'
    )
  }
  win.document.open()
  win.document.write(html)
  win.document.title = title
  win.document.close()
  win.focus()
}

export function buildPrintSvgFromPieces(opts: {
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
}): string {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false

  const sizedPieces = opts.pieces.map((p) =>
    opts.sizeName === opts.grading.baseSize ? p : applyGradingToPiece(p, opts.grading, opts.sizeName)
  )
  const b = getBoundsForPieces(sizedPieces)
  const width = Math.max(1, b.maxX - b.minX + margin * 2)
  const height = Math.max(1, b.maxY - b.minY + margin * 2)
  const minX = b.minX - margin
  const minY = b.minY - margin

  const elements: string[] = []
  for (const p of sizedPieces) {
    elements.push(`<path d="${pieceToPathD(p)}" fill="none" stroke="#000" stroke-width="0.6" />`)
    if (includeSeamAllowance) {
      const sa = pieceToSeamAllowancePathD(p)
      if (sa) elements.push(`<path d="${sa}" fill="none" stroke="#DC2626" stroke-width="0.4" stroke-dasharray="6 4" />`)
    }
    if (includeGrainlines && p.grainLine) {
      const gl = p.grainLine
      elements.push(`<path d="M ${gl.from.x} ${gl.from.y} L ${gl.to.x} ${gl.to.y}" fill="none" stroke="#0EA5A4" stroke-width="0.5" stroke-dasharray="4 3" />`)
    }
    if (includeNotches && (p.notches?.length ?? 0) > 0) {
      for (const n of p.notches) {
        const seg = notchLine(p, n)
        if (!seg) continue
        elements.push(`<path d="M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}" fill="none" stroke="#000" stroke-width="0.5" />`)
      }
    }
    if (includePieceLabels && (p.name ?? '').trim()) {
      const pb = getBoundsForPieces([p])
      const cx = (pb.minX + pb.maxX) / 2
      const cy = (pb.minY + pb.maxY) / 2
      elements.push(`<text x="${cx}" y="${cy}" font-size="6" text-anchor="middle" fill="#334155">${escapeHtml(p.name)}</text>`)
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="${minX} ${minY} ${width} ${height}">\n${elements.join('\n')}\n</svg>`
}

export function printPatternFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
}) {
  const svg = buildPrintSvgFromPieces(opts)

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(opts.title)}</title>
    <style>
      html, body { margin: 0; padding: 0; background: #fff; }
      svg { display: block; }
      @media print {
        html, body { margin: 0; padding: 0; }
      }
    </style>
  </head>
  <body>
    ${svg}
    <script>
      window.addEventListener('load', () => {
        window.focus();
        window.print();
      });
      window.addEventListener('afterprint', () => window.close());
    </script>
  </body>
</html>`

  openPrintWindow(html, opts.title)
}

function paperSizeMm(size: 'A4' | 'Letter'): { w: number; h: number; css: string } {
  if (size === 'Letter') return { w: 215.9, h: 279.4, css: 'letter' }
  return { w: 210, h: 297, css: 'A4' }
}

export function buildTiledPrintSvgsFromPieces(opts: {
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  paperSize: 'A4' | 'Letter'
  scalePercent: number
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
  includeCutLines?: boolean
}): { rows: number; cols: number; paper: { w: number; h: number; css: string }; svgs: string[] } {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false
  const includeCutLines = opts.includeCutLines ?? false
  const scale = Math.max(0.1, Math.min(5, (Number(opts.scalePercent) || 100) / 100))
  const paper = paperSizeMm(opts.paperSize)

  const sizedPieces = opts.pieces.map((p) =>
    opts.sizeName === opts.grading.baseSize ? p : applyGradingToPiece(p, opts.grading, opts.sizeName)
  )
  const b = getBoundsForPieces(sizedPieces)
  const baseW = Math.max(1, b.maxX - b.minX)
  const baseH = Math.max(1, b.maxY - b.minY)
  const totalW = baseW * scale + margin * 2
  const totalH = baseH * scale + margin * 2

  const cols = Math.max(1, Math.ceil(totalW / paper.w))
  const rows = Math.max(1, Math.ceil(totalH / paper.h))

  const elements: string[] = []
  for (const p of sizedPieces) {
    elements.push(`<path d="${pieceToPathD(p)}" fill="none" stroke="#000" stroke-width="0.6" />`)
    if (includeSeamAllowance) {
      const sa = pieceToSeamAllowancePathD(p)
      if (sa) elements.push(`<path d="${sa}" fill="none" stroke="#DC2626" stroke-width="0.4" stroke-dasharray="6 4" />`)
    }
    if (includeGrainlines && p.grainLine) {
      const gl = p.grainLine
      elements.push(`<path d="M ${gl.from.x} ${gl.from.y} L ${gl.to.x} ${gl.to.y}" fill="none" stroke="#0EA5A4" stroke-width="0.5" stroke-dasharray="4 3" />`)
    }
    if (includeNotches && (p.notches?.length ?? 0) > 0) {
      for (const n of p.notches) {
        const seg = notchLine(p, n)
        if (!seg) continue
        elements.push(`<path d="M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}" fill="none" stroke="#000" stroke-width="0.5" />`)
      }
    }
    if (includePieceLabels && (p.name ?? '').trim()) {
      const pb = getBoundsForPieces([p])
      const cx = (pb.minX + pb.maxX) / 2
      const cy = (pb.minY + pb.maxY) / 2
      elements.push(`<text x="${cx}" y="${cy}" font-size="6" text-anchor="middle" fill="#334155">${escapeHtml(p.name)}</text>`)
    }
  }

  const paths = elements.join('\n')

  const svgs: string[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tileX = c * paper.w
      const tileY = r * paper.h
      const gTransform = `translate(${margin - tileX} ${margin - tileY}) scale(${scale}) translate(${-b.minX} ${-b.minY})`
      const cut = includeCutLines ? `\n  <rect x="5" y="5" width="${paper.w - 10}" height="${paper.h - 10}" fill="none" stroke="#999" stroke-width="0.25" stroke-dasharray="2 2"/>` : ''
      svgs.push(`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"\n  width="${paper.w}mm" height="${paper.h}mm"\n  viewBox="0 0 ${paper.w} ${paper.h}">\n  <rect x="0" y="0" width="${paper.w}" height="${paper.h}" fill="none" stroke="#ddd" stroke-width="0.2"/>${cut}\n  <g transform="${gTransform}">\n    ${paths}\n  </g>\n  <text x="${paper.w - 6}" y="${paper.h - 6}" font-size="3" text-anchor="end" fill="#666">${r + 1}/${rows} · ${c + 1}/${cols}</text>\n</svg>`)
    }
  }
  return { rows, cols, paper, svgs }
}

export function printPatternTiledFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  paperSize: 'A4' | 'Letter'
  scalePercent: number
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
  includeCutLines?: boolean
}) {
  const { paper, svgs } = buildTiledPrintSvgsFromPieces(opts)
  const pages = svgs.map((svg) => `\n<div class="page">\n${svg}\n</div>\n`)
  const html = `<!doctype html>\n<html>\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title>${escapeHtml(opts.title)}</title>\n    <style>\n      @page { size: ${paper.css}; margin: 0; }\n      html, body { margin: 0; padding: 0; background: #fff; }\n      .page { break-after: page; page-break-after: always; }\n      svg { display: block; }\n    </style>\n  </head>\n  <body>\n    ${pages.join('')}\n    <script>\n      window.addEventListener('load', () => {\n        window.focus();\n        window.print();\n      });\n      window.addEventListener('afterprint', () => window.close());\n    </script>\n  </body>\n</html>`
  openPrintWindow(html, opts.title)
}

export function printSvg1to1(opts: { title: string; svgString: string }) {
  const safeTitle = escapeHtml(opts.title)
  const vbMatch = opts.svgString.match(/viewBox\\s*=\\s*["']([^"']+)["']/i)
  const viewBox = vbMatch?.[1]?.trim() ?? null
  const parts = viewBox ? viewBox.split(/[\\s,]+/).map(Number) : []
  const vbW = parts.length === 4 && Number.isFinite(parts[2]) ? parts[2] : null
  const vbH = parts.length === 4 && Number.isFinite(parts[3]) ? parts[3] : null

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <style>
      html, body { margin: 0; padding: 0; background: #fff; }
      svg { display: block; }
      @media print {
        html, body { margin: 0; padding: 0; }
      }
    </style>
  </head>
  <body>
    ${opts.svgString}
    <script>
      window.addEventListener('load', () => {
        const svg = document.querySelector('svg');
        if (svg) {
          const vbW = ${vbW ?? 'null'};
          const vbH = ${vbH ?? 'null'};
          if (vbW && vbH) {
            svg.setAttribute('width', vbW + 'mm');
            svg.setAttribute('height', vbH + 'mm');
          }
        }
        window.focus();
        window.print();
      });
      window.addEventListener('afterprint', () => window.close());
    </script>
  </body>
</html>`

  openPrintWindow(html, opts.title)
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

