import type { PatternRecord } from './repository'
import { isTauri } from './repository'
import { safeFileStem } from '../utils/fileName'

export async function defaultProjectPathForRecord(opts: {
  workspaceDir: string | null | undefined
  record: Pick<PatternRecord, 'id' | 'name' | 'type'>
}): Promise<string | null> {
  const ws = (opts.workspaceDir ?? '').trim()
  if (!ws) return null
  if (!isTauri()) return null

  const stem = safeFileStem(opts.record.name || opts.record.id)
  const filename = `${stem}__${opts.record.id}.patternsoft.json`
  const subdir = opts.record.type === 'visual' ? 'visual' : 'formula'

  const pathMod = await import('@tauri-apps/api/path')
  // Store under a stable PatternSoft root so users can sync the folder as-is.
  return await pathMod.join(ws, 'PatternSoft', 'projects', subdir, filename)
}

