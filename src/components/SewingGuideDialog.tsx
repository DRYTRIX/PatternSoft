import { DialogShell } from './DialogShell'
import { formatFabricLength } from '../services/layout/cutting'
import { fabricAmount, interfacingWidthLabel, printSewingGuide } from '../services/sewingGuidePrint'
import type { GuideUnits, SewingGuide } from '../services/sewingGuide'
import { t } from '../i18n'

/** What to buy and how to sew a pattern drafted from measurements. */
export function SewingGuideDialog({
  open,
  onClose,
  guide,
  title,
  units,
}: {
  open: boolean
  onClose: () => void
  guide: SewingGuide | null
  title: string
  units: GuideUnits
}) {
  if (!open || !guide) return null
  const muted = { color: 'var(--color-text-muted)' }
  return (
    <DialogShell open={open} onClose={onClose} header={t('How to sew it')} maxWidth="max-w-2xl">
      <div className="space-y-4 text-small" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
        <section aria-labelledby="guide-need">
          <h4 id="guide-need" className="section-label mb-2">
            {t('What you need')}
          </h4>
          <p className="mb-2" style={muted}>
            {guide.suggestedFabrics}
          </p>
          <table className="w-full mb-2" style={{ borderCollapse: 'collapse' }}>
            <tbody>
              {guide.fabrics.map((f) => (
                <tr key={f.label} style={{ borderTop: '1px solid var(--color-border-subtle)' }}>
                  <th scope="row" className="text-left font-medium py-1 pr-3" style={{ whiteSpace: 'nowrap' }}>
                    {f.label}
                  </th>
                  <td className="py-1">
                    {f.lengths.map((l) => t('{0} at {1} wide', fabricAmount(l.lengthMm, units), l.widthLabel)).join(' · ')}
                  </td>
                </tr>
              ))}
              {guide.interfacingMm != null && (
                <tr style={{ borderTop: '1px solid var(--color-border-subtle)' }}>
                  <th scope="row" className="text-left font-medium py-1 pr-3">
                    {t('Fusible interfacing')}
                  </th>
                  <td className="py-1">{t('{0} at {1} wide', formatFabricLength(guide.interfacingMm, units), interfacingWidthLabel(units))}</td>
                </tr>
              )}
            </tbody>
          </table>
          <ul className="list-disc pl-5 space-y-0.5">
            {guide.notions.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <p className="mt-2" style={muted}>
            {t('Fabric amounts are worked out from your pattern pieces laid out on folded fabric, rounded up to what a shop sells. Buy a little more for a fabric with a one-way print or nap, and for shrinkage.')}
          </p>
        </section>
        <section aria-labelledby="guide-steps">
          <h4 id="guide-steps" className="section-label mb-2">
            {t('Sewing steps')}
          </h4>
          <p className="mb-2" style={muted}>
            {t('Sew with the seam allowance on the pattern, right sides together unless a step says otherwise, and press each seam as you go.')}
          </p>
          <ol className="space-y-2">
            {guide.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span
                  className="shrink-0 inline-flex items-center justify-center rounded-full font-medium"
                  style={{ width: 22, height: 22, background: 'var(--color-accent-subtle, var(--color-panel))', color: 'var(--color-accent)' }}
                  aria-hidden
                >
                  {i + 1}
                </span>
                <span>
                  <span className="font-medium">{s.title}.</span> {s.text}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={() => printSewingGuide(guide, title, units)}>
          {t('Print')}
        </button>
        <button type="button" className="btn-primary px-3 py-1.5 text-small" onClick={onClose}>
          {t('Done')}
        </button>
      </div>
    </DialogShell>
  )
}
