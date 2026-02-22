import { exportSvgFromPieces } from './svg'
import type { PatternPiece } from '../../types/visual'

export async function exportPngFromPieces(opts: {
  title: string
  pieces: PatternPiece[]
  dpi?: number
  background?: 'transparent' | 'white'
  marginMm?: number
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  includePieceLabels?: boolean
}): Promise<Uint8Array> {
  const dpi = Math.max(36, Math.min(1200, Number(opts.dpi ?? 300) || 300))
  const background = opts.background ?? 'transparent'
  const svg = exportSvgFromPieces({
    title: opts.title,
    pieces: opts.pieces,
    marginMm: opts.marginMm,
    includeSeamAllowance: opts.includeSeamAllowance,
    includeGrainlines: opts.includeGrainlines,
    includeNotches: opts.includeNotches,
    includePieceLabels: opts.includePieceLabels,
  })

  const wMatch = svg.match(/width="([0-9.]+)mm"/)
  const hMatch = svg.match(/height="([0-9.]+)mm"/)
  const wMm = wMatch ? Number(wMatch[1]) : null
  const hMm = hMatch ? Number(hMatch[1]) : null
  if (!wMm || !hMm || !Number.isFinite(wMm) || !Number.isFinite(hMm)) {
    throw new Error('Unable to determine SVG dimensions for PNG export')
  }
  const pxPerMm = dpi / 25.4
  const wPx = Math.max(1, Math.ceil(wMm * pxPerMm))
  const hPx = Math.max(1, Math.ceil(hMm * pxPerMm))

  const blob = new Blob([svg], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    const loaded = new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Failed to load SVG for PNG export'))
    })
    img.src = url
    await loaded

    const canvas = document.createElement('canvas')
    canvas.width = wPx
    canvas.height = hPx
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')
    if (background === 'white') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, wPx, hPx)
    }
    ctx.drawImage(img, 0, 0, wPx, hPx)

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG'))), 'image/png')
    })
    const ab = await pngBlob.arrayBuffer()
    return new Uint8Array(ab)
  } finally {
    URL.revokeObjectURL(url)
  }
}

