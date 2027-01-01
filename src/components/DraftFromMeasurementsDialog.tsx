import { useEffect, useMemo, useRef, useState } from 'react'
import { DialogShell } from './DialogShell'
import { PatternPreview } from './PatternPreview'
import { CupNote } from './CupNote'
import { MeasurementFigure } from './MeasurementFigure'
import { finishedMeasurements } from '../services/finishedMeasurements'
import { formatLengthMm } from '../utils/units'
import { Button } from '../ui/Button'
import { useSettings } from '../context/SettingsContext'
import { useAppLayout } from '../context/AppLayoutContext'
import { useStatusBarActions } from '../context/StatusBarContext'
import type { PatternRecord } from '../services/repository'
import {
  BLOCKS,
  BLOCK_CATEGORIES,
  BODY_MEASUREMENT_INFO,
  DEFAULT_BODY_MEASUREMENTS,
  STANDARD_SIZES,
  checkBodyMeasurements,
  createBodyProfileId,
  createDraftedPattern,
  getBlock,
  loadBodyProfiles,
  upsertBodyProfile,
  withMeasurement,
  type BlockCategory,
  type BlockId,
  type BodyMeasurementKey,
  type BodyMeasurements,
  type BodyProfile,
  type ExtraOption,
  type ExtrasChoice,
} from '../services/blocks'
import { formatLengthForInput, parseLengthToMm } from '../utils/lengthInput'
import { garmentsForBlock, markUsed } from '../services/census'
import { t } from '../i18n'

export interface DraftFromMeasurementsDialogProps {
  open: boolean
  onClose: () => void
  initialBlock?: BlockId
  /** Open with this saved person's measurements loaded. */
  initialProfileId?: string
}

const DEFAULT_SEAM_MM: Record<'mm' | 'cm' | 'in', number> = {
  mm: 15,
  cm: 15,
  in: 15.875,
}

/** Measurement field that keeps the user's raw text while typing ("28 1/"), committing mm on blur. */
export function LengthField({
  id,
  label,
  hint,
  valueMm,
  units,
  warning,
  onCommit,
}: {
  id: string
  label: string
  hint?: string
  valueMm: number
  units: 'mm' | 'cm' | 'in'
  warning?: string
  onCommit: (mm: number) => void
}) {
  const [text, setText] = useState(() => formatLengthForInput(valueMm, units))
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setText(formatLengthForInput(valueMm, units))
  }, [valueMm, units, focused])
  const parsed = parseLengthToMm(text, units)
  const invalid = text.trim() !== '' && parsed == null
  return (
    <div className="flex flex-col" style={{ gap: 2 }}>
      <label
        htmlFor={id}
        className="text-small font-medium"
        style={{ color: 'var(--color-text)' }}
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          className="input-base w-full text-small"
          style={{
            padding: '6px 36px 6px 10px',
            fontFamily: "'IBM Plex Mono', monospace",
            borderColor:
              invalid || warning ? 'var(--color-warning)' : undefined,
          }}
          value={text}
          aria-invalid={invalid || undefined}
          aria-describedby={`${id}-hint`}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setText(e.target.value)
            const mm = parseLengthToMm(e.target.value, units)
            if (mm != null && mm > 0) onCommit(mm)
          }}
          onBlur={() => {
            setFocused(false)
            if (parsed != null && parsed > 0)
              setText(formatLengthForInput(parsed, units))
          }}
        />
        <span
          className="absolute right-3 top-1/2 -translate-y-1/2 text-xs pointer-events-none"
          style={{ color: 'var(--color-text-muted)' }}
          aria-hidden
        >
          {units}
        </span>
      </div>
      <span
        id={`${id}-hint`}
        className="text-xs"
        style={{
          color:
            invalid || warning
              ? 'var(--color-warning)'
              : 'var(--color-text-muted)',
          lineHeight: 1.35,
        }}
      >
        {invalid
          ? units === 'in'
            ? t('Type a number, e.g. 28 1/2')
            : t('Type a number')
          : (warning ?? hint)}
      </span>
    </div>
  )
}

