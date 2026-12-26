import { describe, expect, it } from 'vitest'
import { buildLatest, missingKeys } from '../../../scripts/updater-json.mjs'

const base = 'https://github.com/DRYTRIX/PatternSoft/releases/download/v0.8.0'
// The files of a release, as the 0.7.2 one was named.
const release = [
  'PatternSoft-0.8.0-1.aarch64.rpm',
  'PatternSoft-0.8.0-1.x86_64.rpm',
  'PatternSoft_0.8.0_aarch64.app.tar.gz',
  'PatternSoft_0.8.0_aarch64.AppImage',
  'PatternSoft_0.8.0_aarch64.dmg',
  'PatternSoft_0.8.0_amd64.AppImage',
  'PatternSoft_0.8.0_amd64.deb',
  'PatternSoft_0.8.0_arm64-setup.exe',
  'PatternSoft_0.8.0_arm64_portable.exe',
  'PatternSoft_0.8.0_arm64.deb',
  'PatternSoft_0.8.0_x64-setup.exe',
  'PatternSoft_0.8.0_x64.app.tar.gz',
  'PatternSoft_0.8.0_x64.dmg',
  'PatternSoft_0.8.0_x64_en-US.msi',
  'PatternSoft_0.8.0_x64_portable.exe',
]

describe('updater-json', () => {
  it('has an entry for every installer the updater can use', () => {
    const latest = buildLatest(release, (n) => `sig of ${n}\n`, '0.8.0', base, 'notes', '2027-01-01T00:00:00Z')
    expect(missingKeys(latest)).toEqual([])
    expect(latest.version).toBe('0.8.0')
    expect(latest.platforms['windows-x86_64']).toEqual({
      signature: 'sig of PatternSoft_0.8.0_x64-setup.exe',
      url: `${base}/PatternSoft_0.8.0_x64-setup.exe`,
    })
    expect(latest.platforms['darwin-aarch64'].url).toBe(`${base}/PatternSoft_0.8.0_aarch64.app.tar.gz`)
    expect(latest.platforms['linux-aarch64-rpm'].url).toBe(`${base}/PatternSoft-0.8.0-1.aarch64.rpm`)
    // dmg and the portable exe can't be installed by the updater
    expect(Object.values(latest.platforms).some((e) => /\.dmg$|_portable\.exe$/.test(e.url))).toBe(false)
  })

  it('never gives Linux a plain key a .deb copy could fall back to', () => {
    const latest = buildLatest(release, () => 'sig', '0.8.0', base)
    expect(Object.keys(latest.platforms).filter((k) => /^linux-[^-]+$/.test(k))).toEqual([])
  })

  it('names what is missing when a signature is not there', () => {
    const latest = buildLatest(release, (n) => (n.endsWith('.deb') ? null : 'sig'), '0.8.0', base)
    expect(missingKeys(latest)).toEqual(['linux-x86_64-deb', 'linux-aarch64-deb'])
  })

  it('adds Windows on ARM when its installer is there', () => {
    const latest = buildLatest(release, () => 'sig', '0.8.0', base)
    expect(latest.platforms['windows-aarch64'].url).toBe(`${base}/PatternSoft_0.8.0_arm64-setup.exe`)
  })
})
