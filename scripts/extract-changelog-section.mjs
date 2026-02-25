/**
 * Extracts the changelog section for a given version from CHANGELOG.md
 * and writes it to the path given as second argument (default: release-notes.md).
 * Usage: node scripts/extract-changelog-section.mjs <version> [outputPath]
 * Example: node scripts/extract-changelog-section.mjs 0.1.0 release-notes.md
 */
import fs from 'node:fs/promises'
import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '..')
const changelogPath = path.join(repoRoot, 'CHANGELOG.md')
const version = process.argv[2]
const outPath = process.argv[3] ? path.resolve(process.argv[3]) : path.join(repoRoot, 'release-notes.md')

if (!version || !/^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/.test(version)) {
  console.error('Usage: node scripts/extract-changelog-section.mjs <version> [outputPath]')
  process.exit(1)
}

const content = await fs.readFile(changelogPath, 'utf8')
const lines = content.split(/\r?\n/)
const heading = `## [${version}]`
let start = -1
let end = lines.length

for (let i = 0; i < lines.length; i++) {
  const line = lines[i]
  if (line.startsWith('## [')) {
    if (line.startsWith(heading) || line === `## [${version}]`) {
      start = i
      continue
    }
    if (start >= 0) {
      end = i
      break
    }
  }
}

if (start < 0) {
  console.error(`No section found for version ${version} in CHANGELOG.md`)
  process.exit(1)
}

const section = lines.slice(start, end).join('\n').trim()
await fs.writeFile(outPath, section, 'utf8')
console.log(`Wrote release notes to ${outPath}`)
