import { describe, expect, it } from 'vitest'
import { exportBulkPatterns, exportPatternBundle, isBackup, mergeProfiles, readBackup } from '../bundle'
import type { PatternRecord } from '../repository'
import { DEFAULT_BODY_MEASUREMENTS, type BodyProfile } from '../blocks/bodyMeasurements'

const rec = (id: string, name: string): PatternRecord =>
  ({ id, name, type: 'visual', description: '', notes: '', tags: [], sizes: [], thumbnailPath: null, projectPath: null, createdAt: '', updatedAt: '' }) as unknown as PatternRecord
const person = (id: string, name: string, updatedAt: string): BodyProfile => ({ id, name, updatedAt, measurements: { ...DEFAULT_BODY_MEASUREMENTS } })

describe('backup', () => {
  it('round-trips patterns and measurements', async () => {
    const bytes = await exportBulkPatterns([rec('a', 'Skirt'), rec('b', 'Skirt')], [person('p1', 'Me', '2026-01-01')])
    expect(await isBackup(bytes)).toBe(true)
    const back = await readBackup(bytes)
    expect(back.records.map((r) => r.id).sort()).toEqual(['a', 'b'])
    expect(back.profiles.map((p) => p.name)).toEqual(['Me'])
  })

  it('tells a single-pattern bundle apart from a backup', async () => {
    expect(await isBackup(await exportPatternBundle(rec('a', 'Skirt')))).toBe(false)
  })

  it('merges people: newer copy wins, new ones are added', () => {
    const { profiles, changed } = mergeProfiles(
      [person('p1', 'Me', '2026-02-01'), person('p2', 'Mum', '2026-01-01')],
      [person('p1', 'Me (old)', '2026-01-01'), person('p2', 'Mum (new)', '2026-03-01'), person('p3', 'Anna', '2026-01-01')]
    )
    expect(changed).toBe(2)
    expect(profiles.map((p) => p.name).sort()).toEqual(['Anna', 'Me', 'Mum (new)'])
  })
})
