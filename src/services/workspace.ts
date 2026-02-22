import type { PatternRecord } from './repository'
import { isTauri } from './repository'

function sanitizeFileStem(input: string): string {
  const raw = (input ?? '').trim()
  if (!raw) return 'pattern'
  // Keep filename friendly across Windows/macOS/Linux.
  const invalid = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*'])
  let out = ''
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0
    if (code < 32 || invalid.has(ch)) out += '_'
    else out += ch
  }
  out = out.replace(/\s+/g, ' ').trim()
  return (out.slice(0, 80) || 'pattern')
}

export async function defaultProjectPathForRecord(opts: {
  workspaceDir: string | null | undefined
  record: Pick<PatternRecord, 'id' | 'name' | 'type'>
}): Promise<string | null> {
  const ws = (opts.workspaceDir ?? '').trim()
  if (!ws) return null
  if (!isTauri()) return null

  const stem = sanitizeFileStem(opts.record.name || opts.record.id)
  const filename = `${stem}__${opts.record.id}.patternsoft.json`
  const subdir = opts.record.type === 'visual'
    ? 'visual'
    : opts.record.type === 'parametric'
      ? 'parametric'
      : 'formula'

  const pathMod = await import('@tauri-apps/api/path')
  // Store under a stable PatternSoft root so users can sync the folder as-is.
  return await pathMod.join(ws, 'PatternSoft', 'projects', subdir, filename)
}

