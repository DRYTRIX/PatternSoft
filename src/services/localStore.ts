/**
 * Generic local-first `(id, updatedAt, json)` record store: Tauri+SQLite when
 * available, IndexedDB in the browser, localStorage as a last resort. This is the
 * same three-tier pattern `services/repository.ts` uses for patterns, factored out
 * so other standalone record types (measurement sets, block libraries, grade-rule
 * libraries, version history, ...) don't each re-implement it.
 *
 * The Rust side of a given store is a set of `#[tauri::command]`s built on
 * `src-tauri/src/kv_store.rs`'s generic table helpers — see `ps_measurements_*`
 * there for the first consumer.
 */

export interface LocalStoreRecord {
  id: string
  createdAt: string
  updatedAt: string
}

export interface LocalStoreConfig {
  /** IndexedDB database name (browser fallback). */
  idbDbName: string
  idbStoreName: string
  /** localStorage key (last-resort fallback). */
  lsKey: string
  /** Tauri command names, mirroring `kv_store.rs`'s `ps_<name>_{list,get,put,delete}`. */
  tauriListCmd: string
  tauriGetCmd: string
  tauriPutCmd: string
  tauriDeleteCmd: string
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ != null
}

async function tauriInvoke<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  const mod = await import('@tauri-apps/api/core')
  return await mod.invoke<T>(cmd, args)
}

function hasIdb(): boolean {
  return typeof indexedDB !== 'undefined'
}

export interface LocalStore<T extends LocalStoreRecord> {
  list(): Promise<T[]>
  get(id: string): Promise<T | null>
  add(record: T): Promise<void>
  update(id: string, updates: Partial<T>): Promise<void>
  remove(id: string): Promise<void>
}

export function createLocalStore<T extends LocalStoreRecord>(config: LocalStoreConfig): LocalStore<T> {
  const { idbDbName, idbStoreName, lsKey, tauriListCmd, tauriGetCmd, tauriPutCmd, tauriDeleteCmd } = config

  function lsReadAll(): T[] {
    try {
      const raw = localStorage.getItem(lsKey)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? (parsed as T[]) : []
    } catch {
      return []
    }
  }

  function lsWriteAll(list: T[]) {
    localStorage.setItem(lsKey, JSON.stringify(list))
  }

  function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (!hasIdb()) {
        reject(new Error('IndexedDB is unavailable in this environment.'))
        return
      }
      const req = indexedDB.open(idbDbName, 1)
      req.onerror = () => reject(req.error)
      req.onsuccess = () => resolve(req.result)
      req.onupgradeneeded = (e) => {
        const db = (e.target as IDBOpenDBRequest).result
        if (!db.objectStoreNames.contains(idbStoreName)) {
          db.createObjectStore(idbStoreName, { keyPath: 'id' })
        }
      }
    })
  }

  async function list(): Promise<T[]> {
    if (isTauri()) {
      // Not caught-and-falls-back-to-browser-storage on purpose — see repository.ts's
      // listPatterns() for why: isTauri() true means a real DB failure here is a genuine
      // backend problem, not a signal to silently check a different, likely-empty store.
      const rows = await tauriInvoke<string[]>(tauriListCmd, {})
      return (rows ?? [])
        .map((s) => {
          try {
            return JSON.parse(s) as T
          } catch {
            return null
          }
        })
        .filter((x): x is T => Boolean(x && typeof x.id === 'string'))
    }
    if (!hasIdb()) return lsReadAll().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    const db = await openDb()
    return new Promise((resolve, reject) => {
      const t = db.transaction(idbStoreName, 'readonly')
      const req = t.objectStore(idbStoreName).getAll()
      req.onsuccess = () => resolve(req.result ?? [])
      req.onerror = () => reject(req.error)
      t.oncomplete = () => db.close()
    })
  }

  async function get(id: string): Promise<T | null> {
    if (isTauri()) {
      const row = await tauriInvoke<string | null>(tauriGetCmd, { id })
      return row ? (JSON.parse(row) as T) : null
    }
    if (!hasIdb()) return lsReadAll().find((r) => r.id === id) ?? null
    const db = await openDb()
    return new Promise((resolve, reject) => {
      const t = db.transaction(idbStoreName, 'readonly')
      const req = t.objectStore(idbStoreName).get(id)
      req.onsuccess = () => resolve(req.result ?? null)
      req.onerror = () => reject(req.error)
      t.oncomplete = () => db.close()
    })
  }

  async function put(entry: T): Promise<void> {
    if (isTauri()) {
      await tauriInvoke<void>(tauriPutCmd, { recordJson: JSON.stringify(entry) })
      return
    }
    if (!hasIdb()) {
      const all = lsReadAll()
      const idx = all.findIndex((r) => r.id === entry.id)
      const next = idx >= 0 ? all.map((r, i) => (i === idx ? entry : r)) : [entry, ...all]
      lsWriteAll(next)
      return
    }
    const db = await openDb()
    return new Promise((resolve, reject) => {
      const t = db.transaction(idbStoreName, 'readwrite')
      const req = t.objectStore(idbStoreName).put(entry)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
      t.oncomplete = () => db.close()
    })
  }

  async function add(record: T): Promise<void> {
    const now = new Date().toISOString()
    const entry: T = { ...record, createdAt: record.createdAt ?? now, updatedAt: now }
    const existing = await get(entry.id)
    if (existing) throw new Error(`Record already exists: ${entry.id}`)
    await put(entry)
  }

  async function update(id: string, updates: Partial<T>): Promise<void> {
    const existing = await get(id)
    if (!existing) throw new Error(`Record not found: ${id}`)
    const updated: T = { ...existing, ...updates, id: existing.id, updatedAt: new Date().toISOString() }
    await put(updated)
  }

  async function remove(id: string): Promise<void> {
    if (isTauri()) {
      await tauriInvoke<void>(tauriDeleteCmd, { id })
      return
    }
    if (!hasIdb()) {
      lsWriteAll(lsReadAll().filter((r) => r.id !== id))
      return
    }
    const db = await openDb()
    return new Promise((resolve, reject) => {
      const t = db.transaction(idbStoreName, 'readwrite')
      const req = t.objectStore(idbStoreName).delete(id)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
      t.oncomplete = () => db.close()
    })
  }

  return { list, get, add, update, remove }
}
