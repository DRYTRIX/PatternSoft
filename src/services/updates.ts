/**
 * "Is there a newer PatternSoft?"
 *
 * Reads the public list of PatternSoft releases on GitHub (through the Rust `ps_fetch_releases`
 * command in the desktop app, or a plain fetch in the browser build), works out whether one is
 * newer than the running version, and picks the download that matches this computer (Windows
 * installer or portable exe, Apple silicon or Intel dmg, deb / rpm / AppImage for x86_64 or ARM).
 *
 * The check is an anonymous GET of a public page: nothing about the user is sent. It runs at
 * most once a day on its own (Settings → About → "Check for new versions automatically"), and
 * whenever the user asks. The result is shared with the UI through a tiny store
 * (`useUpdateState`).
 */
import { useSyncExternalStore } from 'react'
import { t } from '../i18n'

export const RELEASES_PAGE = 'https://github.com/DRYTRIX/PatternSoft/releases'
/** The project's donation page; the desktop app may open this exact URL as well. */
export const SUPPORT_URL = 'https://buymeacoffee.com/drytrix'
const RELEASES_API = 'https://api.github.com/repos/DRYTRIX/PatternSoft/releases?per_page=20'
const REPO_URL = 'https://github.com/DRYTRIX/PatternSoft'
const STORAGE_KEY = 'patternsoft-updates:v1'
/** Automatic checks: at most once a day. */
export const AUTO_CHECK_EVERY_MS = 24 * 60 * 60 * 1000
/** How often the running app looks whether a daily check is due. */
export const UPDATE_TIMER_MS = 60 * 60 * 1000

// ─── Versions ───────────────────────────────────────────────────────────────

export interface ParsedVersion {
  major: number
  minor: number
  patch: number
  /** Pre-release label ("beta.1"), empty for a normal release. */
  pre: string
}

export function parseVersion(raw: string | null | undefined): ParsedVersion | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(raw ?? '').trim())
  if (!m) return null
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ?? '' }
}

function comparePre(a: string, b: string): number {
  if (a === b) return 0
  if (!a) return 1 // 1.0.0 > 1.0.0-beta
  if (!b) return -1
  const pa = a.split('.')
  const pb = b.split('.')
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i]
    const y = pb[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const nx = /^\d+$/.test(x) ? Number(x) : NaN
    const ny = /^\d+$/.test(y) ? Number(y) : NaN
    if (!Number.isNaN(nx) && !Number.isNaN(ny)) {
      if (nx !== ny) return nx < ny ? -1 : 1
    } else if (x !== y) {
      return x < y ? -1 : 1
    }
  }
  return 0
}

/** Semver order: negative when a < b. Unparseable versions sort first. */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a)
  const pb = parseVersion(b)
  if (!pa || !pb) return pa ? 1 : pb ? -1 : 0
  if (pa.major !== pb.major) return pa.major - pb.major
  if (pa.minor !== pb.minor) return pa.minor - pb.minor
  if (pa.patch !== pb.patch) return pa.patch - pb.patch
  return comparePre(pa.pre, pb.pre)
}

// ─── Releases ───────────────────────────────────────────────────────────────

export interface ReleaseAsset {
  name: string
  url: string
  size: number
}

export interface ReleaseInfo {
  /** "0.5.0" (no leading v). */
  version: string
  tag: string
  url: string
  publishedAt: string
  /** Release notes (markdown), with the repeated version heading removed. */
  notes: string
  assets: ReleaseAsset[]
}

function isReleaseUrl(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith(`${REPO_URL}/`)
}

/** Turns GitHub's release list into ReleaseInfo, newest first; drafts and pre-releases are skipped. */
export function parseReleases(json: unknown): ReleaseInfo[] {
  if (!Array.isArray(json)) return []
  const out: ReleaseInfo[] = []
  for (const r of json) {
    if (!r || typeof r !== 'object') continue
    const rel = r as Record<string, unknown>
    if (rel.draft === true || rel.prerelease === true) continue
    const tag = typeof rel.tag_name === 'string' ? rel.tag_name : ''
    const parsed = parseVersion(tag)
    if (!parsed || parsed.pre) continue
    const assets: ReleaseAsset[] = []
    if (Array.isArray(rel.assets)) {
      for (const a of rel.assets) {
        if (!a || typeof a !== 'object') continue
        const asset = a as Record<string, unknown>
        if (typeof asset.name !== 'string' || !isReleaseUrl(asset.browser_download_url)) continue
        assets.push({ name: asset.name, url: asset.browser_download_url, size: Number(asset.size) || 0 })
      }
    }
    out.push({
      version: tag.replace(/^v/, ''),
      tag,
      url: isReleaseUrl(rel.html_url) ? rel.html_url : `${RELEASES_PAGE}/tag/${encodeURIComponent(tag)}`,
      publishedAt: typeof rel.published_at === 'string' ? rel.published_at : '',
      notes: cleanNotes(typeof rel.body === 'string' ? rel.body : '', tag),
      assets,
    })
  }
  return out.sort((a, b) => compareVersions(b.version, a.version))
}

