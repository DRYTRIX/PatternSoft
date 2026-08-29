// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { getExportPresets, saveExportPreset, deleteExportPreset, type ExportPresetData } from '../exportPresets'

function sampleData(overrides: Partial<ExportPresetData> = {}): ExportPresetData {
  return {
    format: 'pdf',
    paperSize: 'A4',
    tiled: true,
    scalePercent: 100,
    marginMm: 10,
    includeSeamAllowance: true,
    includeGrainlines: true,
    includeNotches: true,
    includePieceLabels: true,
    ...overrides,
  }
}

describe('exportPresets (localStorage fallback path — no Tauri/IndexedDB in this test environment)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('starts empty', async () => {
    expect(await getExportPresets()).toEqual([])
  })

  it('saves a preset and lists it back with timestamps', async () => {
    const saved = await saveExportPreset('A4 tiled with grain', sampleData())
    expect(saved.name).toBe('A4 tiled with grain')
    expect(saved.id).toBeTruthy()
    expect(saved.createdAt).toBeTruthy()
    expect(saved.updatedAt).toBeTruthy()

    const list = await getExportPresets()
    expect(list).toHaveLength(1)
    expect(list[0].data.format).toBe('pdf')
  })

  it('falls back to "Unnamed" for a blank name', async () => {
    const saved = await saveExportPreset('   ', sampleData())
    expect(saved.name).toBe('Unnamed')
  })

  it('deletes a preset by id', async () => {
    const a = await saveExportPreset('Preset A', sampleData())
    await saveExportPreset('Preset B', sampleData({ format: 'svg' }))
    expect(await getExportPresets()).toHaveLength(2)

    await deleteExportPreset(a.id)
    const remaining = await getExportPresets()
    expect(remaining).toHaveLength(1)
    expect(remaining[0].name).toBe('Preset B')
  })
})
