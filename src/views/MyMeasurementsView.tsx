import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BODY_MEASUREMENTS,
  BODY_PROFILES_CHANGED_EVENT,
  STANDARD_SIZES,
  standardSize,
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
import {
  MeasurementFileError,
  measurementFileName,
  parseMeasurementFile,
  toMeasurementCsv,
  toSeamlyVit,
} from '../services/measurementFiles'
import { isTauri } from '../services/repository'
import { tauriWriteBinaryFile } from '../services/tauriBinary'

/** Saves a text file: a save dialog on the desktop, a download in the browser. */
async function saveTextFile(fileName: string, text: string, filterName: string, ext: string): Promise<boolean> {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const path = await save({ defaultPath: fileName, filters: [{ name: filterName, extensions: [ext] }] })
    if (!path) return false
    await tauriWriteBinaryFile(String(path), new TextEncoder().encode(text))
    return true
  }
  const url = URL.createObjectURL(new Blob([text], { type: ext === 'csv' ? 'text/csv' : 'application/xml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
  return true
}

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
  const [fileNote, setFileNote] = useState<{ text: string; error?: boolean } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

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
    const size = standardSize(sizeId)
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

  /** A new person from a Seamly2D / Valentina file, a FreeSewing set or a CSV; what the file lacks stays at EU 40. */
  const importFile = async (file: File) => {
    try {
      const r = parseMeasurementFile(file.name, await file.text(), units)
      const base = standardSize('40').m
      const measurements = { ...base, ...r.measurements }
      // A file without high bust: keep the standard cup, not EU 40's high bust under another bust.
      if (r.measurements.bust && !r.measurements.highBust) measurements.highBust = r.measurements.bust - (base.bust - base.highBust)
      const p: BodyProfile = {
        id: createBodyProfileId(),
        name: r.name || file.name.replace(/\.[^.]+$/, '').replace(/[-_]measurements$/i, ''),
        measurements,
        updatedAt: new Date().toISOString(),
      }
      setProfiles(upsertBodyProfile(p))
      setSelectedId(p.id)
      const missing = BODY_MEASUREMENTS.filter((i) => r.measurements[i.key] === undefined).map((i) => i.label)
      const found = Object.keys(r.measurements).length
      let text = tr('Read {0} of {1} measurements from {2}.', found, BODY_MEASUREMENTS.length, file.name)
      if (missing.length) text += ` ${tr('Not in the file, so taken from EU 40: {0}. Check them.', missing.join(', '))}`
      if (r.skipped.length) text += ` ${tr('Not used: {0}.', r.skipped.slice(0, 8).join(', ') + (r.skipped.length > 8 ? ', …' : ''))}`
      setFileNote({ text })
    } catch (e) {
      setFileNote({
        text: e instanceof MeasurementFileError ? e.message : tr('Could not read {0}.', file.name),
        error: true,
      })
    }
  }

  const exportAs = async (format: 'vit' | 'csv') => {
    if (!selected) return
    const fileName = measurementFileName(selected.name, format)
    const ok =
      format === 'vit'
        ? await saveTextFile(fileName, toSeamlyVit(selected.name, selected.measurements), 'Seamly2D / Valentina', 'vit')
        : await saveTextFile(fileName, toMeasurementCsv(selected.measurements, units), 'CSV', 'csv')
    if (ok) setFileNote({ text: tr('Saved {0}.', fileName) })
  }

  const fileInputEl = (
    <input
      ref={fileInput}
      type="file"
      accept=".vit,.smis,.json,.yaml,.yml,.csv,.txt,text/csv,application/json"
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void importFile(f)
      }}
    />
  )

  const fileNoteEl = fileNote && (
    <p
      className="text-small"
      role={fileNote.error ? 'alert' : 'status'}
      style={{ color: fileNote.error ? 'var(--color-danger, var(--color-warning))' : 'var(--color-text-muted)' }}
    >
      {fileNote.text}
    </p>
  )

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
          <button
            type="button"
            className="text-small focus-outline"
            style={{ color: 'var(--color-accent)' }}
            onClick={() => fileInput.current?.click()}
          >
            {tr('Or import a Seamly2D, Valentina, FreeSewing or CSV file…')}
          </button>
          {fileNoteEl}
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
                  onClick={() => {
                    setSelectedId(p.id)
                    setFileNote(null)
                  }}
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
            <button
              type="button"
              className="text-left text-small focus-outline"
              style={{ padding: '8px 10px', color: 'var(--color-accent)' }}
              onClick={() => fileInput.current?.click()}
              title={tr('Seamly2D or Valentina measurements (.smis, .vit), a FreeSewing measurements set (.json, .yaml), or a CSV table')}
            >
              {tr('Import from a file…')}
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
                  <select
                    className="input-base text-small focus-outline"
                    style={{ padding: '6px 8px' }}
                    value=""
                    onChange={(e) => void exportAs(e.target.value as 'vit' | 'csv')}
                    aria-label={tr('Export the measurements')}
                  >
                    <option value="" disabled>
                      {tr('Export…')}
                    </option>
                    <option value="vit">{tr('Seamly2D / Valentina (.vit)')}</option>
                    <option value="csv">{tr('Spreadsheet (.csv)')}</option>
                  </select>
                  <Button
                    onClick={() => setConfirmDelete(true)}
                    aria-label={tr('Delete {0}', selected.name)}
                  >
                    {tr('Delete')}
                  </Button>
                </div>
              </div>

              {fileNoteEl}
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

      {fileInputEl}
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
