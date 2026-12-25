/// <reference types="vite/client" />

/** Injected at build time from package.json's version — see vite.config.ts. */
declare const __APP_VERSION__: string

interface ImportMetaEnv {
  /** '1' in the browser demo published to GitHub Pages. */
  readonly VITE_WEB_DEMO?: string
}
