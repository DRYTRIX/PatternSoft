/**
 * Anonymous install census (schema 3), the same scheme as TimeTracker and the Jullix
 * Home Assistant integration. On by default; Settings → Privacy → "Share anonymous usage
 * statistics" turns it off (and sends a one-off `goodbye`).
 *
 * What is sent is fixed and allowlisted (see `CENSUS_DIMS` and docs/privacy.md): a random
 * install id, the app version, OS / architecture / install method, locale, units, a coarse
 * pattern-count bucket, and which garments / exports / features were used in the last 30 days.
 * Never pattern names, measurements, file paths, or anything typed by the user.
 *
 * Only the desktop app sends pings (through the Rust `ps_census_send` command, which can only
 * reach the census host). The browser build never does.
 */

import { listPatterns } from './repository'

export const CENSUS_APP = 'patternsoft'
export const CENSUS_SCHEMA_VERSION = 3
const STORAGE_KEY = 'patternsoft-census:v1'
const HEARTBEAT_MS = 24 * 60 * 60 * 1000
const USED_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
const CHECK_EVERY_MS = 60 * 60 * 1000

/** Must match Census `apps/patternsoft.yaml`. */
export const CENSUS_DIMS = {
  garments: ['bodice', 'skirt', 'sleeve', 'dress', 'circle_skirt', 'flounce', 'drawn', 'trousers'],
  exports: ['pdf', 'pdf_tiled', 'svg', 'dxf', 'hpgl', 'techpack', 'print', 'png', 'eps', 'obj'],
  features: ['grading', 'cutting_layout', 'trace_photo', 'measurements', 'seam_check', 'preview_3d'],
} as const

export type UsageKind = keyof typeof CENSUS_DIMS
export type UsageValue<K extends UsageKind> = (typeof CENSUS_DIMS)[K][number]

const PATTERN_BUCKETS = ['0', '1-5', '6-20', '21-100', '101+'] as const
const UNITS = ['cm', 'mm', 'in'] as const
const EVENTS = ['first_seen', 'heartbeat', 'upgraded', 'goodbye'] as const
export type CensusEvent = (typeof EVENTS)[number]

const TOP_LEVEL_KEYS = [
  'schema_version', 'app', 'install_id', 'event', 'app_version', 'previous_version',
  'install_method', 'platform', 'architecture', 'release_channel', 'locale', 'dims',
] as const

export interface CensusEnv {
  platform: string
  architecture: string
  installMethod: string
  osVersion: string
  appVersion: string
  debugBuild: boolean
}

export interface CensusState {
  installId: string
  firstSeenSentAt?: string
  lastHeartbeatAt?: string
  lastReportedVersion?: string
  /** Whether sharing was on the last time we synced (so turning it off sends one goodbye). */
  enabled?: boolean
  /** kind → value → ISO time it was last used. Only allowlisted values are kept. */
  used: Partial<Record<UsageKind, Record<string, string>>>
}

export interface CensusDims {
  pattern_count_bucket: string
  units: string
  garments: string[]
  exports: string[]
  features: string[]
  os_version: string
}

export type CensusPayload = Record<string, unknown>

// ── pure helpers (tested) ─────────────────────────────────────────────────────

export function bucketPatternCount(n: number): (typeof PATTERN_BUCKETS)[number] {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n <= 5) return '1-5'
  if (n <= 20) return '6-20'
  if (n <= 100) return '21-100'
  return '101+'
}

/** `nl-BE` → `nl_BE`; anything odd → `unknown`. */
export function normalizeLocale(raw: string | undefined | null): string {
  const s = (raw ?? '').trim().replace('-', '_')
  if (/^[a-z]{2}_[A-Z]{2}$/.test(s)) return s
  if (/^[a-z]{2}$/.test(s)) return s
  return 'unknown'
}

export function vVersion(version: string): string {
  const v = version.trim()
  return v.startsWith('v') ? v : `v${v}`
}

/** Values used within the last 30 days, in allowlist order. */
export function recentlyUsed(state: CensusState, kind: UsageKind, now = Date.now()): string[] {
  const seen = state.used[kind] ?? {}
  return CENSUS_DIMS[kind].filter((v) => {
    const at = Date.parse(seen[v] ?? '')
    return Number.isFinite(at) && now - at <= USED_WINDOW_MS
  })
}

