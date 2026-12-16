import { followFacings } from '../services/facing'
import { followBands } from '../services/patternEdges'
import { useEffect, useMemo, useState } from 'react'
import { DialogShell } from './DialogShell'
import { PatternPreview } from './PatternPreview'
import { CupNote } from './CupNote'
import { LengthField } from './DraftFromMeasurementsDialog'
import { Button } from '../ui/Button'
import { useSettings } from '../context/SettingsContext'
import {
  BLOCKS,
  BODY_MEASUREMENT_INFO,
  DEFAULT_BODY_MEASUREMENTS,
  checkBodyMeasurements,
  loadBodyProfiles,
  redraftBaseSize,
  upsertBodyProfile,
  withMeasurement,
  type BodyMeasurementKey,
  type BodyMeasurements,
  type RedraftResult,
} from '../services/blocks'
import type { GradingTable, PatternPiece } from '../types/visual'
import { formatLengthMm } from '../utils/units'
import { t, tn, tName } from '../i18n'

export interface ChangeMeasurementsDialogProps {
  open: boolean
  onClose: () => void
  pieces: PatternPiece[]
  grading: GradingTable
  onApply: (result: RedraftResult, message: string) => void
}

const GROUPS = ['Around the body', 'Lengths', 'Arms & shoulders'] as const

