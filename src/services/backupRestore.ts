import { readBackup, mergeProfiles } from './bundle'
import { addPattern, getPattern, updatePattern } from './repository'
import { loadBodyProfiles, saveBodyProfiles } from './blocks/bodyMeasurements'
import { t, tn } from '../i18n'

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
  if (r.added) parts.push(tn(r.added, '{0} pattern added', '{0} patterns added'))
  if (r.updated) parts.push(t('{0} updated', r.updated))
  if (r.people) parts.push(tn(r.people, '{0} person’s measurements restored', '{0} people’s measurements restored'))
  if (!parts.length) return t('Nothing to restore: everything in the backup is already here.')
  return t('Restored: {0}.', parts.join(', ')) + (r.kept ? ' ' + t('{0} already up to date.', r.kept) : '')
}
