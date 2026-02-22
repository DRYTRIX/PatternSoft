const DB_NAME = 'patternsoft-repo'
const DB_VERSION = 1
const STORE = 'patterns'
const LS_KEY = 'patternsoft-repo:patterns:v1'

function hasIdb(): boolean {
  return typeof indexedDB !== 'undefined'
}

export function isTauri(): boolean {
  return typeof window !== 'undefined' && (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ != null
}

export async function writeProjectFile(path: string, content: string): Promise<void> {
  if (!isTauri()) throw new Error('writeProjectFile is only available in Tauri')
  await tauriInvoke<void>('ps_write_project_file', { path, content })
}

export async function readProjectFile(path: string): Promise<string> {
  if (!isTauri()) throw new Error('readProjectFile is only available in Tauri')
  return await tauriInvoke<string>('ps_read_project_file', { path })
}

export async function listDirFiles(dir: string): Promise<string[]> {
  if (!isTauri()) throw new Error('listDirFiles is only available in Tauri')
  return await tauriInvoke<string[]>('ps_list_dir_files', { dir })
}

async function tauriInvoke<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  const mod = await import('@tauri-apps/api/core')
  return await mod.invoke<T>(cmd, args)
}

function lsReadAll(): PatternRecord[] {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PatternRecord[]) : []
  } catch {
    return []
  }
}

function lsWriteAll(list: PatternRecord[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(list))
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIdb()) {
      reject(new Error('IndexedDB is unavailable in this environment.'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' })
        store.createIndex('type', 'type', { unique: false })
        store.createIndex('updatedAt', 'updatedAt', { unique: false })
        store.createIndex('tags', 'tags', { unique: false, multiEntry: true })
      }
    }
  })
}

export interface PatternRecord {
  id: string
  type: 'parametric' | 'visual' | 'formula'
  name: string
  description: string
  notes?: string
  tags: string[]
  folderPath?: string
  sizes: string[]
  thumbnailPath: string | null
  projectPath: string | null
  createdAt: string
  updatedAt: string
  parametric?: unknown
  visual?: unknown
  formula?: unknown
}

export async function listPatterns(): Promise<PatternRecord[]> {
  if (isTauri()) {
    try {
      const rows = await tauriInvoke<string[]>('ps_repo_list_patterns', {})
      const parsed = (rows ?? [])
        .map((s) => {
          try { return JSON.parse(s) as PatternRecord } catch { return null }
        })
        .filter((x): x is PatternRecord => Boolean(x && typeof x.id === 'string'))
      if (parsed.length) return parsed

      // One-time migration fallback: if SQLite is empty, seed from IndexedDB/localStorage.
      const fallback = !hasIdb()
        ? lsReadAll().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : await (async () => {
            const db = await openDb()
            return await new Promise<PatternRecord[]>((resolve, reject) => {
              const t = db.transaction(STORE, 'readonly')
              const req = t.objectStore(STORE).getAll()
              req.onsuccess = () => resolve(req.result ?? [])
              req.onerror = () => reject(req.error)
              t.oncomplete = () => db.close()
            })
          })()

      for (const r of fallback) {
        try {
          await tauriInvoke<void>('ps_repo_put_pattern', { recordJson: JSON.stringify(r) })
        } catch {
          // ignore individual migration failures
        }
      }
      return fallback
    } catch {
      // If the Tauri command isn't available, fall back to browser storage.
    }
  }
  if (!hasIdb()) return lsReadAll().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, 'readonly')
    const req = t.objectStore(STORE).getAll()
    req.onsuccess = () => resolve(req.result ?? [])
    req.onerror = () => reject(req.error)
    t.oncomplete = () => db.close()
  })
}

export async function getPattern(id: string): Promise<PatternRecord | null> {
  if (isTauri()) {
    try {
      const row = await tauriInvoke<string | null>('ps_repo_get_pattern', { id })
      if (!row) return null
      return JSON.parse(row) as PatternRecord
    } catch {
      // fall back
    }
  }
  if (!hasIdb()) return lsReadAll().find((p) => p.id === id) ?? null
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, 'readonly')
    const req = t.objectStore(STORE).get(id)
    req.onsuccess = () => resolve(req.result ?? null)
    req.onerror = () => reject(req.error)
    t.oncomplete = () => db.close()
  })
}

export async function addPattern(record: PatternRecord): Promise<void> {
  const now = new Date().toISOString()
  const entry: PatternRecord = {
    ...record,
    createdAt: record.createdAt ?? now,
    updatedAt: now,
  }
  if (isTauri()) {
    const existing = await getPattern(entry.id)
    if (existing) throw new Error(`Pattern already exists: ${entry.id}`)
    await tauriInvoke<void>('ps_repo_put_pattern', { recordJson: JSON.stringify(entry) })
    return
  }
  if (!hasIdb()) {
    const all = lsReadAll()
    if (all.some((p) => p.id === entry.id)) throw new Error(`Pattern already exists: ${entry.id}`)
    lsWriteAll([entry, ...all])
    return
  }
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, 'readwrite')
    const req = t.objectStore(STORE).add(entry)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    t.oncomplete = () => db.close()
  })
}

export async function updatePattern(id: string, updates: Partial<PatternRecord>): Promise<void> {
  const existing = await getPattern(id)
  if (!existing) throw new Error(`Pattern not found: ${id}`)
  const updated: PatternRecord = {
    ...existing,
    ...updates,
    id: existing.id,
    updatedAt: new Date().toISOString(),
  }
  if (isTauri()) {
    await tauriInvoke<void>('ps_repo_put_pattern', { recordJson: JSON.stringify(updated) })
    return
  }
  if (!hasIdb()) {
    const all = lsReadAll()
    const idx = all.findIndex((p) => p.id === id)
    if (idx < 0) throw new Error(`Pattern not found: ${id}`)
    const next = [...all]
    next[idx] = updated
    lsWriteAll(next)
    return
  }
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, 'readwrite')
    const req = t.objectStore(STORE).put(updated)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    t.oncomplete = () => db.close()
  })
}

export async function removePattern(id: string): Promise<void> {
  if (isTauri()) {
    await tauriInvoke<void>('ps_repo_delete_pattern', { id })
    return
  }
  if (!hasIdb()) {
    const all = lsReadAll()
    lsWriteAll(all.filter((p) => p.id !== id))
    return
  }
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, 'readwrite')
    const req = t.objectStore(STORE).delete(id)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    t.oncomplete = () => db.close()
  })
}

export function searchPatterns(
  patterns: PatternRecord[],
  query: string
): PatternRecord[] {
  const q = query.trim().toLowerCase()
  if (!q) return patterns
  return patterns.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      (p.notes ?? '').toLowerCase().includes(q) ||
      (p.folderPath ?? '').toLowerCase().includes(q) ||
      p.tags.some((t) => t.toLowerCase().includes(q))
  )
}
