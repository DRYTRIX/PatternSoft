import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isLanguageSetting, type LanguageSetting } from '../i18n'

export type Units = 'mm' | 'cm' | 'in'
export type RepositorySort = 'updated' | 'name'
export type PaperSize = 'A4' | 'A3' | 'A1' | 'A0' | 'Letter' | 'Tabloid'

export interface AppSettings {
  version: 1
  theme: 'light' | 'dark' | 'dark-dim' | 'system'
  /** The app's language; 'system' follows the computer's. Takes effect when the window restarts. */
  language: LanguageSetting
  units: Units
  repositorySort: RepositorySort
  /** When true, show Formula draft, DXF/OBJ/EPS/PS in export, and other advanced options. */
  expertMode: boolean
  /** Optional workspace folder path (desktop). When set, project files can be stored here for sync/backup. */
  workspaceDir?: string | null
  templateLocations: string[]
  canvas: {
    defaultSnapToGrid: boolean
    gridSize: number
    showRulers: boolean
    /** Snap sensitivity multiplier (0.5 = less sensitive, 2 = more sensitive). */
    snapSensitivity: number
    /** A short tick when the pointer snaps to a point (off by default). */
    snapSound: boolean
  }
  /** Size of the whole interface in the desktop app (1 = 100 %); browsers have their own zoom. */
  uiScale: number
  /** High contrast mode for accessibility. */
  highContrast: boolean
  /** Anonymous install census (on by default; see src/services/census.ts and docs/privacy.md). */
  shareUsageStats: boolean
  /** The first-start notice about the census and update check has been shown and closed. Nothing is sent before. */
  privacyNoticeSeen: boolean
  /** Look for a newer PatternSoft once a day (see src/services/updates.ts). */
  checkForUpdates: boolean
  export: {
    paperSize: PaperSize
    scalePercent: number
  }
}

const STORAGE_KEY = 'patternsoft-settings:v1'

/** Countries that sew in inches and print on US Letter. */
function prefersImperial(): boolean {
  try {
    const lang = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || ''
    return /-(US|LR|MM)$/i.test(lang)
  } catch {
    return false
  }
}

const IMPERIAL = prefersImperial()

const DEFAULT_SETTINGS: AppSettings = {
  version: 1,
  theme: 'system',
  language: 'system',
  // Home sewists think in cm or inches (tape measures, pattern books), not mm.
  units: IMPERIAL ? 'in' : 'cm',
  repositorySort: 'updated',
  expertMode: false,
  workspaceDir: null,
  templateLocations: ['templates'],
  canvas: {
    defaultSnapToGrid: false,
    gridSize: 10,
    showRulers: true,
    snapSensitivity: 1,
    snapSound: false,
  },
  uiScale: 1,
  highContrast: false,
  shareUsageStats: true,
  privacyNoticeSeen: false,
  checkForUpdates: true,
  export: {
    paperSize: IMPERIAL ? 'Letter' : 'A4',
    scalePercent: 100,
  },
}

function clampInt(value: number, min: number, max: number): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return min
  return Math.max(min, Math.min(max, n))
}

/** Interface sizes offered in Settings → Appearance. */
export const UI_SCALES = [0.8, 0.9, 1, 1.1, 1.25, 1.5] as const

function clampUiScale(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_SETTINGS.uiScale
  return Math.max(UI_SCALES[0], Math.min(UI_SCALES[UI_SCALES.length - 1], n))
}

function parseSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_SETTINGS
  const r = raw as Partial<AppSettings>

  const theme = (r.theme === 'light' || r.theme === 'dark' || r.theme === 'dark-dim' || r.theme === 'system') ? r.theme : DEFAULT_SETTINGS.theme
  const language = isLanguageSetting(r.language) ? r.language : DEFAULT_SETTINGS.language
  const units = r.units === 'mm' || r.units === 'cm' || r.units === 'in' ? r.units : DEFAULT_SETTINGS.units
  const repositorySort = r.repositorySort === 'updated' || r.repositorySort === 'name' ? r.repositorySort : DEFAULT_SETTINGS.repositorySort
  const expertMode = typeof r.expertMode === 'boolean' ? r.expertMode : DEFAULT_SETTINGS.expertMode
  const workspaceDir =
    r.workspaceDir == null
      ? DEFAULT_SETTINGS.workspaceDir
      : typeof r.workspaceDir === 'string'
        ? (r.workspaceDir.trim() || null)
        : DEFAULT_SETTINGS.workspaceDir
  const templateLocationsRaw = Array.isArray(r.templateLocations) ? r.templateLocations : DEFAULT_SETTINGS.templateLocations
  const templateLocations = templateLocationsRaw
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean)
  const normalizedTemplateLocations = templateLocations.length ? templateLocations : DEFAULT_SETTINGS.templateLocations

  const canvasRaw = (r.canvas && typeof r.canvas === 'object') ? (r.canvas as Partial<AppSettings['canvas']>) : {}
  const defaultSnapToGrid = typeof canvasRaw.defaultSnapToGrid === 'boolean' ? canvasRaw.defaultSnapToGrid : DEFAULT_SETTINGS.canvas.defaultSnapToGrid
  const gridSize = clampInt(canvasRaw.gridSize ?? DEFAULT_SETTINGS.canvas.gridSize, 1, 200)
  const showRulers = typeof canvasRaw.showRulers === 'boolean' ? canvasRaw.showRulers : DEFAULT_SETTINGS.canvas.showRulers
  const snapSensitivity = Math.max(0.5, Math.min(2, Number(canvasRaw.snapSensitivity) || DEFAULT_SETTINGS.canvas.snapSensitivity))
  const snapSound = typeof canvasRaw.snapSound === 'boolean' ? canvasRaw.snapSound : DEFAULT_SETTINGS.canvas.snapSound
  const uiScale = clampUiScale(r.uiScale)
  const highContrast = typeof r.highContrast === 'boolean' ? r.highContrast : DEFAULT_SETTINGS.highContrast
  const shareUsageStats = typeof r.shareUsageStats === 'boolean' ? r.shareUsageStats : DEFAULT_SETTINGS.shareUsageStats
  const privacyNoticeSeen = typeof r.privacyNoticeSeen === 'boolean' ? r.privacyNoticeSeen : DEFAULT_SETTINGS.privacyNoticeSeen
  const checkForUpdates = typeof r.checkForUpdates === 'boolean' ? r.checkForUpdates : DEFAULT_SETTINGS.checkForUpdates

  const exportRaw = (r.export && typeof r.export === 'object') ? (r.export as Partial<AppSettings['export']>) : {}
  const paperSize =
    (['A4', 'A3', 'A1', 'A0', 'Letter', 'Tabloid'] as unknown[]).includes(exportRaw.paperSize)
      ? (exportRaw.paperSize as PaperSize)
      : DEFAULT_SETTINGS.export.paperSize
  // One decimal: a printer correction is often a fraction of a percent (101.5%).
  const rawScale = Number(exportRaw.scalePercent ?? DEFAULT_SETTINGS.export.scalePercent)
  const scalePercent = Number.isFinite(rawScale) ? Math.round(Math.min(500, Math.max(10, rawScale)) * 10) / 10 : DEFAULT_SETTINGS.export.scalePercent

  return {
    version: 1,
    theme,
    language,
    units,
    repositorySort,
    expertMode,
    workspaceDir,
    templateLocations: normalizedTemplateLocations,
    canvas: { defaultSnapToGrid, gridSize, showRulers, snapSensitivity, snapSound },
    uiScale,
    highContrast,
    shareUsageStats,
    privacyNoticeSeen,
    checkForUpdates,
    export: { paperSize, scalePercent },
  }
}

function loadSettingsFromStorage(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    return parseSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_SETTINGS
  }
}

function saveSettingsToStorage(settings: AppSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // ignore
  }
}

interface SettingsContextValue {
  settings: AppSettings
  setSettings: (next: AppSettings) => void
  updateSettings: (patch: Partial<AppSettings>) => void
  updateCanvasSettings: (patch: Partial<AppSettings['canvas']>) => void
  updateExportSettings: (patch: Partial<AppSettings['export']>) => void
  resetSettings: () => void
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettingsState] = useState<AppSettings>(() => loadSettingsFromStorage())

  useEffect(() => {
    saveSettingsToStorage(settings)
  }, [settings])

  const setSettings = useCallback((next: AppSettings) => {
    setSettingsState(parseSettings(next))
  }, [])

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettingsState((prev) => parseSettings({ ...prev, ...patch }))
  }, [])

  const updateCanvasSettings = useCallback((patch: Partial<AppSettings['canvas']>) => {
    setSettingsState((prev) => parseSettings({ ...prev, canvas: { ...prev.canvas, ...patch } }))
  }, [])

  const updateExportSettings = useCallback((patch: Partial<AppSettings['export']>) => {
    setSettingsState((prev) => parseSettings({ ...prev, export: { ...prev.export, ...patch } }))
  }, [])

  const resetSettings = useCallback(() => {
    setSettingsState(DEFAULT_SETTINGS)
  }, [])

  const value = useMemo<SettingsContextValue>(() => ({
    settings,
    setSettings,
    updateSettings,
    updateCanvasSettings,
    updateExportSettings,
    resetSettings,
  }), [settings, setSettings, updateSettings, updateCanvasSettings, updateExportSettings, resetSettings])

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}

