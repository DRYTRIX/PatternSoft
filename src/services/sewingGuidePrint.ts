/** The sewing guide as a printable page (A4 or Letter, whichever the printer uses). */
import type { GuideUnits, SewingGuide } from './sewingGuide'
import { formatFabricLength, INTERFACING_WIDTH_MM } from './layout/cutting'
import { openPrintWindow } from './printPattern'
import { t } from '../i18n'

export function fabricAmount(mm: number | null, units: GuideUnits): string {
  return mm == null ? t('too narrow') : formatFabricLength(mm, units)
}

export function interfacingWidthLabel(units: GuideUnits): string {
  return units === 'in' ? '36″' : `${INTERFACING_WIDTH_MM / 10} cm`
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** The guide as a standalone HTML document. */
export function sewingGuideHtml(guide: SewingGuide, title: string, units: GuideUnits): string {
  const rows = guide.fabrics
    .map((f) => `<tr><th>${esc(f.label)}</th><td>${esc(f.lengths.map((l) => t('{0} at {1} wide', fabricAmount(l.lengthMm, units), l.widthLabel)).join(' · '))}</td></tr>`)
    .join('')
  const interfacing =
    guide.interfacingMm != null
      ? `<tr><th>${esc(t('Fusible interfacing'))}</th><td>${esc(t('{0} at {1} wide', formatFabricLength(guide.interfacingMm, units), interfacingWidthLabel(units)))}</td></tr>`
      : ''
  const notions = guide.notions.map((n) => `<li>${esc(n)}</li>`).join('')
  const steps = guide.steps.map((s) => `<li><b>${esc(s.title)}.</b> ${esc(s.text)}</li>`).join('')
  return `<!doctype html>
<html lang="${esc(document.documentElement.lang || 'en')}">
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<style>
  @page { margin: 15mm; }
  body { font: 11pt/1.45 Helvetica, Arial, sans-serif; color: #111; margin: 0; }
  h1 { font-size: 18pt; margin: 0 0 2mm; }
  h2 { font-size: 12pt; color: #0c7f75; margin: 6mm 0 2mm; text-transform: uppercase; letter-spacing: .04em; }
  p.muted { color: #555; margin: 1mm 0 2mm; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 2mm; }
  th, td { text-align: left; padding: 1.2mm 3mm 1.2mm 0; border-top: .3mm solid #ddd; vertical-align: top; }
  th { white-space: nowrap; }
  ul { margin: 1mm 0; padding-left: 6mm; }
  ol { padding-left: 7mm; }
  ol li { margin-bottom: 2mm; break-inside: avoid; }
</style>
</head>
<body>
<h1>${esc(title)}</h1>
<h2>${esc(t('What you need'))}</h2>
<p class="muted">${esc(guide.suggestedFabrics)}</p>
<table>${rows}${interfacing}</table>
<ul>${notions}</ul>
<h2>${esc(t('Sewing steps'))}</h2>
<p class="muted">${esc(t('Sew with the seam allowance on the pattern, right sides together unless a step says otherwise, and press each seam as you go.'))}</p>
<ol>${steps}</ol>
<script>
  window.addEventListener('load', () => { window.focus(); window.print(); });
  window.addEventListener('afterprint', () => window.close());
</script>
</body>
</html>`
}

export function printSewingGuide(guide: SewingGuide, title: string, units: GuideUnits): void {
  openPrintWindow(sewingGuideHtml(guide, title, units), title)
}
