import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addMeasurementSet,
  createMeasurementSetId,
  listMeasurementSets,
  removeMeasurementSet,
  updateMeasurementSet,
  type MeasurementSetRecord,
} from '../services/measurementSetRepository'
import { evaluateMeasurementTable } from '../services/measurementTable'
import { labelForMeasurementKey } from '../services/measurements/labels'
import { EmptyState } from '../components/EmptyState'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PromptDialog } from '../components/PromptDialog'
import { decimal, t } from '../i18n'

type PromptMode = { kind: 'new' } | { kind: 'rename'; id: string; currentName: string } | null

export function MeasurementManagerView() {
  const [sets, setSets] = useState<MeasurementSetRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [prompt, setPrompt] = useState<PromptMode>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Local editable copy of the selected set's table (committed to the store on Save).
  const [namedRows, setNamedRows] = useState<Array<{ key: string; value: string }>>([])
  const [derivedRows, setDerivedRows] = useState<Array<{ name: string; formula: string }>>([])

  // Loads can overlap (the first load is still running when a set is created and the list is
  // re-read). Only the newest one may update the list, or a late, stale result wipes out the new set.
  const refreshSeq = useRef(0)
  const refresh = async () => {
    const seq = ++refreshSeq.current
    setLoading(true)
    setLoadError(null)
    try {
      const rows = await listMeasurementSets()
      if (seq !== refreshSeq.current) return
      setSets(rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
    } catch (e) {
      if (seq !== refreshSeq.current) return
      setLoadError(e instanceof Error ? e.message : t('Failed to load measurement sets'))
    } finally {
      if (seq === refreshSeq.current) setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const selected = useMemo(() => sets.find((s) => s.id === selectedId) ?? null, [sets, selectedId])

  useEffect(() => {
    if (!selected) {
      setNamedRows([])
      setDerivedRows([])
      setDirty(false)
      return
    }
    setNamedRows(Object.entries(selected.table.named ?? {}).map(([key, value]) => ({ key, value: String(value) })))
    setDerivedRows(Object.entries(selected.table.derived ?? {}).map(([name, formula]) => ({ name, formula })))
    setDirty(false)
    setSaveError(null)
  }, [selected])

  const evaluated = useMemo(() => {
    const named: Record<string, number> = {}
    for (const row of namedRows) {
      const n = Number(row.value)
      if (row.key.trim() && Number.isFinite(n)) named[row.key.trim()] = n
    }
    const derived: Record<string, string> = {}
    for (const row of derivedRows) {
      if (row.name.trim()) derived[row.name.trim()] = row.formula
    }
    return evaluateMeasurementTable({ named, derived })
  }, [namedRows, derivedRows])

  const handleSave = async () => {
    if (!selected) return
    setSaveError(null)
    const named: Record<string, number> = {}
    for (const row of namedRows) {
      const n = Number(row.value)
      if (row.key.trim() && Number.isFinite(n)) named[row.key.trim()] = n
    }
    const derived: Record<string, string> = {}
    for (const row of derivedRows) {
      if (row.name.trim()) derived[row.name.trim()] = row.formula
    }
    try {
      await updateMeasurementSet(selected.id, { table: { named, derived } })
      setDirty(false)
      await refresh()
      setSelectedId(selected.id)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t('Failed to save'))
    }
  }

  return (
    <div className="flex h-full min-h-0" style={{ gap: 'var(--space-4)' }}>
      <PromptDialog
        open={prompt?.kind === 'new'}
        title={t('New measurement set')}
        placeholder={t('e.g. Studio standard sizes')}
        submitLabel={t('Create')}
        validate={(v) => (v.trim() ? null : t('Name is required'))}
        onSubmit={async (value) => {
          setPrompt(null)
          if (!value?.trim()) return
          const record: MeasurementSetRecord = {
            id: createMeasurementSetId(),
            name: value.trim(),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            table: { named: {}, derived: {} },
          }
          await addMeasurementSet(record)
          await refresh()
          setSelectedId(record.id)
        }}
        onCancel={() => setPrompt(null)}
      />
      <PromptDialog
        open={prompt?.kind === 'rename'}
        title={t('Rename measurement set')}
        defaultValue={prompt?.kind === 'rename' ? prompt.currentName : ''}
        submitLabel={t('Rename')}
        validate={(v) => (v.trim() ? null : t('Name is required'))}
        onSubmit={async (value) => {
          const id = prompt?.kind === 'rename' ? prompt.id : null
          setPrompt(null)
          if (!id || !value?.trim()) return
          await updateMeasurementSet(id, { name: value.trim() })
          await refresh()
        }}
        onCancel={() => setPrompt(null)}
      />
      <ConfirmDialog
        open={confirmDeleteId != null}
        title={t('Delete measurement set')}
        message={t('Delete "{0}"? This cannot be undone.', sets.find((s) => s.id === confirmDeleteId)?.name ?? '')}
        confirmLabel={t('Delete')}
        variant="destructive"
        icon="warning"
        onConfirm={async () => {
          if (!confirmDeleteId) return
          await removeMeasurementSet(confirmDeleteId)
          if (selectedId === confirmDeleteId) setSelectedId(null)
          setConfirmDeleteId(null)
          await refresh()
        }}
        onCancel={() => setConfirmDeleteId(null)}
      />

      <aside className="panel-chrome flex flex-col min-h-0" style={{ width: '260px', padding: 'var(--space-3)', gap: 'var(--space-2)' }}>
        <div className="flex items-center justify-between">
          <h3 className="text-panel-title" style={{ color: 'var(--color-text)' }}>{t('Measurement sets')}</h3>
          <button
            type="button"
            className="btn-secondary px-2 py-1 text-small"
            onClick={() => setPrompt({ kind: 'new' })}
            title={t('Create a new measurement set')}
          >
            {t('New')}
          </button>
        </div>
        <div className="flex-1 overflow-auto" style={{ gap: 'var(--space-1)' }}>
          {loading && <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>{t('Loading…')}</p>}
          {loadError && <p className="text-small" style={{ color: 'var(--color-error)' }}>{loadError}</p>}
          {!loading && !loadError && sets.length === 0 && (
            <EmptyState compact title={t('No measurement sets yet')} description={t('Create one to build a reusable size chart.')} />
          )}
          {sets.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedId(s.id)}
              className="w-full text-left px-2 py-2 rounded text-small"
              style={{
                background: s.id === selectedId ? 'var(--color-gray-200)' : 'transparent',
                color: 'var(--color-text)',
                marginBottom: 'var(--space-1)',
              }}
            >
              {s.name}
            </button>
          ))}
        </div>
      </aside>

      <section className="flex-1 min-h-0 overflow-auto" style={{ gap: 'var(--space-4)' }}>
        {!selected ? (
          <EmptyState
            title={t('No measurement set selected')}
            description={t('Pick one from the list, or create a new one, to edit named and derived measurements.')}
          />
        ) : (
          <div className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-window-title" style={{ color: 'var(--color-text)' }}>{selected.name}</h2>
                {selected.description && (
                  <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-1)' }}>
                    {selected.description}
                  </p>
                )}
              </div>
              <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-small"
                  onClick={() => setPrompt({ kind: 'rename', id: selected.id, currentName: selected.name })}
                >
                  {t('Rename')}
                </button>
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-small"
                  style={{ color: 'var(--color-error)' }}
                  onClick={() => setConfirmDeleteId(selected.id)}
                >
                  {t('Delete')}
                </button>
                <button
                  type="button"
                  className="btn-primary px-3 py-2 text-small"
                  disabled={!dirty}
                  onClick={handleSave}
                  title={dirty ? t('Save changes') : t('No unsaved changes')}
                >
                  {dirty ? t('Save') : t('Saved')}
                </button>
              </div>
            </div>
            {saveError && <p className="text-small" style={{ color: 'var(--color-error)' }}>{saveError}</p>}

            <section className="panel-chrome" style={{ padding: 'var(--space-4)' }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 'var(--space-3)' }}>
                <h3 className="text-panel-title" style={{ color: 'var(--color-text)' }}>{t('Named measurements')}</h3>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small"
                  onClick={() => {
                    setNamedRows((rows) => [...rows, { key: '', value: '0' }])
                    setDirty(true)
                  }}
                >
                  {t('Add')}
                </button>
              </div>
              {namedRows.length === 0 && (
                <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>{t('No named measurements yet.')}</p>
              )}
              {namedRows.map((row, i) => (
                <div key={i} className="flex items-center" style={{ gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
                  <input
                    className="input-base px-3 py-2 text-small"
                    style={{ width: '220px' }}
                    placeholder={t('key (e.g. bust)')}
                    value={row.key}
                    onChange={(e) => {
                      const key = e.target.value
                      setNamedRows((rows) => rows.map((r, j) => (j === i ? { ...r, key } : r)))
                      setDirty(true)
                    }}
                    aria-label={t('Measurement key')}
                  />
                  <input
                    className="input-base px-3 py-2 text-small"
                    style={{ width: '120px' }}
                    type="number"
                    value={row.value}
                    onChange={(e) => {
                      const value = e.target.value
                      setNamedRows((rows) => rows.map((r, j) => (j === i ? { ...r, value } : r)))
                      setDirty(true)
                    }}
                    aria-label={t('Measurement value (mm)')}
                  />
                  <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                    mm{row.key ? ` · ${labelForMeasurementKey(row.key)}` : ''}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-small"
                    onClick={() => {
                      setNamedRows((rows) => rows.filter((_, j) => j !== i))
                      setDirty(true)
                    }}
                    aria-label={t('Remove measurement')}
                  >
                    {t('Remove')}
                  </button>
                </div>
              ))}
            </section>

            <section className="panel-chrome" style={{ padding: 'var(--space-4)' }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 'var(--space-3)' }}>
                <h3 className="text-panel-title" style={{ color: 'var(--color-text)' }}>{t('Derived measurements')}</h3>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-small"
                  onClick={() => {
                    setDerivedRows((rows) => [...rows, { name: '', formula: '' }])
                    setDirty(true)
                  }}
                >
                  {t('Add')}
                </button>
              </div>
              {derivedRows.length === 0 && (
                <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                  {t('No derived measurements yet. Formulas can reference named measurements above, e.g.')}{' '}<code>bust + ease</code>.
                </p>
              )}
              {derivedRows.map((row, i) => {
                const value = row.name.trim() ? evaluated[row.name.trim()] : undefined
                const resolved = value != null && Number.isFinite(value)
                return (
                  <div key={i} className="flex items-center" style={{ gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
                    <input
                      className="input-base px-3 py-2 text-small"
                      style={{ width: '160px' }}
                      placeholder={t('name (e.g. bustEase)')}
                      value={row.name}
                      onChange={(e) => {
                        const name = e.target.value
                        setDerivedRows((rows) => rows.map((r, j) => (j === i ? { ...r, name } : r)))
                        setDirty(true)
                      }}
                      aria-label={t('Derived measurement name')}
                    />
                    <input
                      className="input-base px-3 py-2 text-small flex-1"
                      placeholder={t('formula (e.g. bust + ease)')}
                      value={row.formula}
                      onChange={(e) => {
                        const formula = e.target.value
                        setDerivedRows((rows) => rows.map((r, j) => (j === i ? { ...r, formula } : r)))
                        setDirty(true)
                      }}
                      aria-label={t('Formula')}
                    />
                    <span
                      className="text-small"
                      style={{ color: resolved ? 'var(--color-text)' : 'var(--color-text-muted)', minWidth: '90px' }}
                    >
                      {resolved ? `= ${decimal(value.toFixed(1))} mm` : t('unresolved')}
                    </span>
                    <button
                      type="button"
                      className="btn-secondary px-2 py-1 text-small"
                      onClick={() => {
                        setDerivedRows((rows) => rows.filter((_, j) => j !== i))
                        setDirty(true)
                      }}
                      aria-label={t('Remove derived measurement')}
                    >
                      {t('Remove')}
                    </button>
                  </div>
                )
              })}
            </section>
          </div>
        )}
      </section>
    </div>
  )
}
