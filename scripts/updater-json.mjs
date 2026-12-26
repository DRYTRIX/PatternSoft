#!/usr/bin/env node
/**
 * Writes the updater's latest.json for a release, from the update signatures (`<file>.sig`) next
 * to the installers.
 *
 * The publish job of the release workflow runs this once every platform has attached its files,
 * instead of letting each build job edit one shared latest.json: jobs finishing together would
 * overwrite each other, and two files change after tauri-action signed them (the AppImage gets
 * its Wayland fix, and SignPath signs the Windows installers), so they are signed again.
 *
 * Every installer gets its own `{os}-{arch}-{installer}` key, the one the updater looks for
 * first. The plain `{os}-{arch}` key, which it falls back to, is only written for Windows (NSIS)
 * and macOS: on Linux it would send a .deb copy an AppImage when the .deb had no entry.
 *
 * Usage: node scripts/updater-json.mjs <assets dir> <version> <download base url> [notes] > latest.json
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const RULES = [
  { test: /_x64-setup\.exe$/i, key: 'windows-x86_64-nsis', base: 'windows-x86_64' },
  { test: /_arm64-setup\.exe$/i, key: 'windows-aarch64-nsis', base: 'windows-aarch64' },
  { test: /_x64_[a-z]{2}-[A-Z]{2}\.msi$/, key: 'windows-x86_64-msi' },
  { test: /_arm64_[a-z]{2}-[A-Z]{2}\.msi$/, key: 'windows-aarch64-msi' },
  { test: /_aarch64\.app\.tar\.gz$/i, key: 'darwin-aarch64-app', base: 'darwin-aarch64' },
  { test: /_x64\.app\.tar\.gz$/i, key: 'darwin-x86_64-app', base: 'darwin-x86_64' },
  { test: /_amd64\.AppImage$/, key: 'linux-x86_64-appimage' },
  { test: /_aarch64\.AppImage$/, key: 'linux-aarch64-appimage' },
  { test: /_amd64\.deb$/, key: 'linux-x86_64-deb' },
  { test: /_arm64\.deb$/, key: 'linux-aarch64-deb' },
  { test: /\.x86_64\.rpm$/, key: 'linux-x86_64-rpm' },
  { test: /\.aarch64\.rpm$/, key: 'linux-aarch64-rpm' },
]

/** Keys every release must have once the update key is set: one per in-app-updatable install. */
export const REQUIRED_KEYS = [
  'windows-x86_64',
  'windows-x86_64-nsis',
  'windows-x86_64-msi',
  'windows-aarch64',
  'windows-aarch64-nsis',
  'darwin-aarch64',
  'darwin-x86_64',
  'linux-x86_64-appimage',
  'linux-x86_64-deb',
  'linux-x86_64-rpm',
  'linux-aarch64-appimage',
  'linux-aarch64-deb',
  'linux-aarch64-rpm',
]

/**
 * @param {string[]} names asset file names
 * @param {(name: string) => string | null} readSig the .sig text for an installer, or null
 */
export function buildLatest(names, readSig, version, baseUrl, notes = '', pubDate = new Date().toISOString()) {
  const platforms = {}
  const base = baseUrl.replace(/\/$/, '')
  for (const name of [...names].sort()) {
    const rule = RULES.find((r) => r.test.test(name))
    if (!rule) continue
    const signature = readSig(name)
    if (!signature) continue
    const entry = { signature: signature.trim(), url: `${base}/${encodeURIComponent(name)}` }
    platforms[rule.key] = entry
    if (rule.base) platforms[rule.base] = entry
  }
  return { version, notes, pub_date: pubDate, platforms }
}

export function missingKeys(latest) {
  return REQUIRED_KEYS.filter((k) => !latest.platforms[k]?.signature)
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [dir, version, baseUrl, notes = ''] = process.argv.slice(2)
  if (!dir || !version || !baseUrl) {
    console.error('Usage: updater-json.mjs <assets dir> <version> <download base url> [notes]')
    process.exit(2)
  }
  const names = readdirSync(dir)
  const sigs = new Set(names.filter((n) => n.endsWith('.sig')))
  const latest = buildLatest(
    names.filter((n) => !n.endsWith('.sig')),
    (n) => (sigs.has(`${n}.sig`) ? readFileSync(join(dir, `${n}.sig`), 'utf-8') : null),
    version,
    baseUrl,
    notes,
  )
  const missing = missingKeys(latest)
  if (missing.length) {
    console.error(`latest.json would be missing: ${missing.join(', ')}`)
    process.exit(1)
  }
  process.stdout.write(JSON.stringify(latest, null, 2) + '\n')
}