/** Drops every key and value that isn't allowlisted. Returns null for an unknown event. */
export function sanitizeCensusPayload(data: CensusPayload): CensusPayload | null {
  const event = data.event
  if (typeof event !== 'string' || !(EVENTS as readonly string[]).includes(event)) return null
  const clean: CensusPayload = {}
  for (const key of TOP_LEVEL_KEYS) {
    if (key === 'dims' || key === 'previous_version') continue
    if (key in data) clean[key] = data[key]
  }
  clean.schema_version = CENSUS_SCHEMA_VERSION
  clean.app = CENSUS_APP
  clean.event = event
  if (event === 'upgraded' && typeof data.previous_version === 'string' && data.previous_version.trim()) {
    clean.previous_version = data.previous_version.slice(0, 64)
  }

  const dimsIn = (data.dims && typeof data.dims === 'object' ? data.dims : {}) as Record<string, unknown>
  const pick = <T extends string>(value: unknown, allowed: readonly T[]): string =>
    typeof value === 'string' && (allowed as readonly string[]).includes(value) ? value : 'unknown'
  const pickSet = (value: unknown, allowed: readonly string[]): string[] => {
    const list = Array.isArray(value) ? value : []
    return allowed.filter((v) => list.includes(v))
  }
  const os = typeof dimsIn.os_version === 'string' && /^\d{1,4}\.\d{1,4}$/.test(dimsIn.os_version) ? dimsIn.os_version : 'unknown'
  clean.dims = {
    pattern_count_bucket: pick(dimsIn.pattern_count_bucket, PATTERN_BUCKETS),
    units: pick(dimsIn.units, UNITS),
    garments: pickSet(dimsIn.garments, CENSUS_DIMS.garments),
    exports: pickSet(dimsIn.exports, CENSUS_DIMS.exports),
    features: pickSet(dimsIn.features, CENSUS_DIMS.features),
    os_version: os,
  }
  return clean
}

export function buildCensusPayload(opts: {
  event: CensusEvent
  state: CensusState
  env: CensusEnv
  dims: CensusDims
  locale: string
  previousVersion?: string
}): CensusPayload {
  const { event, state, env, dims } = opts
  const payload: CensusPayload = {
    schema_version: CENSUS_SCHEMA_VERSION,
    app: CENSUS_APP,
    install_id: state.installId,
    event,
    app_version: vVersion(env.appVersion),
    install_method: env.installMethod,
    platform: env.platform,
    architecture: env.architecture,
    release_channel: env.debugBuild ? 'dev' : env.appVersion.includes('-') ? 'beta' : 'stable',
    locale: normalizeLocale(opts.locale),
    dims,
  }
  if (event === 'upgraded' && opts.previousVersion) payload.previous_version = vVersion(opts.previousVersion)
  const clean = sanitizeCensusPayload(payload)
  if (!clean) throw new Error(`invalid census event: ${event}`)
  return clean
}

/** Which census garments a drafted block counts as. */
export function garmentsForBlock(blockId: string): UsageValue<'garments'>[] {
  if (blockId.startsWith('skirt')) return ['skirt']
  // Tops count as bodices (the census has no separate "top"), with a sleeve when they have one.
  if (['bodice', 'top', 'tank', 'kimono-top'].includes(blockId)) return ['bodice']
  if (['bodice-sleeve', 'top-sleeve', 'tee', 'tee-long', 'shirt', 'sweatshirt', 'hoodie', 'raglan-tee', 'raglan-sweatshirt'].includes(blockId)) return ['bodice', 'sleeve']
  if (blockId === 'dress-shift') return ['dress']
  if (blockId.startsWith('dress')) return ['dress', 'sleeve']
  if (['trousers', 'trousers-pull-on', 'shorts', 'leggings'].includes(blockId)) return ['trousers']
  return []
}

// ── state ─────────────────────────────────────────────────────────────────────

function newInstallId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // RFC 4122 v4 fallback.
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function loadCensusState(): CensusState {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<CensusState> | null
    if (raw && typeof raw.installId === 'string' && raw.installId) {
      return { ...raw, installId: raw.installId, used: raw.used && typeof raw.used === 'object' ? raw.used : {} }
    }
  } catch {
    // fall through to a fresh state
  }
  const fresh: CensusState = { installId: newInstallId(), used: {} }
  saveCensusState(fresh)
  return fresh
}

function saveCensusState(state: CensusState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // storage full or unavailable: the census is best-effort
  }
}

// ── runtime ───────────────────────────────────────────────────────────────────

let sharingEnabled = false

/**
 * Remember that a garment / export / feature was used. Only an allowlisted name and the time
 * are stored, and nothing at all while sharing is off.
 */