/** "My waist changed": new numbers for a pattern drafted from measurements, keeping hand changes. */
export function ChangeMeasurementsDialog({ open, onClose, pieces, grading, onApply }: ChangeMeasurementsDialogProps) {
  const { settings } = useSettings()
  const units = settings.units
  const src = grading.draftSource
  const block = BLOCKS.find((b) => b.id === src?.blockId)
  const stored = src?.measurementsBySize[grading.baseSize]
  const original = useMemo<BodyMeasurements>(
    () => ({ ...DEFAULT_BODY_MEASUREMENTS, ...(stored as Partial<BodyMeasurements> | undefined) }),
    [stored],
  )
  const [m, setM] = useState<BodyMeasurements>(original)
  const profile = useMemo(
    () => (open ? loadBodyProfiles().find((p) => p.name.trim() === grading.baseSize.trim()) : undefined),
    [open, grading.baseSize],
  )
  const [saveToProfile, setSaveToProfile] = useState(true)

  useEffect(() => {
    if (open) setM(original)
  }, [open, original])

  const changed = useMemo(
    () => (block ? block.uses.filter((k, i, a) => a.indexOf(k) === i && Math.abs(m[k] - original[k]) > 0.05) : []),
    [block, m, original],
  )

  const preview = useMemo<(RedraftResult & { followed: string[] }) | null>(() => {
    if (!src || !stored) return null
    try {
      const r = redraftBaseSize(pieces, grading, m)
      // Facings follow the pieces they were made from.
      const f = followFacings(pieces, r.pieces, r.grading)
      // Waistbands and bindings sized to the pattern follow its waist / neckline.
      const b = followBands(pieces, f.pieces, f.grading)
      return { pieces: b.pieces, grading: b.grading, skippedPieces: [...r.skippedPieces, ...f.skipped], followed: [...f.followed, ...b.followed] }
    } catch {
      return null
    }
  }, [pieces, grading, m, src, stored])

  const warnings = useMemo(() => {
    const map: Partial<Record<BodyMeasurementKey, string>> = {}
    if (!block) return map
    for (const w of checkBodyMeasurements(m)) if (block.uses.includes(w.key)) map[w.key] = w.message
    return map
  }, [m, block])

  if (!open || !block || !stored) return null

  const groups = GROUPS.map((g) => ({
    group: g,
    keys: block.uses.filter((k, i, a) => a.indexOf(k) === i && BODY_MEASUREMENT_INFO[k].group === g),
  })).filter((g) => g.keys.length)

  const fmt = (mm: number) => formatLengthMm(mm, units, units === 'in' ? 2 : 1)
  const otherSizes = grading.sizes.filter((s) => s !== grading.baseSize)

  const apply = () => {
    if (!preview || !changed.length) return
    if (profile && saveToProfile) {
      upsertBodyProfile({ ...profile, measurements: { ...profile.measurements, ...m }, updatedAt: new Date().toISOString() })
    }
    const what = changed.map((k) => BODY_MEASUREMENT_INFO[k].label.toLowerCase()).join(', ')
    const skipped = preview.skippedPieces.length
      ? ' ' + tn(preview.skippedPieces.length, '{1} kept as it was: points were added or removed by hand.', '{1} kept as they were: points were added or removed by hand.', preview.skippedPieces.map(tName).join(', '))
      : ''
    onApply(preview, t('Pattern redrafted with the new {0}.{1} Undo with Ctrl+Z.', what, skipped))
    onClose()
  }

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-4xl"
      titleId="change-measurements-title"
      header={
        <div className="min-w-0">
          <h3 id="change-measurements-title" className="text-panel-title">
            {t('Change measurements · {0}', grading.baseSize)}
          </h3>
          <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
            {t('The')}{' '}{/^[A-Z]-/.test(block.name) ? block.name : block.name.toLowerCase()}{' '}{t('pattern is drafted again with the new numbers. Changes you made by hand (a longer hem, moved notches, reshaped curves) are kept.')}
          </p>
        </div>
      }
    >
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]" style={{ gap: 'var(--space-6)' }}>
        <div className="flex flex-col overflow-y-auto" style={{ gap: 'var(--space-4)', maxHeight: 'min(60vh, 520px)', paddingRight: 4 }}>
          {groups.map(({ group, keys }) => (
            <fieldset key={group} className="grid sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
              <legend className="text-xs font-medium" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>
                {t(group)}
              </legend>
              {keys.map((k) => (
                <div key={k}>
                  <LengthField
                    id={`cm-${k}`}
                    label={BODY_MEASUREMENT_INFO[k].label}
                    hint={Math.abs(m[k] - original[k]) > 0.05 ? t('Was {0}', fmt(original[k])) : BODY_MEASUREMENT_INFO[k].howTo}
                    valueMm={m[k]}
                    units={units}
                    warning={warnings[k]}
                    onCommit={(mm) => setM((prev) => withMeasurement(prev, k, mm))}
                  />
                  {k === 'highBust' && <CupNote m={m} />}
                </div>
              ))}
            </fieldset>
          ))}
        </div>

        <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
          <div
            className="relative"
            style={{
              height: 280,
              border: '1px solid var(--color-border-subtle)',
              borderRadius: 'var(--input-radius)',
              background: 'var(--color-app-bg)',
            }}
          >
            {preview && (
              <PatternPreview pieces={preview.pieces} className="absolute inset-0 w-full h-full" label={t('Redrafted pattern preview')} />
            )}
          </div>
          <div className="text-small" aria-live="polite" style={{ color: 'var(--color-text-muted)' }}>
            {changed.length ? (
              <ul className="flex flex-col" style={{ gap: 2 }}>
                {changed.map((k) => (
                  <li key={k}>
                    <span style={{ color: 'var(--color-text)' }}>{BODY_MEASUREMENT_INFO[k].label}</span>: {fmt(original[k])} →{' '}
                    <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{fmt(m[k])}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              t('Type a new number on the left to see the pattern change.')
            )}
            {otherSizes.length > 0 && changed.length > 0 && (
              <p style={{ marginTop: 'var(--space-2)' }}>
                {t('The other sizes (')}{otherSizes.join(', ')}{t(') are graded again from the new')}{' '}{grading.baseSize}.
              </p>
            )}
            {preview && preview.followed.length > 0 && changed.length > 0 && (
              <p style={{ marginTop: 'var(--space-2)' }}>
                {preview.followed.join(', ')} {preview.followed.length > 1 ? t('follow the pieces they were') : t('follows the piece it was')}{' '}{t('made from.')}
              </p>
            )}
            {preview && preview.skippedPieces.length > 0 && changed.length > 0 && (
              <p style={{ marginTop: 'var(--space-2)', color: 'var(--color-warning)' }}>
                {preview.skippedPieces.join(', ')}{' '}{t("can't follow: points were added or removed by hand. It stays as it is.")}
              </p>
            )}
          </div>
          {profile && (
            <label className="flex items-start text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input
                type="checkbox"
                className="checkbox-ds"
                style={{ marginTop: 2 }}
                checked={saveToProfile}
                onChange={(e) => setSaveToProfile(e.target.checked)}
              />
              <span>{t('Also update the saved measurements for “{0}”', profile.name)}</span>
            </label>
          )}
        </div>
      </div>

      <div className="flex justify-end flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-5)' }}>
        <Button variant="secondary" onClick={onClose}>
          {t('Cancel')}
        </Button>
        <Button variant="primary" disabled={!changed.length || !preview} onClick={apply}>
          {t('Redraft pattern')}
        </Button>
      </div>
    </DialogShell>
  )
}
