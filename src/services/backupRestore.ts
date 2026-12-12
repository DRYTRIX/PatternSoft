import { readBackup, mergeProfiles } from './bundle'
import { addPattern, getPattern, updatePattern } from './repository'
import { loadBodyProfiles, saveBodyProfiles } from './blocks/bodyMeasurements'

export interface RestoreResult {
  added: number
  updated: number
  /** Patterns already here and at least as recent as the backup copy: left alone. */
  kept: number
  people: number
}

/**
 * Restores a backup without losing work: patterns not on this computer are added, a pattern
 * that is here is only replaced when the backup copy is newer, and people's measurements are
 * merged the same way.
 */
export async function restoreBackup(bytes: Uint8Array): Promise<RestoreResult> {
  const { records, profiles } = await readBackup(bytes)
  const result: RestoreResult = { added: 0, updated: 0, kept: 0, people: 0 }
  for (const rec of records) {
    const have = await getPattern(rec.id)
    if (!have) {
      await addPattern(rec)
      result.added++
    } else if ((rec.updatedAt ?? '') > (have.updatedAt ?? '')) {
      await updatePattern(rec.id, rec)
      result.updated++
    } else {
      result.kept++
    }
  }
  if (profiles.length) {
    const merged = mergeProfiles(loadBodyProfiles(), profiles)
    if (merged.changed) saveBodyProfiles(merged.profiles)
    result.people = merged.changed
  }
  return result
}

export function describeRestore(r: RestoreResult): string {
  const parts: string[] = []
  if (r.added) parts.push(`${r.added} pattern${r.added === 1 ? '' : 's'} added`)
  if (r.updated) parts.push(`${r.updated} updated`)
  if (r.people) parts.push(`${r.people} ${r.people === 1 ? 'person' : 'people'}’s measurements restored`)
  if (!parts.length) return 'Nothing to restore: everything in the backup is already here.'
  return `Restored: ${parts.join(', ')}.` + (r.kept ? ` ${r.kept} already up to date.` : '')
}
