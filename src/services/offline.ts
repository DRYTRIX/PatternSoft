/**
 * The browser demo as an installable app that also works offline (see vite-pwa.ts).
 *
 * - `registerOffline()` registers the service worker that keeps a copy of the app in the
 *   browser. Only the web demo build has one; the desktop app and development don't.
 * - `useInstallPrompt()` gives the browser's own "Install app" prompt (Chrome, Edge, Android),
 *   which the demo banner offers as a button. Safari has no such prompt: people add the demo with
 *   Share → Add to Home Screen / Add to Dock.
 */
import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function registerOffline(): void {
  if (import.meta.env.VITE_WEB_DEMO !== '1' || import.meta.env.DEV) return
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  if ((window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ != null) return
  const register = () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Without it the demo still works, just not offline.
    })
  }
  // The app starts after the language loads, often after the page's load event.
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}

/** The pending install prompt, or null when the browser doesn't offer one (or it's installed). */
export function useInstallPrompt(): { canInstall: boolean; install: () => Promise<void> } {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null)
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvent(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => setEvent(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  return {
    canInstall: event != null,
    install: async () => {
      if (!event) return
      await event.prompt()
      await event.userChoice.catch(() => undefined)
      setEvent(null)
    },
  }
}
