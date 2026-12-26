/**
 * Makes the browser demo an installable web app that works offline (VITE_WEB_DEMO=1 builds only).
 *
 * - Links `manifest.webmanifest` (name, icons in public/pwa/, standalone window) and the iOS
 *   home-screen icon from index.html.
 * - Writes `sw.js` after the build: a service worker that stores every file of the build on
 *   install, so the whole app (templates, fabrics, the PDF worker and the 3D view included) opens
 *   without a connection. Its cache name changes with the files, so each deploy replaces the old
 *   copy; `src/services/offline.ts` registers it.
 *
 * Fetching: the hashed files in assets/ never change, so they come from the cache first. Every
 * other file (index.html, fabrics.json, templates) is asked from the network first, and the
 * stored copy is used only when offline, so a deploy shows up on the next visit.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'

const NAME = 'PatternSoft'
const THEME = '#0C9C90'
const BACKGROUND = '#F2EFE8'

/** `base` is the URL path the demo is served from, e.g. /PatternSoft/. */
export function manifest(base: string): Record<string, unknown> {
  return {
    name: `${NAME} – sewing pattern design`,
    short_name: NAME,
    description: 'Draft sewing patterns to your measurements, grade them, lay them out and print them at home.',
    // An id is resolved against the origin, not the manifest: give the full path so the demo
    // isn't mistaken for another app on the same github.io origin.
    id: base,
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: BACKGROUND,
    theme_color: THEME,
    categories: ['design', 'productivity', 'utilities'],
    icons: [
      { src: 'pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'pwa/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

function listFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...listFiles(p))
    else out.push(p)
  }
  return out
}

/** The service worker for a build whose files (relative to the base, `/` separated) are `files`. */
export function serviceWorker(files: string[], version: string): string {
  // index.html is stored as the base URL itself ("./"), which is what the app is opened at.
  const urls = files.filter((f) => f !== 'sw.js').map((f) => (f === 'index.html' ? './' : f))
  return `// PatternSoft web demo: offline copy of the app. Written by vite-pwa.ts; do not edit.
const CACHE = 'patternsoft-${version}'
const FILES = ${JSON.stringify(urls)}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('patternsoft-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  const scope = new URL(self.registration.scope)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  if (url.pathname.startsWith(scope.pathname + 'assets/')) {
    // Hashed file names: the content never changes.
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)))
    return
  }
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone()
          const key = req.mode === 'navigate' ? './' : req
          caches.open(CACHE).then((c) => c.put(key, copy))
        }
        return res
      })
      .catch(() =>
        caches
          .match(req, { ignoreSearch: true })
          .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./') : undefined))
          .then((hit) => hit || Response.error()),
      ),
  )
})
`
}

export function pwa(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'patternsoft-pwa',
    apply: 'build',
    configResolved(c) {
      config = c
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace(
          '</head>',
          [
            `  <link rel="manifest" href="${config.base}manifest.webmanifest" />`,
            `  <meta name="theme-color" content="${THEME}" />`,
            `  <link rel="apple-touch-icon" href="${config.base}pwa/apple-touch-icon.png" />`,
            '  </head>',
          ].join('\n'),
        ),
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest(config.base), null, 2) + '\n' })
    },
    closeBundle() {
      const outDir = resolve(config.root, config.build.outDir)
      const files = listFiles(outDir)
        .map((p) => relative(outDir, p).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)))
      writeFileSync(join(outDir, 'sw.js'), serviceWorker(files, hash.digest('hex').slice(0, 12)))
    },
  }
}