export function markUsed<K extends UsageKind>(kind: K, value: UsageValue<K>): void {
  if (!sharingEnabled) return
  if (!(CENSUS_DIMS[kind] as readonly string[]).includes(value)) return
  const state = loadCensusState()
  state.used = { ...state.used, [kind]: { ...(state.used[kind] ?? {}), [value]: new Date().toISOString() } }
  saveCensusState(state)
}

export interface CensusTransport {
  env: () => Promise<CensusEnv>
  send: (body: string) => Promise<number>
  patternCount: () => Promise<number>
}

function isDesktop(): boolean {
  return typeof window !== 'undefined' && (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ != null
}

const tauriTransport: CensusTransport = {
  env: async () => {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<CensusEnv>('ps_census_env')
  },
  send: async (body) => {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<number>('ps_census_send', { body })
  },
  patternCount: async () => (await listPatterns()).length,
}

async function post(transport: CensusTransport, payload: CensusPayload): Promise<boolean> {
  try {
    const status = await transport.send(JSON.stringify(payload))
    return status === 200 || status === 204
  } catch {
    return false // fail-open: never bother the user about the census
  }
}

/**
 * Bring the census in line with the setting: when on, send first_seen / upgraded / a daily
 * heartbeat as due; when just turned off, send one goodbye. Safe to call often.
 */
let queue: Promise<void> = Promise.resolve()

export function syncCensus(
  opts: { enabled: boolean; units: string },
  transport: CensusTransport | null = isDesktop() ? tauriTransport : null,
  now = Date.now(),
): Promise<void> {
  sharingEnabled = opts.enabled
  // One sync at a time (StrictMode mounts effects twice), so first_seen can't go out twice.
  queue = queue.then(() => doSync(opts, transport, now)).catch(() => {})
  return queue
}

async function doSync(
  opts: { enabled: boolean; units: string },
  transport: CensusTransport | null,
  now: number,
): Promise<void> {
  if (!transport) return
  const state = loadCensusState()

  if (!opts.enabled) {
    if (state.enabled && state.firstSeenSentAt) {
      const env = await transport.env().catch(() => null)
      if (env) {
        await post(transport, buildCensusPayload({ event: 'goodbye', state, env, dims: emptyDims(env, opts.units), locale: navigator.language }))
      }
    }
    // Forget recorded usage; keep the install id so turning it back on isn't a "new" install.
    saveCensusState({ ...state, enabled: false, used: {} })
    return
  }

  let env: CensusEnv
  try {
    env = await transport.env()
  } catch {
    return
  }
  const dims: CensusDims = {
    pattern_count_bucket: bucketPatternCount(await transport.patternCount().catch(() => NaN)),
    units: opts.units,
    garments: recentlyUsed(state, 'garments', now),
    exports: recentlyUsed(state, 'exports', now),
    features: recentlyUsed(state, 'features', now),
    os_version: env.osVersion,
  }
  const locale = typeof navigator !== 'undefined' ? navigator.language : 'unknown'
  const nowIso = new Date(now).toISOString()
  state.enabled = true

  if (!state.firstSeenSentAt) {
    if (await post(transport, buildCensusPayload({ event: 'first_seen', state, env, dims, locale }))) {
      state.firstSeenSentAt = nowIso
      state.lastHeartbeatAt = nowIso
      state.lastReportedVersion = env.appVersion
    }
    saveCensusState(state)
    return
  }

  if (state.lastReportedVersion && state.lastReportedVersion !== env.appVersion) {
    const payload = buildCensusPayload({ event: 'upgraded', state, env, dims, locale, previousVersion: state.lastReportedVersion })
    if (await post(transport, payload)) {
      state.lastReportedVersion = env.appVersion
      state.lastHeartbeatAt = nowIso
    }
    saveCensusState(state)
    return
  }

  const last = Date.parse(state.lastHeartbeatAt ?? '')
  if (!Number.isFinite(last) || now - last >= HEARTBEAT_MS) {
    if (await post(transport, buildCensusPayload({ event: 'heartbeat', state, env, dims, locale }))) {
      state.lastHeartbeatAt = nowIso
      state.lastReportedVersion = env.appVersion
    }
  }
  saveCensusState(state)
}

function emptyDims(env: CensusEnv, units: string): CensusDims {
  return { pattern_count_bucket: 'unknown', units, garments: [], exports: [], features: [], os_version: env.osVersion }
}

/** How often the app re-checks whether a heartbeat is due while it stays open. */
export const CENSUS_CHECK_INTERVAL_MS = CHECK_EVERY_MS
