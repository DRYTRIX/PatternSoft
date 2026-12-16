import { useEffect, useMemo, useState } from 'react'
import {
  BODY_MEASUREMENTS,
  BODY_PROFILES_CHANGED_EVENT,
  STANDARD_SIZES,
  checkBodyMeasurements,
  createBodyProfileId,
  loadBodyProfiles,
  saveBodyProfiles,
  upsertBodyProfile,
  withMeasurement,
  type BodyMeasurementKey,
  type BodyMeasurements,
  type BodyProfile,
} from '../services/blocks'
import { useSettings } from '../context/SettingsContext'
import { startPattern } from '../services/startActions'
import { LengthInput } from '../ui/LengthInput'
import { Button } from '../ui/Button'
import { TabButton } from '../ui/TabButton'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { CupNote } from '../components/CupNote'
import { MeasurementManagerView } from './MeasurementManagerView'
import { t as tr } from '../i18n'

const GROUPS = ['Around the body', 'Lengths', 'Arms & shoulders'] as const

/** The standard size whose bust, waist and hip are closest: a quick sanity check and a shopping guide. */
export function closestStandardSize(m: BodyMeasurements): {
  id: string
  label: string
} {
  let best = STANDARD_SIZES[0]
  let bestD = Infinity
  for (const s of STANDARD_SIZES) {
    const d =
      Math.abs(s.m.bust - m.bust) +
      Math.abs(s.m.waist - m.waist) +
      Math.abs(s.m.hip - m.hip)
    if (d < bestD) [best, bestD] = [s, d]
  }
  return { id: best.id, label: best.label }
}

/**
 * "My measurements": the people you sew for and their body measurements, with how-to-measure
 * hints. These are what "Draft from my measurements" uses. Formula tables for parametric
 * patterns stay available in Expert mode.
 */