/** Drops the "## [0.5.0] – date" heading (the dialog shows its own) and makes repo links absolute. */
export function cleanNotes(body: string, tag: string): string {
  const lines = body.replace(/\r\n?/g, '\n').split('\n')
  while (lines.length && !lines[0].trim()) lines.shift()
  if (lines.length && /^#{1,3}\s*\[?v?\d+\.\d+\.\d+/.test(lines[0])) lines.shift()
  return lines
    .join('\n')
    .trim()
    // [privacy](docs/privacy.md) → the file as it was in that release
    .replace(/\]\((?!https?:|#|mailto:)\.?\/?([^)\s]+)\)/g, (_m, path: string) => `](${REPO_URL}/blob/${tag}/${path})`)
}

// ─── Which download fits this computer ─────────────────────────────────────

export interface UpdateEnv {
  /** "windows" | "macos" | "linux" | other */
  platform: string
  /** "x86_64" | "aarch64" | … */
  architecture: string
  /** census install method: native, binary, deb, rpm, source, … */
  installMethod: string
  appVersion: string
  /** Development builds don't check on their own. */
  debugBuild: boolean
  desktop: boolean
}

export type DownloadKind = 'windows-installer' | 'windows-portable' | 'mac-dmg' | 'linux-deb' | 'linux-rpm' | 'linux-appimage'

export interface DownloadChoice {
  asset: ReleaseAsset
  kind: DownloadKind
  /** Button text: "Download for Windows". */
  label: string
  /** One sentence on how to install it over the current version. */
  howTo: string
}

const DOWNLOADS: Record<DownloadKind, { test: RegExp; label: string; howTo: string }> = {
  'windows-installer': {
    test: /_(x64|arm64)-setup\.exe$/i,
    label: t('Download for Windows'),
    howTo: t('Close PatternSoft, run the downloaded installer, and it replaces this version. Your patterns and settings are kept.'),
  },
  'windows-portable': {
    test: /_portable\.exe$/i,
    label: t('Download for Windows (portable)'),
    howTo: t('Replace your current PatternSoft .exe with the downloaded one. Your patterns and settings are kept.'),
  },
  'mac-dmg': {
    test: /\.dmg$/i,
    label: t('Download for Mac'),
    howTo: t('Close PatternSoft, open the downloaded file and drag PatternSoft to Applications, choosing Replace. Your patterns and settings are kept.'),
  },
  'linux-deb': {
    test: /\.deb$/i,
    label: t('Download for Linux (.deb)'),
    howTo: t('Open the downloaded file with your software installer, or run: sudo apt install ./<file>.deb. Your patterns and settings are kept.'),
  },
  'linux-rpm': {
    test: /\.rpm$/i,
    label: t('Download for Linux (.rpm)'),
    howTo: t('Open the downloaded file with your software installer, or run: sudo dnf install ./<file>.rpm. Your patterns and settings are kept.'),
  },
  'linux-appimage': {
    test: /\.AppImage$/i,
    label: t('Download for Linux (AppImage)'),
    howTo: t('Make the downloaded file executable and use it in place of your current AppImage. Your patterns and settings are kept.'),
  },
}

function find(assets: ReleaseAsset[], kind: DownloadKind, extra?: RegExp): DownloadChoice | null {
  const d = DOWNLOADS[kind]
  const asset = assets.find((a) => d.test.test(a.name) && (!extra || extra.test(a.name)))
  if (!asset) return null
  return { asset, kind, label: d.label, howTo: d.howTo.replace('<file>', asset.name.replace(/\.(deb|rpm)$/i, '')) }
}

/** The installer that matches how this copy of PatternSoft was installed, or null (use the release page). */
export function pickDownload(assets: ReleaseAsset[], env: Pick<UpdateEnv, 'platform' | 'architecture' | 'installMethod'>): DownloadChoice | null {
  const platform = env.platform.toLowerCase()
  const arch = env.architecture.toLowerCase()
  if (platform === 'windows') {
    const portableFirst = env.installMethod === 'binary'
    const order: DownloadKind[] = portableFirst ? ['windows-portable', 'windows-installer'] : ['windows-installer', 'windows-portable']
    // Windows on ARM gets the ARM build; it runs the x64 one too (emulated), for older releases.
    const arm = arch === 'aarch64' || arch === 'arm64'
    const archs = arm ? [/_arm64[_-]/i, /_x64[_-]/i] : [/_x64[_-]/i]
    for (const archName of archs) {
      for (const k of order) {
        const c = find(assets, k, archName)
        if (c) return c
      }
    }
    return null
  }
  if (platform === 'macos' || platform === 'darwin') {
    const appleSilicon = arch === 'aarch64' || arch === 'arm64'
    return find(assets, 'mac-dmg', appleSilicon ? /aarch64|arm64/i : /x64|x86_64|intel/i)
  }
  if (platform === 'linux') {
    // x86_64 builds are named amd64 / x86_64, ARM ones aarch64 / arm64.
    const archName = arch === 'x86_64' || arch === 'amd64' ? /amd64|x86_64/i : arch === 'aarch64' || arch === 'arm64' ? /aarch64|arm64/i : null
    if (!archName) return null
    const order: DownloadKind[] =
      env.installMethod === 'deb'
        ? ['linux-deb', 'linux-appimage']
        : env.installMethod === 'rpm'
          ? ['linux-rpm', 'linux-appimage']
          : ['linux-appimage', 'linux-deb']
    for (const k of order) {
      const c = find(assets, k, archName)
      if (c) return c
    }
  }
  return null
}

// ─── Finding the update ─────────────────────────────────────────────────────

export interface UpdateInfo {
  currentVersion: string
  latest: ReleaseInfo
  /** Every release newer than the running one, newest first (to show all the notes you missed). */
  newer: ReleaseInfo[]
  download: DownloadChoice | null
}

export function findUpdate(releases: ReleaseInfo[], env: UpdateEnv): UpdateInfo | null {
  const newer = releases.filter((r) => compareVersions(r.version, env.appVersion) > 0)
  if (!newer.length) return null
  // A release only counts once its installers are attached (they upload after the tag).
  const latest = newer.find((r) => r.assets.length > 0) ?? null
  if (!latest) return null
  return {
    currentVersion: env.appVersion,
    latest,
    newer: newer.filter((r) => compareVersions(r.version, latest.version) <= 0),
    download: pickDownload(latest.assets, env),
  }
}

// ─── Persistence ────────────────────────────────────────────────────────────

export interface UpdatePrefs {
  lastCheckedAt: number | null
  /** "Skip this version": no more notice until something newer is out. */
  skippedVersion: string | null
  /** Releases from the last successful check, so the notice survives a restart without network. */
  cached: ReleaseInfo[]
}

export function loadUpdatePrefs(): UpdatePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<UpdatePrefs> | null
    return {
      lastCheckedAt: typeof raw?.lastCheckedAt === 'number' ? raw.lastCheckedAt : null,
      skippedVersion: typeof raw?.skippedVersion === 'string' ? raw.skippedVersion : null,
      cached: Array.isArray(raw?.cached) ? (raw.cached as ReleaseInfo[]).filter((r) => r && typeof r.version === 'string' && Array.isArray(r.assets)) : [],
    }
  } catch {
    return { lastCheckedAt: null, skippedVersion: null, cached: [] }
  }
}

function saveUpdatePrefs(prefs: UpdatePrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // storage full or unavailable: the next check simply happens again
  }
}

