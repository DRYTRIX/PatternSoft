import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { pwa } from './vite-pwa'

const host = process.env.TAURI_DEV_HOST
const webDemo = process.env.VITE_WEB_DEMO === '1'

// The browser demo on GitHub Pages is a second address for the PatternSoft name. Point search
// engines at the product site so the demo doesn't compete with it in results.
const demoHead: Plugin = {
  name: 'patternsoft-demo-head',
  transformIndexHtml: (html) =>
    html
      .replace('<title>PatternSoft</title>', '<title>PatternSoft web demo · DryTrix</title>')
      .replace('</head>', '  <link rel="canonical" href="https://patternsoft.drytrix.com/" />\n  </head>'),
}

const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8')) as { version: string }

// https://vite.dev/config/
export default defineConfig({
  // '/' for the desktop app; the browser demo on GitHub Pages is built with
  // PATTERNSOFT_BASE=/PatternSoft/ (see .github/workflows/pages.yml).
  base: process.env.PATTERNSOFT_BASE ?? '/',
  plugins: [tailwindcss(), react(), ...(webDemo ? [demoHead, pwa()] : [])],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    host: host ?? false,
    hmr: host
      ? { protocol: 'ws', host, port: 1421 }
      : undefined,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    target: process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome105' : 'safari13',
    minify: !process.env.TAURI_ENV_DEBUG,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    rolldownOptions: {
      output: {
        // React on its own: it never changes between our releases, and the app's own start-up
        // code stays a smaller chunk.
        codeSplitting: {
          groups: [{ name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
        },
      },
    },
    // three.js and the 3D view are ~620 kB together; they only load when the 3D view opens.
    chunkSizeWarningLimit: 650,
  },
})
