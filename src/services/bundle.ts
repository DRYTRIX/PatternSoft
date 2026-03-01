import JSZip from 'jszip'
import type { PatternRecord } from './repository'

export async function exportPatternBundle(record: PatternRecord): Promise<Uint8Array> {
  const zip = new JSZip()
  zip.file('record.json', JSON.stringify(record, null, 2))
  zip.file('project.patternsoft.json', JSON.stringify({ version: 1 as const, record }, null, 2))
  zip.file(
    'bundle.json',
    JSON.stringify({ version: 1 as const, format: 'patternsoftbundle', patternId: record.id }, null, 2)
  )
  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

/** Export multiple patterns as a zip (one project file per pattern). */
export async function exportBulkPatterns(records: PatternRecord[]): Promise<Uint8Array> {
  const zip = new JSZip()
  const usedNames = new Set<string>()
  for (const record of records) {
    let base = (record.name || record.id).replace(/[<>:"/\\|?*]/g, '_').trim().slice(0, 60) || 'pattern'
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
  const zip = await JSZip.loadAsync(bytes)
  const project = zip.file('project.patternsoft.json')
  const recordFile = zip.file('record.json')

  if (project) {
    const raw = await project.async('string')
    const parsed = JSON.parse(raw) as unknown
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
    const rec = obj?.record && typeof obj.record === 'object' ? (obj.record as PatternRecord) : null
    if (!rec || typeof rec.id !== 'string') throw new Error('Invalid bundle project file')
    return rec
  }

  if (recordFile) {
    const raw = await recordFile.async('string')
    const rec = JSON.parse(raw) as PatternRecord
    if (!rec || typeof rec.id !== 'string') throw new Error('Invalid bundle record file')
    return rec
  }

  throw new Error('Bundle missing project.patternsoft.json / record.json')
}