// ─── Transport ──────────────────────────────────────────────────────────────

export interface UpdateTransport {
  env: () => Promise<UpdateEnv>
  /** Raw GitHub releases JSON text. */
  fetchReleases: () => Promise<string>
}

function isDesktop(): boolean {
  return typeof window !== 'undefined' && (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ != null
}

function browserPlatform(): string {
  const p = (typeof navigator !== 'undefined' ? navigator.userAgent : '').toLowerCase()
  if (p.includes('windows')) return 'windows'
  if (p.includes('mac os') || p.includes('macintosh')) return 'macos'
  if (p.includes('linux')) return 'linux'
  return 'unknown'
}

export const defaultTransport: UpdateTransport = {
  env: async () => {
    if (isDesktop()) {
      const { invoke } = await import('@tauri-apps/api/core')
      const e = await invoke<{ platform: string; architecture: string; installMethod: string; appVersion: string; debugBuild: boolean }>('ps_census_env')
      return { ...e, desktop: true }
    }
    return {
      platform: browserPlatform(),
      architecture: 'x86_64',
      installMethod: 'unknown',
      appVersion: __APP_VERSION__,
      debugBuild: import.meta.env.DEV,
      desktop: false,
    }
  },
  fetchReleases: async () => {
    if (isDesktop()) {
      const { invoke } = await import('@tauri-apps/api/core')
      return invoke<string>('ps_fetch_releases')
    }
    const res = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } })
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
    return res.text()
  },
}

