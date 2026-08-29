/**
 * Save/load export dialog presets (paper, scale, options). Persisted via
 * `localStore.ts`'s three-tier pattern (Tauri+SQLite → IndexedDB → localStorage),
 * the same durable storage every other saved entity in the app uses — see
 * `measurementSetRepository.ts` for the reference pattern this mirrors.
 */

import type { LocalStoreRecord } from './localStore'
import { createLocalStore } from './localStore'

export interface ExportPresetData {
  format: string
  paperSize: string
  tiled: boolean
  scalePercent: number
  marginMm: number
  includeSeamAllowance: boolean
  includeGrainlines: boolean
  includeNotches: boolean
  includePieceLabels: boolean
  paperless?: boolean
  dxfVariant?: string
  dxfLayerScheme?: string
  pngDpi?: number
  pngBackground?: string
  includeRegistrationMarks?: boolean
  includePageNumbers?: boolean
  includeTestSquare?: boolean
  testSquareSizeMm?: number
  sizesToExport?: string[]
}

export interface ExportPresetRecord extends LocalStoreRecord {
  name: string
  data: ExportPresetData
}

/** @deprecated use `ExportPresetRecord` — kept as an alias so existing imports keep working. */
export type ExportPreset = ExportPresetRecord

const store = createLocalStore<ExportPresetRecord>({
  idbDbName: 'patternsoft-export-presets',
  idbStoreName: 'exportPresets',
  lsKey: 'patternsoft-export-presets:v2',
  tauriListCmd: 'ps_export_presets_list',
  tauriGetCmd: 'ps_export_presets_get',
  tauriPutCmd: 'ps_export_presets_put',
  tauriDeleteCmd: 'ps_export_presets_delete',
})

function createExportPresetId(): string {
  return `preset-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function getExportPresets(): Promise<ExportPresetRecord[]> {
  return store.list()
}

export async function saveExportPreset(name: string, data: ExportPresetData): Promise<ExportPresetRecord> {
  const now = new Date().toISOString()
  const preset: ExportPresetRecord = {
    id: createExportPresetId(),
    name: name.trim() || 'Unnamed',
    data,
    createdAt: now,
    updatedAt: now,
  }
  await store.add(preset)
  return preset
}

export function deleteExportPreset(id: string): Promise<void> {
  return store.remove(id)
}
