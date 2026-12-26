// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AUTO_CHECK_EVERY_MS,
  checkForUpdates,
  cleanNotes,
  compareVersions,
  findUpdate,
  getUpdateState,
  loadUpdatePrefs,
  parseReleases,
  pickDownload,
  resetUpdateStore,
  shouldAnnounce,
  skipUpdateVersion,
  type UpdateEnv,
  type UpdateTransport,
} from '../updates'

const ASSET_NAMES = [
  'PatternSoft-{v}-1.x86_64.rpm',
  'patternsoft-{v}-checksums.txt',
  'PatternSoft_{v}_aarch64.dmg',
  'PatternSoft_{v}_amd64.AppImage',
  'PatternSoft_{v}_amd64.deb',
  'PatternSoft_{v}_x64-setup.exe',
  'PatternSoft_{v}_x64.dmg',
  'PatternSoft_{v}_x64_en-US.msi',
  'PatternSoft_{v}_x64_portable.exe',
  'PatternSoft_aarch64.app.tar.gz',
  'PatternSoft_x64.app.tar.gz',
]

function ghRelease(v: string, extra: Record<string, unknown> = {}) {
  return {
    tag_name: `v${v}`,
    html_url: `https://github.com/DRYTRIX/PatternSoft/releases/tag/v${v}`,
    published_at: '2026-12-12T14:20:54Z',
    draft: false,
    prerelease: false,
    body: `## [${v}] – 2026-12-12\n\n### Added\n\n- **Thing** in [docs](docs/privacy.md)\n  wrapped line`,
    assets: ASSET_NAMES.map((n) => {
      const name = n.replace('{v}', v)
      return { name, size: 1000, browser_download_url: `https://github.com/DRYTRIX/PatternSoft/releases/download/v${v}/${name}` }
    }),
    ...extra,
  }
}

const env = (over: Partial<UpdateEnv> = {}): UpdateEnv => ({
  platform: 'windows',
  architecture: 'x86_64',
  installMethod: 'native',
  appVersion: '0.4.1',
  debugBuild: false,
  desktop: true,
  ...over,
})

function transport(releases: unknown[], e: UpdateEnv = env()): UpdateTransport & { calls: number } {
  const t = {
    calls: 0,
    env: async () => e,
    fetchReleases: async () => {
      t.calls++
      return JSON.stringify(releases)
    },
  }
  return t
}

beforeEach(() => {
  localStorage.clear()
  resetUpdateStore()
})

describe('compareVersions', () => {
  it('orders by semver, with or without a leading v', () => {
    expect(compareVersions('0.4.2', '0.4.1')).toBeGreaterThan(0)
    expect(compareVersions('v0.10.0', '0.9.9')).toBeGreaterThan(0)
    expect(compareVersions('1.0.0', 'v1.0.0')).toBe(0)
    expect(compareVersions('1.0.0-beta.2', '1.0.0')).toBeLessThan(0)
    expect(compareVersions('1.0.0-beta.10', '1.0.0-beta.2')).toBeGreaterThan(0)
    expect(compareVersions('garbage', '0.0.1')).toBeLessThan(0)
  })
})

describe('parseReleases', () => {
  it('skips drafts, pre-releases and foreign download links, newest first', () => {
    const list = parseReleases([
      ghRelease('0.4.0'),
      ghRelease('0.5.0', { draft: true }),
      ghRelease('0.6.0-beta.1', { prerelease: true }),
      ghRelease('0.4.2', { assets: [{ name: 'evil.exe', browser_download_url: 'https://evil.example/x.exe' }] }),
      ghRelease('0.4.1'),
      { tag_name: 'not-a-version' },
    ])
    expect(list.map((r) => r.version)).toEqual(['0.4.2', '0.4.1', '0.4.0'])
    expect(list[0].assets).toEqual([])
    expect(parseReleases(null)).toEqual([])
  })

  it('cleans the notes: drops the version heading and makes repo links absolute', () => {
    const [r] = parseReleases([ghRelease('0.4.1')])
    expect(r.notes.startsWith('### Added')).toBe(true)
    expect(r.notes).toContain('(https://github.com/DRYTRIX/PatternSoft/blob/v0.4.1/docs/privacy.md)')
    expect(cleanNotes('[x](https://example.com) [y](#a)', 'v1.0.0')).toBe('[x](https://example.com) [y](#a)')
  })
})

