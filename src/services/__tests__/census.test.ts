// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { BLOCKS } from '../blocks'
import {
  bucketPatternCount,
  buildCensusPayload,
  CENSUS_DIMS,
  garmentsForBlock,
  loadCensusState,
  markUsed,
  normalizeLocale,
  sanitizeCensusPayload,
  syncCensus,
  type CensusEnv,
  type CensusTransport,
} from '../census'

const KEY = 'patternsoft-census:v1'
const DAY = 24 * 60 * 60 * 1000
const T0 = Date.parse('2026-12-01T10:00:00Z')

const env: CensusEnv = {
  platform: 'macos',
  architecture: 'aarch64',
  installMethod: 'native',
  osVersion: '14.5',
  appVersion: '0.5.0',
  debugBuild: false,
}

function fakeTransport(overrides: Partial<CensusEnv> = {}, status = 204) {
  const sent: Record<string, unknown>[] = []
  const transport: CensusTransport = {
    env: async () => ({ ...env, ...overrides }),
    send: async (body) => {
      sent.push(JSON.parse(body))
      return status
    },
    patternCount: async () => 7,
  }
  return { transport, sent }
}

describe('census payload', () => {
  it('buckets pattern counts coarsely', () => {
    expect([0, 1, 5, 6, 20, 21, 100, 101, NaN].map(bucketPatternCount)).toEqual([
      '0', '1-5', '1-5', '6-20', '6-20', '21-100', '21-100', '101+', '0',
    ])
  })

  it('normalizes locales and rejects anything else', () => {
    expect(normalizeLocale('nl-BE')).toBe('nl_BE')
    expect(normalizeLocale('en')).toBe('en')
    expect(normalizeLocale('x<script>')).toBe('unknown')
  })

  it('maps drafted blocks to garments', () => {
    expect(garmentsForBlock('skirt-aline')).toEqual(['skirt'])
    expect(garmentsForBlock('dress')).toEqual(['dress', 'sleeve'])
    expect(garmentsForBlock('something-else')).toEqual([])
  })

  it('every garment except trousers counts as an allowlisted census garment', () => {
    for (const b of BLOCKS) {
      const g = garmentsForBlock(b.id)
      if (b.category === 'Trousers') expect(g, b.id).toEqual([])
      else expect(g.length, b.id).toBeGreaterThan(0)
      for (const v of g) expect(CENSUS_DIMS.garments as readonly string[]).toContain(v)
    }
  })

  it('builds a schema-3 ping with a v-prefixed version and only allowlisted fields', () => {
    const payload = buildCensusPayload({
      event: 'upgraded',
      previousVersion: '0.4.0',
      state: { installId: 'id-1', used: {} },
      env: { ...env, appVersion: '0.5.0-beta.1' },
      locale: 'nl-BE',
      dims: {
        pattern_count_bucket: '6-20',
        units: 'cm',
        garments: ['dress', 'not-a-garment'],
        exports: ['dxf'],
        features: [],
        os_version: '14.5',
      },
    })
    expect(payload).toMatchObject({
      schema_version: 3,
      app: 'patternsoft',
      event: 'upgraded',
      app_version: 'v0.5.0-beta.1',
      previous_version: 'v0.4.0',
      release_channel: 'beta',
      locale: 'nl_BE',
      dims: { garments: ['dress'], exports: ['dxf'], units: 'cm' },
    })
  })

  it('sanitizer drops unknown keys and free text', () => {
    const clean = sanitizeCensusPayload({
      event: 'heartbeat',
      install_id: 'x',
      email: 'someone@example.com',
      previous_version: 'v1.0.0',
      dims: { units: 'furlongs', os_version: 'Ubuntu 24.04 LTS', pattern_names: ['Wedding dress'] },
    })!
    expect(clean).not.toHaveProperty('email')
    expect(clean).not.toHaveProperty('previous_version') // only on "upgraded"
    expect(clean.dims).toEqual({
      pattern_count_bucket: 'unknown',
      units: 'unknown',
      garments: [],
      exports: [],
      features: [],
      os_version: 'unknown',
    })
    expect(sanitizeCensusPayload({ event: 'nope' })).toBeNull()
  })
})

