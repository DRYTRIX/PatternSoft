import type { GradingTable, PatternPiece } from '../types/visual'
import {
  applyGradingToPiece,
  getBoundsForPieces,
  pieceToPathD,
  pieceToSeamAllowancePathD,
} from './visualEngine'
import { notchLine } from './pieceRendering'

function openPrintWindow(html: string, title: string) {
  const win = window.open(
    '',
    '_blank',
    'noopener,noreferrer,width=1024,height=768'
  )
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
    opts.sizeName === opts.grading.baseSize
      ? p
      : applyGradingToPiece(p, opts.grading, opts.sizeName)
  )
  const b = getBoundsForPieces(sizedPieces)
  const width = Math.max(1, b.maxX - b.minX + margin * 2)
  const height = Math.max(1, b.maxY - b.minY + margin * 2)
  const minX = b.minX - margin
  const minY = b.minY - margin

  const elements: string[] = []
  for (const p of sizedPieces) {
    elements.push(
      `<path d="${pieceToPathD(p)}" fill="none" stroke="#000" stroke-width="0.6" />`
    )
    if (includeSeamAllowance) {
      const sa = pieceToSeamAllowancePathD(p)
      if (sa)
        elements.push(
          `<path d="${sa}" fill="none" stroke="#DC2626" stroke-width="0.4" stroke-dasharray="6 4" />`
        )
    }
    if (includeGrainlines && p.grainLine) {
      const gl = p.grainLine
      elements.push(
        `<path d="M ${gl.from.x} ${gl.from.y} L ${gl.to.x} ${gl.to.y}" fill="none" stroke="#0C9C90" stroke-width="0.5" stroke-dasharray="4 3" />`
      )
    }
    if (includeNotches && (p.notches?.length ?? 0) > 0) {
      for (const n of p.notches) {
        const seg = notchLine(p, n)
        if (!seg) continue
        elements.push(
          `<path d="M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}" fill="none" stroke="#000" stroke-width="0.5" />`
        )
      }
    }
    if (includePieceLabels && (p.name ?? '').trim()) {
      const pb = getBoundsForPieces([p])
      const cx = (pb.minX + pb.maxX) / 2
      const cy = (pb.minY + pb.maxY) / 2
      elements.push(
        `<text x="${cx}" y="${cy}" font-size="6" text-anchor="middle" fill="#334155">${escapeHtml(p.name)}</text>`
      )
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

function paperSizeMm(size: 'A4' | 'A1' | 'A0' | 'Letter'): {
  w: number
  h: number
  css: string
} {
  switch (size) {
    case 'Letter':
      return { w: 215.9, h: 279.4, css: 'letter' }
    case 'A1':
      return { w: 594, h: 841, css: 'A1' }
    case 'A0':
      return { w: 841, h: 1189, css: 'A0' }
    default:
      return { w: 210, h: 297, css: 'A4' }
  }
}

const DEFAULT_OVERLAP_MM = 15
const REG_MARK_SIZE_MM = 8

/** Draw registration mark (L-shape) at corner. pos: 'tl'|'tr'|'br'|'bl'. Origin at corner. */
function registrationMarkSvg(
  pos: 'tl' | 'tr' | 'br' | 'bl',
  x: number,
  y: number,
  size: number
): string {
  const s = size
  let path: string
  switch (pos) {
    case 'tl':
      path = `M ${x} ${y + s} V ${y} H ${x + s}`
      break
    case 'tr':
      path = `M ${x + s} ${y} V ${y + s} H ${x}`
      break
    case 'br':
      path = `M ${x} ${y} V ${y + s} H ${x + s}`
      break
    case 'bl':
      path = `M ${x + s} ${y + s} V ${y} H ${x}`
      break
    default:
      path = ''
  }
  return `<path d="${path}" fill="none" stroke="#000" stroke-width="0.5"/>`
}

/** Which pieces intersect a tile (by bounding box in pattern space). */
function pieceNamesInTile(
  sizedPieces: PatternPiece[],
  tileMinX: number,
  tileMinY: number,
  tileMaxX: number,
  tileMaxY: number
): string[] {
  const names: string[] = []
  for (const p of sizedPieces) {
    const pb = getBoundsForPieces([p])
    if (
      pb.maxX >= tileMinX &&
      pb.minX <= tileMaxX &&
      pb.maxY >= tileMinY &&
      pb.minY <= tileMaxY
    ) {
      const name = (p.name ?? '').trim()
      if (name) names.push(name)
    }
  }
  return names
}

export function buildTiledPrintSvgsFromPieces(opts: {
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  paperSize: 'A4' | 'A1' | 'A0' | 'Letter'
  scalePercent: number
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
  includeCutLines?: boolean
  includeRegistrationMarks?: boolean
  overlapMm?: number
  includeTilePieceLabels?: boolean
}): {
  rows: number
  cols: number
  paper: { w: number; h: number; css: string }
  svgs: string[]
} {
  const margin = opts.marginMm ?? 10
  const includeSeamAllowance = opts.includeSeamAllowance ?? true
  const includeGrainlines = opts.includeGrainlines ?? true
  const includeNotches = opts.includeNotches ?? true
  const includePieceLabels = opts.includePieceLabels ?? false
  const includeCutLines = opts.includeCutLines ?? false
  const includeRegistrationMarks = opts.includeRegistrationMarks ?? true
  const overlapMm = opts.overlapMm ?? DEFAULT_OVERLAP_MM
  const includeTilePieceLabels = opts.includeTilePieceLabels ?? true
  const scale = Math.max(
    0.1,
    Math.min(5, (Number(opts.scalePercent) || 100) / 100)
  )
  const paper = paperSizeMm(opts.paperSize)

  const sizedPieces = opts.pieces.map((p) =>
    opts.sizeName === opts.grading.baseSize
      ? p
      : applyGradingToPiece(p, opts.grading, opts.sizeName)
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
    elements.push(
      `<path d="${pieceToPathD(p)}" fill="none" stroke="#000" stroke-width="0.6" />`
    )
    if (includeSeamAllowance) {
      const sa = pieceToSeamAllowancePathD(p)
      if (sa)
        elements.push(
          `<path d="${sa}" fill="none" stroke="#DC2626" stroke-width="0.4" stroke-dasharray="6 4" />`
        )
    }
    if (includeGrainlines && p.grainLine) {
      const gl = p.grainLine
      elements.push(
        `<path d="M ${gl.from.x} ${gl.from.y} L ${gl.to.x} ${gl.to.y}" fill="none" stroke="#0C9C90" stroke-width="0.5" stroke-dasharray="4 3" />`
      )
    }
    if (includeNotches && (p.notches?.length ?? 0) > 0) {
      for (const n of p.notches) {
        const seg = notchLine(p, n)
        if (!seg) continue
        elements.push(
          `<path d="M ${seg.a.x} ${seg.a.y} L ${seg.b.x} ${seg.b.y}" fill="none" stroke="#000" stroke-width="0.5" />`
        )
      }
    }
    if (includePieceLabels && (p.name ?? '').trim()) {
      const pb = getBoundsForPieces([p])
      const cx = (pb.minX + pb.maxX) / 2
      const cy = (pb.minY + pb.maxY) / 2
      elements.push(
        `<text x="${cx}" y="${cy}" font-size="6" text-anchor="middle" fill="#334155">${escapeHtml(p.name)}</text>`
      )
    }
  }

  const paths = elements.join('\n')

  const svgs: string[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tileX = c * paper.w
      const tileY = r * paper.h
      const overlap = overlapMm
      const gTransform = `translate(${margin + overlap - tileX} ${margin + overlap - tileY}) scale(${scale}) translate(${-b.minX} ${-b.minY})`
      const cut = includeCutLines
        ? `\n  <rect x="5" y="5" width="${paper.w - 10}" height="${paper.h - 10}" fill="none" stroke="#999" stroke-width="0.25" stroke-dasharray="2 2"/>`
        : ''
      const tileMinX = (tileX - margin - overlap) / scale + b.minX
      const tileMinY = (tileY - margin - overlap) / scale + b.minY
      const tileMaxX = (tileX + paper.w - margin - overlap) / scale + b.minX
      const tileMaxY = (tileY + paper.h - margin - overlap) / scale + b.minY
      const pieceNames = includeTilePieceLabels
        ? pieceNamesInTile(sizedPieces, tileMinX, tileMinY, tileMaxX, tileMaxY)
        : []
      const tileLabel =
        pieceNames.length > 0
          ? `Tile ${r + 1}/${rows} · ${c + 1}/${cols} · ${pieceNames.slice(0, 3).join(', ')}${pieceNames.length > 3 ? '…' : ''}`
          : `Tile ${r + 1}/${rows} · ${c + 1}/${cols}`
      const regMarks = includeRegistrationMarks
        ? [
            registrationMarkSvg('tl', 0, 0, REG_MARK_SIZE_MM),
            registrationMarkSvg(
              'tr',
              paper.w - REG_MARK_SIZE_MM,
              0,
              REG_MARK_SIZE_MM
            ),
            registrationMarkSvg(
              'br',
              paper.w - REG_MARK_SIZE_MM,
              paper.h - REG_MARK_SIZE_MM,
              REG_MARK_SIZE_MM
            ),
            registrationMarkSvg(
              'bl',
              0,
              paper.h - REG_MARK_SIZE_MM,
              REG_MARK_SIZE_MM
            ),
          ].join('\n  ')
        : ''
      svgs.push(
        `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"\n  width="${paper.w}mm" height="${paper.h}mm"\n  viewBox="0 0 ${paper.w} ${paper.h}">\n  <rect x="0" y="0" width="${paper.w}" height="${paper.h}" fill="none" stroke="#ddd" stroke-width="0.2"/>${cut}\n  <g transform="${gTransform}">\n    ${paths}\n  </g>\n  ${regMarks}\n  <text x="${paper.w - 6}" y="${paper.h - 6}" font-size="3" text-anchor="end" fill="#666">${escapeHtml(tileLabel)}</text>\n</svg>`
      )
    }
  }
  return { rows, cols, paper, svgs }
}

export function printPatternTiledFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  grading: GradingTable
  sizeName: string
  paperSize: 'A4' | 'A1' | 'A0' | 'Letter'
  scalePercent: number
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
  includeCutLines?: boolean
  includeRegistrationMarks?: boolean
  overlapMm?: number
  includeTilePieceLabels?: boolean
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
