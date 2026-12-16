import { useEffect, useMemo } from 'react'
import type { GradingTable, PatternPiece } from '../types/visual'
import { applyGradingToPiece } from '../services/visualEngine'
import { seamMatches, sleeveCapFit, type CapFitStatus, type SeamMatch } from '../services/fit/seamFit'
import { formatLengthMm } from '../utils/units'
import type { Units } from '../context/SettingsContext'
import { markUsed } from '../services/census'
import { t, tName } from '../i18n'

const STATUS_TEXT: Record<CapFitStatus, { label: string; tone: 'ok' | 'warn' }> = {
  short: { label: t('too short'), tone: 'warn' },
  tight: { label: t('little ease: fine for knits'), tone: 'ok' },
  good: { label: t('good for woven fabric'), tone: 'ok' },
  full: { label: t('full: ease it in carefully'), tone: 'ok' },
  'too-much': { label: t('too much: will pucker'), tone: 'warn' },
}

/**
 * "Does it fit together?" for seams the pattern knows about. Today: sleeve cap vs armhole, per
 * size — the measurement sewists check by walking the seams with a tape measure.
 */
export function SeamFitSummary({ pieces, grading, units }: { pieces: PatternPiece[]; grading: GradingTable; units: Units }) {
  useEffect(() => markUsed('features', 'seam_check'), [])
  const { rows, seams, offIn } = useMemo(() => {
    const sizes = grading.sizes?.length ? grading.sizes : [grading.baseSize]
    const sizedBy = new Map(sizes.map((size) => [size, size === grading.baseSize ? pieces : pieces.map((p) => applyGradingToPiece(p, grading, size))]))
    const rows = sizes
      .map((size) => {
        const fit = sleeveCapFit(sizedBy.get(size)!)
        return fit ? { size, fit } : null
      })
      .filter((r): r is NonNullable<typeof r> => r != null)
    const seams = seamMatches(sizedBy.get(grading.baseSize) ?? pieces)
    // Seams that are fine in the base size but not in another size.
    const offIn = new Map<string, string[]>()
    for (const size of sizes) {
      if (size === grading.baseSize) continue
      for (const m of seamMatches(sizedBy.get(size)!)) {
        if (m.status !== 'off') continue
        offIn.set(m.seam, [...(offIn.get(m.seam) ?? []), size])
      }
    }
    return { rows, seams, offIn }
  }, [pieces, grading])

  if (!rows.length && !seams.length) return null
  const fmt = (mm: number) => formatLengthMm(mm, units, units === 'mm' ? 0 : 1)
  const many = rows.length > 1

  return (
    <section className="panel-chrome" style={{ padding: 'var(--space-3)', marginTop: 'var(--space-3)' }} aria-label={t('How the seams fit together')}>
      <h4 className="section-label" style={{ marginBottom: 'var(--space-2)' }}>
        {t('Seams that sew together')}
      </h4>
      {seams.length > 0 && (
        <ul className="list-none p-0 m-0 flex flex-col" style={{ gap: 'var(--space-2)', marginBottom: rows.length ? 'var(--space-3)' : 0 }}>
          {seams.map((m) => (
            <SeamRow key={m.seam} m={m} fmt={fmt} offIn={offIn.get(m.seam)} />
          ))}
        </ul>
      )}
      {rows.length > 0 && (
      <>
      <div className="text-small" style={{ fontWeight: 600 }}>
        {t('Sleeve cap ↔ armhole')}
      </div>
      <table className="text-small" style={{ width: '100%', borderCollapse: 'collapse', marginTop: 'var(--space-1)' }}>
        <thead>
          <tr style={{ color: 'var(--color-text-muted)', textAlign: 'left' }}>
            {many && <th style={{ fontWeight: 500 }}>{t('Size')}</th>}
            <th style={{ fontWeight: 500 }}>{t('Cap')}</th>
            <th style={{ fontWeight: 500 }}>{t('Armhole')}</th>
            <th style={{ fontWeight: 500 }}>{t('Ease')}</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {rows.map(({ size, fit }) => {
            const st = STATUS_TEXT[fit.status]
            return (
              <tr key={size} title={st.label}>
                {many && <td>{size}</td>}
                <td>{fmt(fit.capMm)}</td>
                <td>{fmt(fit.armholeMm)}</td>
                <td style={{ color: st.tone === 'warn' ? 'var(--color-warning)' : 'var(--color-success)', fontWeight: 600 }}>
                  {fit.easeMm >= 0 ? '+' : '−'}
                  {fmt(Math.abs(fit.easeMm))}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {(() => {
        const base = rows.find((r) => r.size === grading.baseSize) ?? rows[0]
        const st = STATUS_TEXT[base.fit.status]
        return (
          <p className="text-small" style={{ marginTop: 'var(--space-2)', color: 'var(--color-text-muted)' }}>
            <span style={{ color: st.tone === 'warn' ? 'var(--color-warning)' : 'var(--color-success)', fontWeight: 600 }}>
              {st.label.charAt(0).toUpperCase() + st.label.slice(1)}.
            </span>{' '}
            {t('Ease is how much longer the cap is than the armhole; it is eased in so the sleeve rounds over the shoulder. About')}{' '}
            {units === 'in' ? t('⅜–1½ in') : t('1–4 cm')}{' '}{t('is usual for woven fabric.')}
          </p>
        )
      })()}
      </>
      )}
    </section>
  )
}

function SeamRow({ m, fmt, offIn }: { m: SeamMatch; fmt: (mm: number) => string; offIn?: string[] }) {
  const warn = m.status === 'off'
  const a = m.aPieces.map(tName).join(' + ')
  const b = m.bPieces.map(tName).join(' + ')
  const verdict =
    m.status === 'match'
      ? t('Same length')
      : m.status === 'eased'
        ? t('{0} {1} longer, eased in', b, fmt(m.diffMm))
        : m.diffMm > 0
          ? t('{0} {1} longer than {2}', b, fmt(m.diffMm), a)
          : t('{0} {1} longer than {2}', a, fmt(-m.diffMm), b)
  return (
    <li className="text-small">
      <div className="flex items-baseline justify-between" style={{ gap: 'var(--space-2)' }}>
        <span style={{ fontWeight: 600 }}>{tName(m.seam)}</span>
        <span style={{ color: warn ? 'var(--color-warning)' : 'var(--color-success)', fontWeight: 600, textAlign: 'right' }}>
          {warn ? '⚠ ' : '✓ '}
          {verdict}
        </span>
      </div>
      <div style={{ color: 'var(--color-text-muted)' }}>
        {a} {fmt(m.aMm)} · {b} {fmt(m.bMm)}
        {warn && t(' — adjust one side so they sew together without stretching.')}
      </div>
      {offIn?.length ? (
        <div style={{ color: 'var(--color-warning)' }}>{t('Doesn’t match in size')}{' '}{offIn.join(', ')}.</div>
      ) : null}
    </li>
  )
}