describe('pickDownload', () => {
  const assets = parseReleases([ghRelease('0.5.0')])[0].assets
  const pick = (platform: string, architecture: string, installMethod: string) =>
    pickDownload(assets, { platform, architecture, installMethod })?.asset.name

  it('matches how this copy was installed', () => {
    expect(pick('windows', 'x86_64', 'native')).toBe('PatternSoft_0.5.0_x64-setup.exe')
    expect(pick('windows', 'x86_64', 'binary')).toBe('PatternSoft_0.5.0_x64_portable.exe')
    expect(pick('macos', 'aarch64', 'native')).toBe('PatternSoft_0.5.0_aarch64.dmg')
    expect(pick('macos', 'x86_64', 'native')).toBe('PatternSoft_0.5.0_x64.dmg')
    expect(pick('linux', 'x86_64', 'deb')).toBe('PatternSoft_0.5.0_amd64.deb')
    expect(pick('linux', 'x86_64', 'rpm')).toBe('PatternSoft-0.5.0-1.x86_64.rpm')
    expect(pick('linux', 'x86_64', 'binary')).toBe('PatternSoft_0.5.0_amd64.AppImage')
  })

  it('gives Windows on ARM the ARM build, or the x64 one in releases without it', () => {
    const arm = [
      ...assets,
      { name: 'PatternSoft_0.8.0_arm64-setup.exe', url: 'https://github.com/DRYTRIX/PatternSoft/releases/download/v0.8.0/PatternSoft_0.8.0_arm64-setup.exe', size: 1 },
      { name: 'PatternSoft_0.8.0_arm64_portable.exe', url: 'https://github.com/DRYTRIX/PatternSoft/releases/download/v0.8.0/PatternSoft_0.8.0_arm64_portable.exe', size: 1 },
    ]
    const pickArm = (architecture: string, installMethod: string) =>
      pickDownload(arm, { platform: 'windows', architecture, installMethod })?.asset.name
    expect(pickArm('aarch64', 'native')).toBe('PatternSoft_0.8.0_arm64-setup.exe')
    expect(pickArm('aarch64', 'binary')).toBe('PatternSoft_0.8.0_arm64_portable.exe')
    expect(pickArm('x86_64', 'native')).toBe('PatternSoft_0.5.0_x64-setup.exe')
    expect(pick('windows', 'aarch64', 'native')).toBe('PatternSoft_0.5.0_x64-setup.exe')
  })

  it('falls back to the release page when nothing fits', () => {
    expect(pick('linux', 'aarch64', 'deb')).toBeUndefined()
    expect(pick('freebsd', 'x86_64', 'binary')).toBeUndefined()
  })

  it('picks the Linux package for the right processor once ARM builds are published', () => {
    const withArm = [
      ...assets,
      ...parseReleases([
        ghRelease('0.5.0', {
          assets: ['PatternSoft_0.5.0_aarch64.AppImage', 'PatternSoft_0.5.0_arm64.deb', 'PatternSoft-0.5.0-1.aarch64.rpm'].map((name) => ({
            name,
            size: 1000,
            browser_download_url: `https://github.com/DRYTRIX/PatternSoft/releases/download/v0.5.0/${name}`,
          })),
        }),
      ])[0].assets,
    ]
    const p = (architecture: string, installMethod: string) =>
      pickDownload(withArm, { platform: 'linux', architecture, installMethod })?.asset.name
    expect(p('aarch64', 'deb')).toBe('PatternSoft_0.5.0_arm64.deb')
    expect(p('aarch64', 'rpm')).toBe('PatternSoft-0.5.0-1.aarch64.rpm')
    expect(p('aarch64', 'binary')).toBe('PatternSoft_0.5.0_aarch64.AppImage')
    expect(p('x86_64', 'deb')).toBe('PatternSoft_0.5.0_amd64.deb')
    expect(p('x86_64', 'rpm')).toBe('PatternSoft-0.5.0-1.x86_64.rpm')
    expect(p('x86_64', 'binary')).toBe('PatternSoft_0.5.0_amd64.AppImage')
  })

  it('explains the deb install with the real file name', () => {
    const c = pickDownload(assets, { platform: 'linux', architecture: 'x86_64', installMethod: 'deb' })
    expect(c?.howTo).toContain('sudo apt install ./PatternSoft_0.5.0_amd64.deb')
  })
})

