import { t as tr, tName } from '../i18n'
export interface TemplateManifestEntry {
  id: string
  name: string
  category: string
  filename?: string
  sizes?: string[]
  files?: Record<string, string>
  basePath?: string
}

interface TemplateManifestFile {
  version: number
  templates: TemplateManifestEntry[]
}

function templateUrl(path: string): string {
  const base = new URL(import.meta.env.BASE_URL || '/', window.location.href)
  return new URL(path.replace(/^\//, ''), base).toString()
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ != null
}

async function tauriInvoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const mod = await import('@tauri-apps/api/core')
  return await mod.invoke<T>(cmd, args)
}

function normalizeLocation(loc: string): string {
  return loc.trim().replace(/\/+$/, '')
}

function locationKey(loc: string): string {
  const n = normalizeLocation(loc)
  if (n === 'templates' || n === '/templates') return 'builtin'
  return n
    .replace(/^https?:\/\//, '')
    .replace(/^file:/, 'file')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .slice(0, 24)
    .toLowerCase() || 'custom'
}

function namespacedId(loc: string, id: string): string {
  const key = locationKey(loc)
  if (key === 'builtin') return id
  return `${key}::${id}`
}

async function loadManifestFromWebLocation(loc: string): Promise<TemplateManifestEntry[]> {
  const base = normalizeLocation(loc) || 'templates'
  const res = await fetch(templateUrl(`${base}/manifest.json`), { cache: 'no-cache' })
  if (!res.ok) throw new Error(`Failed to load template manifest from "${base}" (${res.status})`)
  const json = (await res.json()) as TemplateManifestFile
  const list = Array.isArray(json.templates) ? json.templates : []
  return list.map((t) => ({
    ...t,
    name: tName(t.name),
    id: namespacedId(base, t.id),
    basePath: base,
  }))
}

function stripFilePrefix(loc: string): string {
  return loc.replace(/^file:/, '')
}

function titleCaseFromFilename(filename: string): string {
  const stem = filename.replace(/\.svg$/i, '')
  const words = stem
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
  return words.map((w) => w.slice(0, 1).toUpperCase() + w.slice(1)).join(' ')
}

async function loadTemplatesFromLocalDir(loc: string): Promise<TemplateManifestEntry[]> {
  if (!isTauri()) throw new Error(tr('Local template folders require the desktop app (Tauri).'))
  const dir = stripFilePrefix(normalizeLocation(loc))
  const list: TemplateManifestEntry[] = []

  let manifest: TemplateManifestEntry[] = []
  try {
    const raw = await tauriInvoke<string>('ps_read_template_text_file', { dir, filename: 'manifest.json' })
    const parsed = JSON.parse(raw) as TemplateManifestFile
    manifest = Array.isArray(parsed.templates) ? parsed.templates : []
  } catch {
    manifest = []
  }

  const svgs = await tauriInvoke<string[]>('ps_list_template_svgs', { dir })
  const referenced = new Set<string>()
  for (const t of manifest) {
    if (t.filename) referenced.add(t.filename)
    if (t.files) Object.values(t.files).forEach((f) => referenced.add(f))
  }

  for (const t of manifest) {
    list.push({
      ...t,
      id: namespacedId(loc, t.id),
      basePath: loc,
    })
  }

  for (const filename of svgs) {
    if (referenced.has(filename)) continue
    const stem = filename.replace(/\.svg$/i, '')
    list.push({
      id: namespacedId(loc, `file-${stem}`),
      name: titleCaseFromFilename(filename),
      category: 'Custom',
      filename,
      basePath: loc,
    })
  }

  return list
}

export async function getTemplateManifest(templateLocations?: string[]): Promise<TemplateManifestEntry[]> {
  const locations = (templateLocations?.length ? templateLocations : ['templates']).map(normalizeLocation).filter(Boolean)
  const out: TemplateManifestEntry[] = []
  const errors: string[] = []

  for (const loc of locations) {
    try {
      if (loc.startsWith('file:')) {
        out.push(...await loadTemplatesFromLocalDir(loc))
      } else {
        out.push(...await loadManifestFromWebLocation(loc))
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : tr('Unknown error')
      errors.push(msg)
    }
  }

  if (out.length) return out
  throw new Error(errors[0] ?? 'No templates found')
}

export async function loadTemplateSvg(template: TemplateManifestEntry, size?: string): Promise<string> {
  const filename = size ? template.files?.[size] : undefined
  const chosen = filename ?? template.filename
  if (!chosen) throw new Error(tr('Template has no filename'))
  const base = normalizeLocation(template.basePath ?? 'templates')
  if (base.startsWith('file:')) {
    if (!isTauri()) throw new Error(tr('Local template folders require the desktop app (Tauri).'))
    const dir = stripFilePrefix(base)
    return await tauriInvoke<string>('ps_read_template_text_file', { dir, filename: chosen })
  }
  const res = await fetch(templateUrl(`${base}/${chosen}`), { cache: 'no-cache' })
  if (!res.ok) throw new Error(`Failed to load template SVG (${res.status})`)
  return await res.text()
}

