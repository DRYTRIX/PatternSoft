/**
 * Prepares a release in the working tree (no commit, no tag, no push):
 *   1. moves everything under "## [Unreleased]" into "## [X.Y.Z] – YYYY-MM-DD",
 *      leaving an empty Unreleased section on top;
 *   2. sets X.Y.Z in package.json and package-lock.json (npm version), which also
 *      syncs src-tauri/tauri.conf.json and src-tauri/Cargo.toml through the "version" script.
 *
 * Usage: npm run release:prepare -- 0.4.0
 *        npm run release:prepare -- 0.4.0 --dry-run   (prints what would change)
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '..')
const changelogPath = path.join(repoRoot, 'CHANGELOG.md')
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const version = args.find((a) => !a.startsWith('--'))

function fail(msg) {
  console.error(msg)
  process.exit(1)
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/
if (!version || !SEMVER.test(version)) {
  fail('Usage: npm run release:prepare -- <X.Y.Z> [--dry-run]')
}

const pkg = JSON.parse(
  await fs.readFile(path.join(repoRoot, 'package.json'), 'utf8')
)
const cmp = (a, b) => {
  const pa = a.match(SEMVER)
  const pb = b.match(SEMVER)
  for (let i = 1; i <= 3; i++) {
    if (Number(pa[i]) !== Number(pb[i])) return Number(pa[i]) - Number(pb[i])
  }
  // A pre-release sorts before the plain release of the same numbers.
  if (!pa[4] !== !pb[4]) return pa[4] ? -1 : 1
  return (pa[4] ?? '').localeCompare(pb[4] ?? '')
}
if (cmp(version, pkg.version) <= 0) {
  fail(`New version ${version} must be higher than the current ${pkg.version}.`)
}

const changelog = await fs.readFile(changelogPath, 'utf8')
const eol = changelog.includes('\r\n') ? '\r\n' : '\n'
const lines = changelog.split(/\r?\n/)
if (lines.some((l) => l.startsWith(`## [${version}]`))) {
  fail(`CHANGELOG.md already has a section for ${version}.`)
}
const start = lines.findIndex((l) => /^## \[Unreleased\]/i.test(l))
if (start < 0) fail('CHANGELOG.md has no "## [Unreleased]" section.')
let end = lines.findIndex((l, i) => i > start && l.startsWith('## ['))
if (end < 0) end = lines.length
const body = lines.slice(start + 1, end)
if (!body.some((l) => l.trim() && l.trim() !== '---')) {
  fail(
    'The Unreleased section of CHANGELOG.md is empty: add what changed before releasing.'
  )
}

const today = new Date().toISOString().slice(0, 10)
const next = [
  ...lines.slice(0, start),
  '## [Unreleased]',
  '',
  `## [${version}] – ${today}`,
  ...body,
  ...lines.slice(end),
].join(eol)

if (dryRun) {
  console.log(`Would set version ${pkg.version} → ${version}`)
  console.log(
    `Would release ${body.filter((l) => l.startsWith('- ')).length} changelog entries under "## [${version}] – ${today}"`
  )
  process.exit(0)
}

await fs.writeFile(changelogPath, next, 'utf8')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
execFileSync(npm, ['version', version, '--no-git-tag-version'], {
  cwd: repoRoot,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})
execFileSync(
  process.execPath,
  [path.join(repoRoot, 'scripts', 'check-versions.mjs')],
  { cwd: repoRoot, stdio: 'inherit' }
)

console.log(`
Release ${version} is prepared. Next:
  git add -A && git commit -m "chore(release): v${version}"
  git flow release finish -m "Release v${version}" ${version}   # or: git flow hotfix finish …
  git push origin main develop && git push origin v${version}
(See docs/maintainers/release-checklist.md for the steps without git-flow.)`)