export function MyMeasurementsView() {
  const { settings } = useSettings()
  const units = settings.units
  const [tab, setTab] = useState<'people' | 'tables'>('people')
  const [profiles, setProfiles] = useState<BodyProfile[]>(() =>
    loadBodyProfiles()
  )
  const [selectedId, setSelectedId] = useState<string | null>(
    () => loadBodyProfiles()[0]?.id ?? null
  )
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)

  useEffect(() => {
    const onChange = () => setProfiles(loadBodyProfiles())
    window.addEventListener(BODY_PROFILES_CHANGED_EVENT, onChange)
    window.addEventListener('storage', onChange)
    return () => {
      window.removeEventListener(BODY_PROFILES_CHANGED_EVENT, onChange)
      window.removeEventListener('storage', onChange)
    }
  }, [])

  useEffect(() => {
    if (!savedFlash) return
    const t = window.setTimeout(() => setSavedFlash(false), 1500)
    return () => window.clearTimeout(t)
  }, [savedFlash])

  const selected = profiles.find((p) => p.id === selectedId) ?? null
  const warnings = useMemo(() => {
    const map: Partial<Record<BodyMeasurementKey, string>> = {}
    if (selected)
      for (const w of checkBodyMeasurements(selected.measurements))
        map[w.key] ??= w.message
    return map
  }, [selected])

  const save = (p: BodyProfile) => {
    setProfiles(
      upsertBodyProfile({ ...p, updatedAt: new Date().toISOString() })
    )
    setSavedFlash(true)
  }

  const addPerson = (sizeId = '40') => {
    const size =
      STANDARD_SIZES.find((s) => s.id === sizeId) ?? STANDARD_SIZES[2]
    const taken = new Set(profiles.map((p) => p.name))
    let name = profiles.length === 0 ? 'Me' : tr('New person')
    for (let i = 2; taken.has(name); i++) name = tr('New person {0}', i)
    const p: BodyProfile = {
      id: createBodyProfileId(),
      name,
      measurements: { ...size.m },
      updatedAt: new Date().toISOString(),
    }
    setProfiles(upsertBodyProfile(p))
    setSelectedId(p.id)
  }

  const remove = () => {
    if (!selected) return
    const next = profiles.filter((p) => p.id !== selected.id)
    saveBodyProfiles(next)
    setProfiles(next)
    setSelectedId(next[0]?.id ?? null)
    setConfirmDelete(false)
  }

  return (
    <div
      className="flex flex-col h-full min-h-0"
      style={{ gap: 'var(--space-3)' }}
    >
      <div
        className="flex items-end justify-between"
        style={{ gap: 'var(--space-4)' }}
      >
        <div>
          <h2
            className="text-window-title"
            style={{ color: 'var(--color-text)' }}
          >
            {tr('My measurements')}
          </h2>
          <p
            className="text-small"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {tr('Measure once, then draft skirts, bodices and dresses that fit. Changes save as you type.')}
          </p>
        </div>
        {settings.expertMode && (
          <div
            className="flex border-b"
            style={{ borderColor: 'var(--color-border-subtle)' }}
            role="tablist"
          >
            <TabButton
              active={tab === 'people'}
              role="tab"
              aria-selected={tab === 'people'}
              onClick={() => setTab('people')}
            >
              {tr('People')}
            </TabButton>
            <TabButton
              active={tab === 'tables'}
              role="tab"
              aria-selected={tab === 'tables'}
              onClick={() => setTab('tables')}
            >
              {tr('Formula tables')}
            </TabButton>
          </div>
        )}
      </div>

      {tab === 'tables' && settings.expertMode ? (
        <div className="flex-1 min-h-0">
          <MeasurementManagerView />
        </div>
      ) : profiles.length === 0 ? (
        <section
          className="panel-chrome flex flex-col items-center text-center"
          style={{
            padding: 'var(--space-8)',
            gap: 'var(--space-3)',
            maxWidth: 640,
            margin: 'var(--space-6) auto 0',
          }}
        >
          <h3 className="text-panel-title">{tr('Take your measurements')}</h3>
          <p
            className="text-small"
            style={{ color: 'var(--color-text-muted)', maxWidth: 460 }}
          >
            {tr('You need a tape measure and about ten minutes. Wear close-fitting clothes, stand relaxed, and keep the tape snug but not tight. Start from the standard size you usually buy and change what differs.')}
          </p>
          <div className="flex flex-wrap justify-center" style={{ gap: 6 }}>
            {STANDARD_SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                className="toggle-chip"
                onClick={() => addPerson(s.id)}
              >
                {tr('Start from {0}', s.label)}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div
          className="grid flex-1 min-h-0"
          style={{
            gridTemplateColumns: '220px minmax(0, 1fr)',
            gap: 'var(--space-4)',
          }}
        >
          <aside
            className="panel-chrome flex flex-col min-h-0"
            style={{ padding: 'var(--space-2)', gap: 2 }}
            aria-label={tr('People')}
          >
            {profiles.map((p) => {
              const active = p.id === selectedId
              const size = closestStandardSize(p.measurements)
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  aria-current={active || undefined}
                  className="text-left focus-outline"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--input-radius)',
                    background: active
                      ? 'var(--color-accent-subtle)'
                      : 'transparent',
                  }}
                >
                  <span
                    className="block text-small font-medium"
                    style={{ color: 'var(--color-text)' }}
                  >
                    {p.name || tr('Unnamed')}
                  </span>
                  <span
                    className="block text-xs"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    {tr('About {0}', size.label)}
                  </span>
                </button>
              )
            })}
            <button
              type="button"
              className="text-left text-small focus-outline"
              style={{ padding: '8px 10px', color: 'var(--color-accent)' }}
              onClick={() => addPerson()}
            >
              {tr('+ Add a person')}
            </button>
          </aside>

          {selected && (
            <section
              className="panel-chrome flex flex-col min-h-0 overflow-auto"
              style={{ padding: 'var(--space-4)', gap: 'var(--space-4)' }}
            >
              <div
                className="flex flex-wrap items-end"
                style={{ gap: 'var(--space-3)' }}
              >
                <label className="flex flex-col" style={{ gap: 2 }}>
                  <span
                    className="text-xs"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    {tr('Name')}
                  </span>
                  <input
                    className="input-base text-small focus-outline"
                    style={{ padding: '6px 10px', width: 220 }}
                    value={selected.name}
                    onChange={(e) =>
                      save({ ...selected, name: e.target.value })
                    }
                    aria-label={tr('Name')}
                  />
                </label>
                <label className="flex flex-col" style={{ gap: 2 }}>
                  <span
                    className="text-xs"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    {tr('Reset to a standard size')}
                  </span>
                  <select
                    className="input-base text-small focus-outline"
                    style={{ padding: '6px 8px' }}
                    value=""
                    onChange={(e) => {
                      const s = STANDARD_SIZES.find(
                        (x) => x.id === e.target.value
                      )
                      if (s) save({ ...selected, measurements: { ...s.m } })
                    }}
                    aria-label={tr('Reset to a standard size')}
                  >
                    <option value="" disabled>
                      {tr('Choose…')}
                    </option>
                    {STANDARD_SIZES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <span
                  className="text-small"
                  style={{ color: 'var(--color-text-muted)', paddingBottom: 6 }}
                  aria-live="polite"
                >
                  {tr('Closest standard size:')}{' '}
                  <strong style={{ color: 'var(--color-text)' }}>
                    {closestStandardSize(selected.measurements).label}
                  </strong>
                  {savedFlash && (
                    <span
                      style={{
                        marginLeft: 8,
                        color: 'var(--color-success, var(--color-accent))',
                      }}
                    >
                      {tr('Saved')}
                    </span>
                  )}
                </span>
                <div
                  className="flex"
                  style={{ gap: 'var(--space-2)', marginLeft: 'auto' }}
                >
                  <Button
                    variant="primary"
                    onClick={() =>
                      startPattern('measurements', { profileId: selected.id })
                    }
                  >
                    {tr('Draft a garment for')}{' '}{selected.name || tr('this person')}
                  </Button>
                  <Button
                    onClick={() => setConfirmDelete(true)}
                    aria-label={tr('Delete {0}', selected.name)}
                  >
                    {tr('Delete')}
                  </Button>
                </div>
              </div>

              <div
                className="grid"
                style={{
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: 'var(--space-5, 20px)',
                }}
              >
                {GROUPS.map((g) => (
                  <fieldset
                    key={g}
                    className="flex flex-col"
                    style={{ gap: 'var(--space-3)' }}
                  >
                    <legend
                      className="section-label"
                      style={{ marginBottom: 'var(--space-2)' }}
                    >
                      {tr(g)}
                    </legend>
                    {BODY_MEASUREMENTS.filter((info) => info.group === g).map(
                      (info) => (
                        <div key={info.key}>
                          <div
                            className="flex items-center justify-between"
                            style={{ gap: 'var(--space-2)' }}
                          >
                            <label
                              htmlFor={`mm-${info.key}`}
                              className="text-small font-medium"
                              style={{ color: 'var(--color-text)' }}
                            >
                              {info.label}
                            </label>
                            <LengthInput
                              id={`mm-${info.key}`}
                              valueMm={selected.measurements[info.key]}
                              units={units}
                              minMm={1}
                              width={130}
                              ariaLabel={info.label}
                              onCommit={(mm) =>
                                save({
                                  ...selected,
                                  measurements: withMeasurement(
                                    selected.measurements,
                                    info.key,
                                    mm
                                  ),
                                })
                              }
                            />
                          </div>
                          <p
                            className="text-xs"
                            style={{
                              color: warnings[info.key]
                                ? 'var(--color-warning)'
                                : 'var(--color-text-muted)',
                              marginTop: 4,
                            }}
                          >
                            {warnings[info.key] ?? info.howTo}
                          </p>
                          {info.key === 'highBust' && (
                            <CupNote m={selected.measurements} />
                          )}
                        </div>
                      )
                    )}
                  </fieldset>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={tr('Delete {0}?', selected?.name || 'this person')}
        message={tr('Their measurements are removed from this device. Patterns already drafted from them are kept.')}
        confirmLabel={tr('Delete')}
        variant="destructive"
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
