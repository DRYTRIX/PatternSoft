/**
 * Installing an update from inside the desktop app (src-tauri/src/self_update.rs).
 *
 * Only release builds that carry an update key can do this, and only copies the installer can
 * replace (not the portable Windows exe). Everything else keeps the "download it yourself"
 * button of the update dialog. The download is checked against the key built into the app
 * before anything runs.
 */
import { useSyncExternalStore } from 'react'
import { t } from '../i18n'

export interface SelfUpdateTransport {
  supported: () => Promise<boolean>
  /** Resolves once installed; reports bytes while downloading. */
  install: (version: string, onProgress: (downloaded: number, total: number) => void) => Promise<void>
  restart: () => Promise<void>
}

export type InstallPhase = 'idle' | 'downloading' | 'installing' | 'restarting' | 'error'

export interface SelfUpdateState {
  /** null until asked. */
  supported: boolean | null
  phase: InstallPhase
  downloaded: number
  total: number
  error: string | null
}

function isDesktop(): boolean {
  return typeof window !== 'undefined' && (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ != null
}

export const defaultSelfUpdateTransport: SelfUpdateTransport = {
  supported: async () => {
    if (!isDesktop()) return false
    const { invoke } = await import('@tauri-apps/api/core')
    const r = await invoke<{ supported: boolean }>('ps_self_update_support')
    return r.supported === true
  },
  install: async (version, onProgress) => {
    const { invoke } = await import('@tauri-apps/api/core')
    const { listen } = await import('@tauri-apps/api/event')
    const unlisten = await listen<{ downloaded: number; total: number }>('ps-update-progress', (e) => {
      onProgress(e.payload.downloaded, e.payload.total)
    })
    try {
      await invoke('ps_self_update_install', { version })
    } finally {
      unlisten()
    }
  },
  restart: async () => {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('ps_self_update_restart')
  },
}

const initial: SelfUpdateState = { supported: null, phase: 'idle', downloaded: 0, total: 0, error: null }
let state: SelfUpdateState = initial
const listeners = new Set<() => void>()

function setState(patch: Partial<SelfUpdateState>): void {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function getSelfUpdateState(): SelfUpdateState {
  return state
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useSelfUpdateState(): SelfUpdateState {
  return useSyncExternalStore(subscribe, getSelfUpdateState, getSelfUpdateState)
}

/** Resets the store (tests). */
export function resetSelfUpdateStore(): void {
  state = initial
  listeners.forEach((l) => l())
}

/** Asks once whether this copy can update itself. */
export async function loadSelfUpdateSupport(transport: SelfUpdateTransport = defaultSelfUpdateTransport): Promise<boolean> {
  if (state.supported !== null) return state.supported
  let supported: boolean
  try {
    supported = await transport.supported()
  } catch {
    supported = false
  }
  setState({ supported })
  return supported
}

/** Downloads, installs and restarts. On Windows the installer closes the app itself. */
export async function installUpdate(version: string, transport: SelfUpdateTransport = defaultSelfUpdateTransport): Promise<void> {
  if (state.phase === 'downloading' || state.phase === 'installing' || state.phase === 'restarting') return
  setState({ phase: 'downloading', downloaded: 0, total: 0, error: null })
  try {
    await transport.install(version, (downloaded, total) => {
      setState({ downloaded, total, phase: total > 0 && downloaded >= total ? 'installing' : 'downloading' })
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    setState({ phase: 'error', error: message || t("Couldn't install the update.") })
    return
  }
  setState({ phase: 'restarting' })
  try {
    await transport.restart()
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    setState({ phase: 'error', error: t('The update is installed. Restart PatternSoft to use it. ({0})', message) })
  }
}