export function DraftFromMeasurementsDialog({
  open,
  onClose,
  initialBlock,
  initialProfileId,
}: DraftFromMeasurementsDialogProps) {
  const { settings } = useSettings()
  const units = settings.units
  const { openDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()

  const [blockId, setBlockId] = useState<BlockId>(initialBlock ?? 'skirt-aline')
  const [figureKey, setFigureKey] = useState<BodyMeasurementKey>('bust')
  const [category, setCategory] = useState<BlockCategory | 'All'>('All')
  const garmentListRef = useRef<HTMLDivElement>(null)
  // Opened on a garment further down the list (from the home page): show all garments and
  // bring it into view. Runs after the dialog has rendered its list.
  useEffect(() => {
    if (open) setCategory('All')
  }, [open])
  useEffect(() => {
    if (!open) return
    const id = requestAnimationFrame(() =>
      garmentListRef.current
        ?.querySelector('[aria-checked="true"]')
        ?.scrollIntoView({ block: 'nearest' })
    )
    return () => cancelAnimationFrame(id)
  }, [open, blockId])
  const [profiles, setProfiles] = useState<BodyProfile[]>(() =>
    loadBodyProfiles()
  )
  const [profileId, setProfileId] = useState<string>(
    () => loadBodyProfiles()[0]?.id ?? 'new'
  )
  const [profileName, setProfileName] = useState<string>(
    () => loadBodyProfiles()[0]?.name ?? t('Me')
  )
  const [m, setM] = useState<BodyMeasurements>(
    () =>
      loadBodyProfiles()[0]?.measurements ?? { ...DEFAULT_BODY_MEASUREMENTS }
  )
  const [seamMm, setSeamMm] = useState<number>(DEFAULT_SEAM_MM[units])
  /** Details switched away from the garment's default (pockets, zip…), by garment. */
  const [extrasByBlock, setExtrasByBlock] = useState<Partial<Record<BlockId, ExtrasChoice>>>({})
  const [remember, setRemember] = useState(true)
  const [patternName, setPatternName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)

  useEffect(() => {
    if (!open) return
    const list = loadBodyProfiles()
    setProfiles(list)
    if (initialBlock) setBlockId(initialBlock)
    const preset = initialProfileId
      ? list.find((p) => p.id === initialProfileId)
      : undefined
    if (preset) {
      setProfileId(preset.id)
      setProfileName(preset.name)
      setM(preset.measurements)
    } else if (list.length && profileId === 'new' && !nameTouched) {
      setProfileId(list[0].id)
      setProfileName(list[0].name)
      setM(list[0].measurements)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialBlock, initialProfileId])

  const block = getBlock(blockId)
  const extras = extrasByBlock[block.id]
  const extraOn = (id: ExtraOption['id']) => extras?.[id] ?? block.extras.find((e) => e.id === id)?.defaultOn ?? false
  const warnings = useMemo(() => {
    const all = checkBodyMeasurements(m)
    const map: Partial<Record<BodyMeasurementKey, string>> = {}
    for (const w of all) if (block.uses.includes(w.key)) map[w.key] = w.message
    return map
  }, [m, block])

  const pieces = useMemo(() => {
    try {
      return block.draft(m, { seamMm, hemMm: Math.max(seamMm, 30), extras })
    } catch {
      return []
    }
  }, [block, m, seamMm, extras])

  const finished = useMemo(() => finishedMeasurements(blockId, m as unknown as Record<string, number>, pieces), [blockId, m, pieces])

  const thumbs = useMemo(
    () =>
      Object.fromEntries(
        BLOCKS.map((b) => [
          b.id,
          b.draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 0, hemMm: 0 }),
        ])
      ),
    []
  )

  const defaultName = `${block.name} — ${profileName.trim() || 'my size'}`
  const effectiveName =
    nameTouched && patternName.trim() ? patternName.trim() : defaultName

  const groups = useMemo(() => {
    const order: Array<'Around the body' | 'Lengths' | 'Arms & shoulders'> = [
      'Around the body',
      'Lengths',
      'Arms & shoulders',
    ]
    return order
      .map((g) => ({
        group: g,
        keys: block.uses.filter(
          (k, i, a) =>
            a.indexOf(k) === i && BODY_MEASUREMENT_INFO[k].group === g
        ),
      }))
      .filter((g) => g.keys.length)
  }, [block])

  if (!open) return null

  const loadSize = (id: string) => {
    if (id.startsWith('size:')) {
      const size = STANDARD_SIZES.find((s) => `size:${s.id}` === id)
      // A standard size only fills in the numbers — it's a starting point to adjust.
      if (size) setM({ ...size.m })
      return
    }
    const p = profiles.find((x) => x.id === id)
    if (p) {
      setProfileId(p.id)
      setProfileName(p.name)
      setM({ ...DEFAULT_BODY_MEASUREMENTS, ...p.measurements })
    }
  }

  const create = () => {
    if (!pieces.length) return
    if (remember) {
      const id = profileId === 'new' ? createBodyProfileId() : profileId
      const next = upsertBodyProfile({
        id,
        name: profileName.trim() || t('Me'),
        measurements: m,
        updatedAt: new Date().toISOString(),
      })
      setProfiles(next)
      setProfileId(id)
    }
    const sizeName = (profileName.trim() || 'Mine').slice(0, 24)
    for (const g of garmentsForBlock(block.id)) markUsed('garments', g)
    markUsed('features', 'measurements')
    const drafted = createDraftedPattern(block.id, sizeName, m, {
      seamMm,
      hemMm: Math.max(seamMm, 30),
      ...(extras ? { extras } : {}),
    })
    const grading = drafted.grading
    const now = new Date().toISOString()
    const docId = `block-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const record: PatternRecord = {
      id: docId,
      type: 'visual',
      name: effectiveName,
      description: t('{0} drafted from {1} measurements.', block.name, profileName.trim() || 'personal'),
      notes: '',
      tags: ['visual', 'block', block.id],
      sizes: grading.sizes,
      thumbnailPath: null,
      projectPath: null,
      createdAt: now,
      updatedAt: now,
      visual: { pieces: drafted.pieces, grading },
    }
    openDocument({
      id: docId,
      type: 'visual',
      name: effectiveName,
      pattern: record,
    })
    setMessage(
      t('{0} drafted — save it to keep it in My patterns.', block.name),
      3500
    )
    onClose()
  }

  const hasWarnings = Object.keys(warnings).length > 0

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-6xl"
      ariaLabel={t('Draft a pattern from your measurements')}
      header={
        <div>
          <h3 className="text-panel-title">{t('Draft from your measurements')}</h3>
          <p
            className="text-small"
            style={{ color: 'var(--color-text-muted)', marginTop: 2 }}
          >
            {t('Pick a garment, enter your measurements, and get a pattern drafted to fit you — with seam allowance, darts, notches and grainlines already marked.')}
          </p>
        </div>
      }
    >
      <div
        className="grid min-h-0"
        style={{
          gridTemplateColumns: '220px 400px minmax(0,1fr)',
          gap: 'var(--space-5)',
          height: 'min(64vh, 620px)',
        }}
      >
        {/* 1 — garment */}
        <div
          className="flex flex-col min-h-0"
          style={{ gap: 'var(--space-2)' }}
        >
          <span className="section-label">{t('1 · Garment')}</span>
          <div
            className="flex flex-wrap"
            style={{ gap: 4 }}
            role="group"
            aria-label={t('Show garments')}
          >
            {(['All', ...BLOCK_CATEGORIES] as const).map((c) => (
              <button
                key={c}
                type="button"
                className="toggle-chip"
                aria-pressed={category === c}
                onClick={() => {
                  setCategory(c)
                  const first =
                    c === 'All' ? null : BLOCKS.find((b) => b.category === c)
                  if (first && getBlock(blockId).category !== c)
                    setBlockId(first.id)
                }}
              >
                {c === 'All' ? t('All') : c === 'Tops & bodices' ? t('Tops') : t(c)}
              </button>
            ))}
          </div>
          <div
            ref={garmentListRef}
            className="flex flex-col overflow-auto min-h-0"
            style={{ gap: 'var(--space-2)' }}
            role="radiogroup"
            aria-label={t('Garment')}
          >
            {(category === 'All' ? BLOCK_CATEGORIES : [category]).flatMap(
              (cat) => [
                <span
                  key={cat}
                  className="text-xs font-medium"
                  style={{
                    color: 'var(--color-text-muted)',
                    marginTop:
                      cat === BLOCK_CATEGORIES[0] || category !== 'All'
                        ? 0
                        : 'var(--space-2)',
                  }}
                >
                  {t(cat)}
                </span>,
                ...BLOCKS.filter((b) => b.category === cat).map((b) => {
                  const active = b.id === blockId
                  return (
                    <button
                      key={b.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setBlockId(b.id)}
                      className="flex items-center text-left focus-outline transition-colors"
                      style={{
                        gap: 'var(--space-3)',
                        padding: 'var(--space-2)',
                        borderRadius: 'var(--input-radius)',
                        border: `1px solid ${active ? 'var(--color-accent)' : 'var(--color-border-subtle)'}`,
                        background: active
                          ? 'var(--color-accent-subtle)'
                          : 'var(--color-panel)',
                      }}
                    >
                      <PatternPreview
                        pieces={thumbs[b.id]}
                        detailed={false}
                        style={{ width: 52, height: 44, flexShrink: 0 }}
                        label={t('{0} thumbnail', b.name)}
                      />
                      <span className="min-w-0">
                        <span
                          className="block text-small font-medium"
                          style={{ color: 'var(--color-text)' }}
                        >
                          {b.name}
                        </span>
                        <span
                          className="block text-xs"
                          style={{ color: 'var(--color-text-muted)' }}
                        >
                          {b.pieces.join(' · ')}
                        </span>
                      </span>
                    </button>
                  )
                }),
              ]
            )}
          </div>
        </div>

        {/* 2 — measurements */}
        <div
          className="flex flex-col min-h-0"
          style={{ gap: 'var(--space-3)' }}
        >
          <span className="section-label">{t('2 · Your measurements')}</span>
          <div className="flex items-end" style={{ gap: 'var(--space-2)' }}>
            <label className="flex flex-col flex-1 min-w-0" style={{ gap: 2 }}>
              <span
                className="text-xs"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {t('Who is it for?')}
              </span>
              <input
                className="input-base text-small"
                style={{ padding: '6px 10px' }}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                aria-label={t('Name for these measurements')}
              />
            </label>
            <label className="flex flex-col" style={{ gap: 2 }}>
              <span
                className="text-xs"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {t('Start from')}
              </span>
              <select
                className="input-base text-small"
                style={{ padding: '6px 8px', maxWidth: 140 }}
                value=""
                onChange={(e) => loadSize(e.target.value)}
                aria-label={t('Load saved measurements or a standard size')}
              >
                <option value="" disabled>
                  {t('Choose…')}
                </option>
                {profiles.length > 0 && (
                  <optgroup label={t('Saved')}>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label={t('Standard size')}>
                  {STANDARD_SIZES.map((s) => (
                    <option key={s.id} value={`size:${s.id}`}>
                      {s.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          </div>
          <div className="flex min-h-0 flex-1" style={{ gap: 'var(--space-3)' }}>
          <div
            className="flex flex-col overflow-auto min-h-0 pr-1 flex-1 min-w-0"
            style={{ gap: 'var(--space-4)' }}
            onFocusCapture={(e) => {
              const key = (e.target as HTMLElement).id?.replace(/^bm-/, '')
              if (key && key in BODY_MEASUREMENT_INFO) setFigureKey(key as BodyMeasurementKey)
            }}
            onMouseOver={(e) => {
              const row = (e.target as HTMLElement).closest('[data-measurement]')
              const key = row?.getAttribute('data-measurement')
              if (key) setFigureKey(key as BodyMeasurementKey)
            }}
          >
            {groups.map(({ group, keys }) => (
              <fieldset
                key={group}
                className="flex flex-col"
                style={{ gap: 'var(--space-3)' }}
              >
                <legend
                  className="text-xs font-medium"
                  style={{
                    color: 'var(--color-text-muted)',
                    marginBottom: 'var(--space-2)',
                  }}
                >
                  {t(group)}
                </legend>
                {keys.map((k) => (
                  <div key={k} data-measurement={k}>
                    <LengthField
                      id={`bm-${k}`}
                      label={BODY_MEASUREMENT_INFO[k].label}
                      hint={BODY_MEASUREMENT_INFO[k].howTo}
                      valueMm={m[k]}
                      units={units}
                      warning={warnings[k]}
                      onCommit={(mm) =>
                        setM((prev) => withMeasurement(prev, k, mm))
                      }
                    />
                    {k === 'highBust' && <CupNote m={m} />}
                  </div>
                ))}
              </fieldset>
            ))}
            <fieldset
              className="flex flex-col"
              style={{ gap: 'var(--space-3)' }}
            >
              <legend
                className="text-xs font-medium"
                style={{
                  color: 'var(--color-text-muted)',
                  marginBottom: 'var(--space-2)',
                }}
              >
                {t('Sewing')}
              </legend>
              <LengthField
                id="bm-seam"
                label={t('Seam allowance')}
                hint={
                  units === 'in'
                    ? t('5/8 in is standard for dressmaking.')
                    : t('1.5 cm is standard for dressmaking.')
                }
                valueMm={seamMm}
                units={units}
                onCommit={(mm) => setSeamMm(Math.min(50, mm))}
              />
            </fieldset>
            {block.extras.length > 0 && (
              <fieldset className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
                <legend className="text-xs font-medium" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>
                  {t('Details')}
                </legend>
                {block.extras.map((e) => (
                  <label key={e.id} className="flex items-start text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
                    <input
                      type="checkbox"
                      className="checkbox-ds mt-0.5"
                      checked={extraOn(e.id)}
                      onChange={(ev) => setExtrasByBlock((prev) => ({ ...prev, [block.id]: { ...prev[block.id], [e.id]: ev.target.checked } }))}
                    />
                    <span>
                      {e.label}
                      <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
                        {e.hint}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
          </div>
          <div className="shrink-0" style={{ paddingTop: 'var(--space-1)' }}>
            <MeasurementFigure active={block.uses.includes(figureKey) ? figureKey : block.uses[0] ?? null} />
          </div>
          </div>
        </div>

        {/* 3 — preview */}
        <div
          className="flex flex-col min-h-0 min-w-0"
          style={{ gap: 'var(--space-2)' }}
        >
          <div className="flex items-baseline justify-between">
            <span className="section-label">{t('3 · Preview')}</span>
            <span
              className="text-xs"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {t('Updates as you type')}
            </span>
          </div>
          <div
            className="flex-1 min-h-0 relative"
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border-subtle)',
              borderRadius: 'var(--panel-radius)',
              backgroundImage:
                'linear-gradient(var(--color-grid) 1px, transparent 1px), linear-gradient(90deg, var(--color-grid) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            <PatternPreview
              pieces={pieces}
              className="absolute inset-0 w-full h-full"
              label={t('{0} preview', block.name)}
            />
          </div>
          <p
            className="text-small"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {block.description}
          </p>
          {finished.length > 0 && (
            <div className="text-small" aria-label={t('Finished garment')}>
              <span className="section-label">{t('Finished garment')}</span>
              <dl className="flex flex-wrap" style={{ columnGap: 'var(--space-4)', rowGap: 2, marginTop: 2 }}>
                {finished.map((f) => (
                  <div key={f.key} className="flex" style={{ gap: 6 }}>
                    <dt style={{ color: 'var(--color-text-muted)' }}>{f.label}</dt>
                    <dd className="m-0 font-medium">
                      {formatLengthMm(f.finishedMm, units, units === 'mm' ? 0 : 1)}
                      {f.bodyMm != null && (
                        <span style={{ color: 'var(--color-text-muted)' }}>
                          {' '}
                          {t('({0} ease)', `${f.finishedMm - f.bodyMm >= 0 ? '+' : '−'}${formatLengthMm(Math.abs(f.finishedMm - f.bodyMm), units, units === 'mm' ? 0 : 1)}`)}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <div
            className="flex flex-wrap items-center"
            style={{ gap: 'var(--space-3)', marginTop: 'var(--space-1)' }}
          >
            <label
              className="flex flex-col flex-1"
              style={{ gap: 2, minWidth: 200 }}
            >
              <span
                className="text-xs"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {t('Pattern name')}
              </span>
              <input
                className="input-base text-small"
                style={{ padding: '6px 10px' }}
                value={nameTouched ? patternName : defaultName}
                onChange={(e) => {
                  setNameTouched(true)
                  setPatternName(e.target.value)
                }}
              />
            </label>
            <label
              className="flex items-center text-small self-end"
              style={{ gap: 6, paddingBottom: 8 }}
            >
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              {t('Remember measurements')}
            </label>
            <div className="self-end">
              <Button
                variant="primary"
                size="lg"
                onClick={create}
                disabled={!pieces.length}
              >
                {hasWarnings ? t('Draft anyway') : t('Draft my pattern')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </DialogShell>
  )
}
