/**
 * Save/load export dialog presets (paper, scale, options) from localStorage.
 */

const STORAGE_KEY = 'patternsoft-export-presets'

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
  pngDpi?: number
  pngBackground?: string
  includeRegistrationMarks?: boolean
  includePageNumbers?: boolean
  includeTestSquare?: boolean
  testSquareSizeMm?: number
  sizesToExport?: string[]
}

export interface ExportPreset {
  id: string
  name: string
  data: ExportPresetData
}

function loadRaw(): ExportPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (p): p is ExportPreset =>
        p != null &&
        typeof p === 'object' &&
        typeof (p as ExportPreset).id === 'string' &&
        typeof (p as ExportPreset).name === 'string' &&
        typeof (p as ExportPreset).data === 'object'
    )
  } catch {
    return []
  }
}

export function getExportPresets(): ExportPreset[] {
  return loadRaw()
}

export function saveExportPreset(name: string, data: ExportPresetData): ExportPreset {
  const list = loadRaw()
  const id = `preset-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  const preset: ExportPreset = { id, name: name.trim() || 'Unnamed', data }
  list.push(preset)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
  return preset
}

export function deleteExportPreset(id: string): void {
  const list = loadRaw().filter((p) => p.id !== id)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}
