/**
 * Standalone, reusable measurement tables — independent of any one pattern, so a
 * studio can build a size chart or a set of derived-measurement formulas once and
 * load it into any Parametric pattern (see ParametricView's "Load from Measurement
 * Manager" action). Persisted via `localStore.ts`'s three-tier pattern, its own
 * SQLite table/IndexedDB store so these never mix into the main pattern repository.
 */

import type { LocalStoreRecord } from './localStore'
import { createLocalStore } from './localStore'
import type { MeasurementTable } from '../types/parametric'

export interface MeasurementSetRecord extends LocalStoreRecord {
  name: string
  description?: string
  table: MeasurementTable
}

const store = createLocalStore<MeasurementSetRecord>({
  idbDbName: 'patternsoft-measurement-sets',
  idbStoreName: 'measurementSets',
  lsKey: 'patternsoft-measurement-sets:v1',
  tauriListCmd: 'ps_measurements_list',
  tauriGetCmd: 'ps_measurements_get',
  tauriPutCmd: 'ps_measurements_put',
  tauriDeleteCmd: 'ps_measurements_delete',
})

export function createMeasurementSetId(): string {
  return `mset-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function listMeasurementSets(): Promise<MeasurementSetRecord[]> {
  return store.list()
}

export function getMeasurementSet(id: string): Promise<MeasurementSetRecord | null> {
  return store.get(id)
}

export function addMeasurementSet(record: MeasurementSetRecord): Promise<void> {
  return store.add(record)
}

export function updateMeasurementSet(id: string, updates: Partial<MeasurementSetRecord>): Promise<void> {
  return store.update(id, updates)
}

export function removeMeasurementSet(id: string): Promise<void> {
  return store.remove(id)
}
