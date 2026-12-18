import { useEffect, useMemo, useState } from 'react'
import type { GradingTable, PatternPiece } from '../types/visual'
import {
  STANDARD_SIZES,
  addDraftedSizes,
  canDraftMoreSizes,
  getBlock,
  loadBodyProfiles,
  removeSize,
  type BlockId,
  type BodyProfile,
  type NewSize,
} from '../services/blocks'
import { DialogShell } from './DialogShell'
import { markUsed } from '../services/census'
import { t, tn } from '../i18n'

/**
 * Sizes for a pattern drafted from measurements: add standard sizes or someone's saved
 * measurements (each is re-drafted and graded from the base), or remove a size.
 */
export function SizesDialog({
  open,
  onClose,
  pieces,
  grading,
  onApply,
}: {
  open: boolean
  onClose: () => void
  pieces: PatternPiece[]
  grading: GradingTable
  /** Called with the new grading table and a short message for the status bar. */
  onApply: (next: GradingTable, message: string) => void
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [profiles, setProfiles] = useState<BodyProfile[]>([])
  useEffect(() => {
    if (!open) return
    setPicked(new Set())
    setProfiles(loadBodyProfiles())
  }, [open])

  const draftable = canDraftMoreSizes(pieces, grading)
  const blockName = grading.draftSource ? getBlock(grading.draftSource.blockId as BlockId).name : ''
  const existing = useMemo(() => new Set(grading.sizes), [grading.sizes])

  const candidates: { key: string; name: string; label: string; size: NewSize }[] = useMemo(
    () => [
      ...STANDARD_SIZES.filter((s) => !existing.has(s.id)).map((s) => ({
        key: `std:${s.id}`,
        name: s.id,
        label: s.label,
        size: { name: s.id, measurements: s.m },
      })),
      ...profiles
        .filter((p) => !existing.has(p.name.slice(0, 24)))
        .map((p) => ({
          key: `profile:${p.id}`,
          name: p.name.slice(0, 24),
          label: t('{0} — saved measurements', p.name),
          size: { name: p.name.slice(0, 24), measurements: p.measurements },
        })),
    ],
    [existing, profiles]
  )

  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const apply = () => {
    const sizes = candidates.filter((c) => picked.has(c.key)).map((c) => c.size)
    if (!sizes.length) return
    const { grading: next, skippedPieces } = addDraftedSizes(pieces, grading, sizes)
    markUsed('features', 'grading')
    const added = sizes.map((s) => s.name).join(', ')
    onApply(
      next,
      skippedPieces.length
        ? t('Added {0}. {1} kept one size — its outline was changed by hand.', added, skippedPieces.join(', '))
        : tn(sizes.length, 'Added size {1}.', 'Added sizes {1}.', added)
    )
    onClose()
  }

  return (
    <DialogShell open={open} onClose={onClose} header={t('Sizes')} maxWidth="max-w-lg" ariaLabel={t('Sizes')}>
      <div className="flex flex-col text-small" style={{ gap: 'var(--space-4)' }}>
        <section className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
          <h3 className="section-label">{t('In this pattern')}</h3>
          <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
            {grading.sizes.map((s) => (
              <span
                key={s}
                className="inline-flex items-center"
                style={{
                  gap: 6,
                  padding: '3px 4px 3px 10px',
                  borderRadius: 999,
                  border: '1px solid var(--color-border)',
                  background: s === grading.baseSize ? 'var(--color-accent-subtle)' : 'transparent',
                }}
              >
                {s}
                {s === grading.baseSize ? (
                  <span className="text-xs" style={{ color: 'var(--color-text-muted)', paddingRight: 6 }}>
                    {t('base')}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 20, height: 20 }}
                    aria-label={t('Remove size {0}', s)}
                    title={t('Remove size {0}', s)}
                    onClick={() => onApply(removeSize(grading, s), t('Removed size {0}.', s))}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
            {t('You edit the')}{' '}<strong>{t('base')}</strong>{' '}{t('size; changes you make to it carry over to every other size.')}
          </p>
        </section>

        {draftable ? (
          <section className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            <h3 className="section-label">{t('Add sizes')}</h3>
            <p className="text-xs" style={{ color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
              {t('Each size is drafted from its own measurements with the same')}{' '}{/^[A-Z]-/.test(blockName) ? blockName : blockName.toLowerCase()}{' '}{t('recipe.')}
            </p>
            {candidates.length === 0 ? (
              <p style={{ color: 'var(--color-text-muted)' }}>{t('Every standard size and saved person is already in this pattern.')}</p>
            ) : (
              <div className="grid grid-cols-2" style={{ gap: '6px var(--space-3)' }}>
                {candidates.map((c) => (
                  <label key={c.key} className="flex items-center cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                    <input type="checkbox" className="checkbox-ds" checked={picked.has(c.key)} onChange={() => toggle(c.key)} />
                    {c.label}
                  </label>
                ))}
              </div>
            )}
          </section>
        ) : (
          <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
            {t("This pattern wasn't drafted from measurements, so sizes can't be drafted automatically. To grade it by hand, open")}{' '}<strong>{t('Advanced → Grading')}</strong>{' '}{t('in the right panel.')}
          </p>
        )}

        <div className="flex justify-end" style={{ gap: 'var(--space-2)' }}>
          {draftable && (
            <button type="button" className="btn-secondary px-3 py-2 text-small" onClick={onClose}>
              {t('Cancel')}
            </button>
          )}
          {draftable && (
            <button type="button" className="btn-primary px-3 py-2 text-small" disabled={picked.size === 0} onClick={apply}>
              {picked.size ? tn(picked.size, 'Add {0} size', 'Add {0} sizes') : t('Add sizes')}
            </button>
          )}
        </div>
      </div>
    </DialogShell>
  )
}