describe('syncCensus', () => {
  beforeEach(() => localStorage.removeItem(KEY))

  it('sends first_seen once, then a heartbeat at most once a day', async () => {
    const { transport, sent } = fakeTransport()
    await syncCensus({ enabled: true, units: 'cm' }, transport, T0)
    await syncCensus({ enabled: true, units: 'cm' }, transport, T0 + 60_000)
    expect(sent.map((p) => p.event)).toEqual(['first_seen'])

    await syncCensus({ enabled: true, units: 'cm' }, transport, T0 + DAY + 1)
    expect(sent.map((p) => p.event)).toEqual(['first_seen', 'heartbeat'])
    expect(sent[1].install_id).toBe(sent[0].install_id)
    expect((sent[1].dims as { pattern_count_bucket: string }).pattern_count_bucket).toBe('6-20')
  })

  it('runs concurrent syncs one after another (no duplicate first_seen)', async () => {
    const { transport, sent } = fakeTransport()
    await Promise.all([
      syncCensus({ enabled: true, units: 'cm' }, transport, T0),
      syncCensus({ enabled: true, units: 'cm' }, transport, T0),
    ])
    expect(sent.map((p) => p.event)).toEqual(['first_seen'])
  })

  it('sends upgraded when the app version changes', async () => {
    await syncCensus({ enabled: true, units: 'cm' }, fakeTransport({ appVersion: '0.4.0' }).transport, T0)
    const { transport, sent } = fakeTransport({ appVersion: '0.5.0' })
    await syncCensus({ enabled: true, units: 'cm' }, transport, T0 + 60_000)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ event: 'upgraded', app_version: 'v0.5.0', previous_version: 'v0.4.0' })
  })

  it('reports usage from the last 30 days only', async () => {
    const { transport, sent } = fakeTransport()
    await syncCensus({ enabled: true, units: 'in' }, transport, Date.now())
    markUsed('exports', 'dxf')
    markUsed('garments', 'dress')
    const state = loadCensusState()
    state.used.features = { grading: new Date(Date.now() - 31 * DAY).toISOString() }
    localStorage.setItem(KEY, JSON.stringify(state))

    await syncCensus({ enabled: true, units: 'in' }, transport, Date.now() + DAY + 1)
    expect(sent[1].dims).toMatchObject({ exports: ['dxf'], garments: ['dress'], features: [], units: 'in' })
  })

  it('turning sharing off sends one goodbye, forgets usage, and then sends nothing', async () => {
    const { transport, sent } = fakeTransport()
    await syncCensus({ enabled: true, units: 'cm' }, transport, T0)
    markUsed('exports', 'pdf')
    await syncCensus({ enabled: false, units: 'cm' }, transport, T0 + 1000)
    await syncCensus({ enabled: false, units: 'cm' }, transport, T0 + 2 * DAY)
    expect(sent.map((p) => p.event)).toEqual(['first_seen', 'goodbye'])
    expect(loadCensusState().used).toEqual({})

    markUsed('exports', 'svg')
    expect(loadCensusState().used).toEqual({})
  })

  it('never sends when sharing is off from the start', async () => {
    const { transport, sent } = fakeTransport()
    await syncCensus({ enabled: false, units: 'cm' }, transport, T0)
    expect(sent).toHaveLength(0)
  })

  it('does nothing in the browser build (no transport)', async () => {
    await expect(syncCensus({ enabled: true, units: 'cm' }, null, T0)).resolves.toBeUndefined()
  })

  it('a failed ping is retried on the next sync', async () => {
    const failing = fakeTransport({}, 500)
    await syncCensus({ enabled: true, units: 'cm' }, failing.transport, T0)
    expect(loadCensusState().firstSeenSentAt).toBeUndefined()
    const ok = fakeTransport()
    await syncCensus({ enabled: true, units: 'cm' }, ok.transport, T0 + 1000)
    expect(ok.sent.map((p) => p.event)).toEqual(['first_seen'])
  })
})