describe('findUpdate', () => {
  it('collects every newer release, newest first', () => {
    const info = findUpdate(parseReleases([ghRelease('0.4.0'), ghRelease('0.4.1'), ghRelease('0.4.2'), ghRelease('0.5.0')]), env())
    expect(info?.latest.version).toBe('0.5.0')
    expect(info?.newer.map((r) => r.version)).toEqual(['0.5.0', '0.4.2'])
    expect(info?.download?.kind).toBe('windows-installer')
  })

  it('ignores a release whose installers are not uploaded yet', () => {
    const rel = parseReleases([ghRelease('0.4.2'), ghRelease('0.5.0', { assets: [] })])
    expect(findUpdate(rel, env())?.latest.version).toBe('0.4.2')
    expect(findUpdate(parseReleases([ghRelease('0.5.0', { assets: [] })]), env())).toBeNull()
  })

  it('is null when up to date', () => {
    expect(findUpdate(parseReleases([ghRelease('0.4.1'), ghRelease('0.4.0')]), env())).toBeNull()
  })
})

describe('checkForUpdates', () => {
  const now = Date.UTC(2026, 11, 12, 12)

  it('finds an update and remembers when it checked', async () => {
    const t = transport([ghRelease('0.5.0'), ghRelease('0.4.1')])
    const s = await checkForUpdates({}, t, now)
    expect(s.status).toBe('available')
    expect(s.info?.latest.version).toBe('0.5.0')
    expect(shouldAnnounce(s)).toBe(true)
    expect(loadUpdatePrefs().lastCheckedAt).toBe(now)
  })

  it('does not ask GitHub again within a day, but still shows the cached update', async () => {
    const t = transport([ghRelease('0.5.0')])
    await checkForUpdates({}, t, now)
    resetUpdateStore() // as after a restart
    const s = await checkForUpdates({}, t, now + AUTO_CHECK_EVERY_MS - 1000)
    expect(t.calls).toBe(1)
    expect(s.info?.latest.version).toBe('0.5.0')
    await checkForUpdates({}, t, now + AUTO_CHECK_EVERY_MS + 1000)
    expect(t.calls).toBe(2)
  })

  it('never checks on its own in development or in the browser build', async () => {
    const dev = transport([ghRelease('0.5.0')], env({ debugBuild: true }))
    expect((await checkForUpdates({}, dev, now)).status).toBe('idle')
    const web = transport([ghRelease('0.5.0')], env({ desktop: false }))
    expect((await checkForUpdates({}, web, now)).status).toBe('idle')
    expect(dev.calls + web.calls).toBe(0)
    // …but does when asked.
    expect((await checkForUpdates({ manual: true }, dev, now)).status).toBe('available')
  })

  it('reports "up to date"', async () => {
    const s = await checkForUpdates({ manual: true }, transport([ghRelease('0.4.1')]), now)
    expect(s.status).toBe('current')
    expect(s.info).toBeNull()
  })

  it('a skipped version stays quiet until a newer one, and a manual check clears the skip', async () => {
    const t = transport([ghRelease('0.5.0')])
    await checkForUpdates({}, t, now)
    skipUpdateVersion('0.5.0')
    expect(shouldAnnounce(getUpdateState())).toBe(false)

    resetUpdateStore()
    const later = await checkForUpdates({}, t, now + AUTO_CHECK_EVERY_MS + 1)
    expect(shouldAnnounce(later)).toBe(false)

    const newer = transport([ghRelease('0.5.1'), ghRelease('0.5.0')])
    expect(shouldAnnounce(await checkForUpdates({}, newer, now + 3 * AUTO_CHECK_EVERY_MS))).toBe(true)

    skipUpdateVersion('0.5.1')
    const manual = await checkForUpdates({ manual: true }, newer, now + 3 * AUTO_CHECK_EVERY_MS)
    expect(shouldAnnounce(manual)).toBe(true)
    expect(loadUpdatePrefs().skippedVersion).toBeNull()
  })

  it('a failed manual check says so; a failed automatic check stays quiet', async () => {
    const failing: UpdateTransport = { env: async () => env(), fetchReleases: vi.fn(async () => { throw new Error('offline') }) }
    expect((await checkForUpdates({}, failing, now)).status).toBe('idle')
    const s = await checkForUpdates({ manual: true }, failing, now)
    expect(s.status).toBe('error')
    expect(s.error).toBe('offline')
  })

  it('runs one check at a time', async () => {
    const t = transport([ghRelease('0.5.0')])
    await Promise.all([checkForUpdates({ manual: true }, t, now), checkForUpdates({ manual: true }, t, now)])
    expect(t.calls).toBe(1)
  })
})
