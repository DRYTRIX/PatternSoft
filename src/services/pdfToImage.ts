/**
 * Renders the first page of a PDF to a PNG data URL for use as a canvas background.
 * Worker is loaded from pdf.worker.min.mjs (copied to public/), under the app's base path.
 */

import * as pdfjsLib from 'pdfjs-dist'

let workerInitialized = false

function initWorker(): void {
  if (workerInitialized) return
  if (typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      `${import.meta.env.BASE_URL || '/'}pdf.worker.min.mjs`,
      window.location.href,
    ).href
    workerInitialized = true
  }
}

/**
 * Renders the first page of the PDF to a PNG data URL.
 * @param data - PDF file as ArrayBuffer (e.g. from FileReader.readAsArrayBuffer)
 * @param scale - Scale factor for resolution (default 1.5 for sharper image)
 */
export async function pdfFirstPageToDataUrl(data: ArrayBuffer, scale = 1.5): Promise<string> {
  initWorker()
  const pdf = await pdfjsLib.getDocument({ data }).promise
  const page = await pdf.getPage(1)
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = viewport.width
  canvas.height = viewport.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')
  await page.render({
    canvasContext: ctx,
    canvas,
    viewport,
    intent: 'display',
  }).promise
  return canvas.toDataURL('image/png')
}