/** Opens a PatternSoft page (release notes, a download) in the user's browser. */
export async function openPatternSoftUrl(url: string): Promise<void> {
  if (!url.startsWith(`${REPO_URL}/`) && url !== REPO_URL && url !== SUPPORT_URL) return
  if (isDesktop()) {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('ps_open_url', { url })
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

// ─── Store shared with the UI ───────────────────────────────────────────────

export interface UpdateState {
  status: 'idle' | 'checking' | 'current' | 'available' | 'error'
  info: UpdateInfo | null
  error: string | null
  lastCheckedAt: number | null
  skippedVersion: string | null
  /** "Later" on the notice: hidden until the app restarts (the title-bar badge stays). */
  noticeDismissed: boolean
  /** The "What's new" dialog. */
  dialogOpen: boolean
}

let state: UpdateState = {
  status: 'idle',
  info: null,
  error: null,
  lastCheckedAt: null,
  skippedVersion: null,
  noticeDismissed: false,
  dialogOpen: false,
}
const listeners = new Set<() => void>()

function setState(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function getUpdateState(): UpdateState {
  return state
}

export function subscribeUpdates(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useUpdateState(): UpdateState {
  return useSyncExternalStore(subscribeUpdates, getUpdateState, getUpdateState)
}

/** True when the notice / badge should show (an update exists and the user didn't skip it). */
export function shouldAnnounce(s: UpdateState): boolean {
  return !!s.info && s.info.latest.version !== s.skippedVersion
}

export function openUpdateDialog(): void {
  setState({ dialogOpen: true })
}

export function closeUpdateDialog(): void {
  setState({ dialogOpen: false })
}

export function dismissUpdateNotice(): void {
  setState({ noticeDismissed: true })
}

export function skipUpdateVersion(version: string): void {
  const prefs = loadUpdatePrefs()
  saveUpdatePrefs({ ...prefs, skippedVersion: version })
  setState({ skippedVersion: version, noticeDismissed: true, dialogOpen: false })
}

/** Resets the in-memory store (tests). */
export function resetUpdateStore(): void {
  state = { status: 'idle', info: null, error: null, lastCheckedAt: null, skippedVersion: null, noticeDismissed: false, dialogOpen: false }
  inFlight = null
  listeners.forEach((l) => l())
}

let inFlight: Promise<UpdateState> | null = null

/**
 * Checks for a newer version.
 * - `manual: true` (the "Check now" button / command): always asks GitHub, and clears a skip so
 *   the user sees what they asked about.
 * - otherwise (automatic): development builds and the browser build never check; a check within
 *   the last day reuses the cached answer.
 */
export function checkForUpdates(
  opts: { manual?: boolean } = {},
  transport: UpdateTransport = defaultTransport,
  now = Date.now(),
): Promise<UpdateState> {
  if (inFlight) return inFlight
  inFlight = runCheck(opts, transport, now).finally(() => {
    inFlight = null
  })
  return inFlight
}

async function runCheck(opts: { manual?: boolean }, transport: UpdateTransport, now: number): Promise<UpdateState> {
  const prefs = loadUpdatePrefs()
  let env: UpdateEnv
  try {
    env = await transport.env()
  } catch {
    if (opts.manual) setState({ status: 'error', error: t("Couldn't tell which version this is.") })
    return state
  }
  if (!opts.manual && (!env.desktop || env.debugBuild)) return state

  const skippedVersion = prefs.skippedVersion
  const recent = prefs.lastCheckedAt != null && now - prefs.lastCheckedAt < AUTO_CHECK_EVERY_MS && now >= prefs.lastCheckedAt
  if (!opts.manual && recent) {
    const info = findUpdate(prefs.cached, env)
    setState({ status: info ? 'available' : 'current', info, error: null, lastCheckedAt: prefs.lastCheckedAt, skippedVersion })
    return state
  }

  setState({ status: 'checking', error: null, skippedVersion })
  let releases: ReleaseInfo[]
  try {
    releases = parseReleases(JSON.parse(await transport.fetchReleases()))
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    // Automatic checks fail quietly but keep showing what we knew.
    const info = opts.manual ? state.info : findUpdate(prefs.cached, env)
    setState({
      status: opts.manual ? 'error' : info ? 'available' : 'idle',
      info,
      error: opts.manual ? (message || t("Couldn't reach GitHub.")) : null,
    })
    return state
  }

  const info = findUpdate(releases, env)
  const nextSkip = opts.manual ? null : skippedVersion
  saveUpdatePrefs({ lastCheckedAt: now, skippedVersion: nextSkip, cached: releases.slice(0, 10) })
  setState({
    status: info ? 'available' : 'current',
    info,
    error: null,
    lastCheckedAt: now,
    skippedVersion: nextSkip,
    // A manual check that finds something brings the notice back.
    noticeDismissed: opts.manual ? false : state.noticeDismissed,
  })
  return state
}
