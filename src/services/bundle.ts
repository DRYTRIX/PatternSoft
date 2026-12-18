// jszip is loaded on first use: most sessions never make or open a bundle.
const loadZip = async () => (await import('jszip')).default
import type { PatternRecord } from './repository'
import type { BodyProfile } from './blocks/bodyMeasurements'
import { safeFileStem } from '../utils/fileName'
import { t } from '../i18n'

export async function exportPatternBundle(record: PatternRecord): Promise<Uint8Array> {
  const zip = new (await loadZip())()
  zip.file('record.json', JSON.stringify(record, null, 2))
  zip.file('project.patternsoft.json', JSON.stringify({ version: 1 as const, record }, null, 2))
  zip.file(
    'bundle.json',
    JSON.stringify({ version: 1 as const, format: 'patternsoftbundle', patternId: record.id }, null, 2)
  )
  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

/**
 * Export multiple patterns as a zip (one project file per pattern), plus the saved body
 * measurements so a backup restores everything a sewist needs. `backup.json` marks it as a
 * full backup for `readBackup`.
 */
export async function exportBulkPatterns(records: PatternRecord[], profiles: BodyProfile[] = []): Promise<Uint8Array> {
  const zip = new (await loadZip())()
  zip.file(
    'backup.json',
    JSON.stringify({ version: 1 as const, format: 'patternsoft-backup', patterns: records.length, people: profiles.length, createdAt: new Date().toISOString() }, null, 2)
  )
  if (profiles.length) zip.file('measurements.json', JSON.stringify({ version: 1 as const, profiles }, null, 2))
  const usedNames = new Set<string>()
  for (const record of records) {
    let base = safeFileStem(record.name || record.id, 'pattern', 60)
    while (usedNames.has(base)) {
      base = `${base}-${record.id.slice(-6)}`
    }
    usedNames.add(base)
    const filename = `${base}.patternsoft.json`
    zip.file(filename, JSON.stringify({ version: 1 as const, record }, null, 2))
  }
  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

export async function importPatternBundle(bytes: Uint8Array): Promise<PatternRecord> {
  const zip = await (await loadZip()).loadAsync(bytes)
  const project = zip.file('project.patternsoft.json')
  const recordFile = zip.file('record.json')

  if (project) {
    const raw = await project.async('string')
    const parsed = JSON.parse(raw) as unknown
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
    const rec = obj?.record && typeof obj.record === 'object' ? (obj.record as PatternRecord) : null
    if (!rec || typeof rec.id !== 'string') throw new Error(t('Invalid bundle project file'))
    return rec
  }

  if (recordFile) {
    const raw = await recordFile.async('string')
    const rec = JSON.parse(raw) as PatternRecord
    if (!rec || typeof rec.id !== 'string') throw new Error(t('Invalid bundle record file'))
    return rec
  }

  throw new Error(t('Bundle missing project.patternsoft.json / record.json'))
}


export interface BackupContents {
  records: PatternRecord[]
  profiles: BodyProfile[]
}

/** Whether the zip is a full backup (several patterns, maybe measurements) rather than one pattern. */
export async function isBackup(bytes: Uint8Array): Promise<boolean> {
  const zip = await (await loadZip()).loadAsync(bytes)
  if (zip.file('backup.json')) return true
  return !zip.file('project.patternsoft.json') && !zip.file('record.json') && zip.file(/\.patternsoft\.json$/).length > 0
}

/** Reads a backup made by `exportBulkPatterns` (older backups without measurements work too). */
export async function readBackup(bytes: Uint8Array): Promise<BackupContents> {
  const zip = await (await loadZip()).loadAsync(bytes)
  const records: PatternRecord[] = []
  for (const f of zip.file(/\.patternsoft\.json$/)) {
    try {
      const obj = JSON.parse(await f.async('string')) as { record?: PatternRecord }
      if (obj?.record && typeof obj.record.id === 'string') records.push(obj.record)
    } catch {
      // skip a damaged file, keep the rest
    }
  }
  let profiles: BodyProfile[] = []
  const m = zip.file('measurements.json')
  if (m) {
    try {
      const obj = JSON.parse(await m.async('string')) as { profiles?: BodyProfile[] }
      profiles = (obj.profiles ?? []).filter((p) => p && typeof p.id === 'string' && p.measurements)
    } catch {
      profiles = []
    }
  }
  if (!records.length && !profiles.length) throw new Error(t('This file has no patterns or measurements in it.'))
  return { records, profiles }
}

/**
 * Merges backed-up people into the saved ones: same id → the newer copy wins; new ids are added.
 * Returns the merged list and how many were added or updated.
 */
export function mergeProfiles(current: BodyProfile[], incoming: BodyProfile[]): { profiles: BodyProfile[]; changed: number } {
  const byId = new Map(current.map((p) => [p.id, p]))
  let changed = 0
  for (const p of incoming) {
    const have = byId.get(p.id)
    if (!have || (p.updatedAt ?? '') > (have.updatedAt ?? '')) {
      byId.set(p.id, p)
      changed++
    }
  }
  return { profiles: [...byId.values()], changed }
}
