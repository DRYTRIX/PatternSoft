import { isTauri } from './repository'

/**
 * Best-effort error logging — never throws, never blocks the caller. Always logs to the
 * console; also persists to the Tauri-side log file (see src-tauri: ps_log_client_error)
 * when running as a desktop app, so a crash report has one place to look.
 */
export async function logClientError(message: string, stack?: string): Promise<void> {
  console.error(message, stack ?? '')
  if (!isTauri()) return
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('ps_log_client_error', { message, stack: stack ?? '' })
  } catch {
    // Logging must never itself throw or surface to the user.
  }
}
