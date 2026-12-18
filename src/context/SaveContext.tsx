import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PatternRecord } from '../services/repository'
import { isTauri, writeProjectFile } from '../services/repository'
import { useAppLayout } from './AppLayoutContext'
import { useStatusBarActions } from './StatusBarContext'
import { useSettings } from './SettingsContext'
import { t } from '../i18n'

export interface SaveResult {
  record?: PatternRecord
  message?: string
}

export type SaveHandler = () => Promise<SaveResult | void> | SaveResult | void

export interface RequestSaveOptions {
  /** Suppress the "Saved." toast — used by the autosave timer so it doesn't nag every tick. */
  silent?: boolean
}

interface SaveContextValue {
  saving: boolean
  dirty: boolean
  setDirty: (dirty: boolean) => void
  registerSaveHandler: (handler: SaveHandler | null) => void
  requestSave: (options?: RequestSaveOptions) => Promise<SaveResult | void>
  canSave: boolean
}

const AUTOSAVE_INTERVAL_MS = 60_000

const SaveContext = createContext<SaveContextValue | null>(null)

export function SaveProvider({ children }: { children: ReactNode }) {
  const { activeDocument, updateDocument, replaceDocument } = useAppLayout()
  const { setMessage } = useStatusBarActions()
  const { settings } = useSettings()
  const handlerRef = useRef<SaveHandler | null>(null)
  const [saving, setSaving] = useState(false)
  const [hasHandler, setHasHandler] = useState(false)
  const [dirty, setDirty] = useState(false)

  const prevActiveIdRef = useRef<string | null>(null)
  useEffect(() => {
    const id = activeDocument?.id ?? null
    if (id !== prevActiveIdRef.current) {
      prevActiveIdRef.current = id
      // A tab left with unsaved changes comes back still unsaved (see OpenDocument.dirty).
      setDirty(Boolean(activeDocument?.dirty))
    }
  }, [activeDocument?.id, activeDocument?.dirty])

  const registerSaveHandler = useCallback((handler: SaveHandler | null) => {
    handlerRef.current = handler
    setHasHandler(Boolean(handler))
  }, [])

  const canSave = hasHandler && activeDocument?.type !== 'repository'

  const requestSave = useCallback(async (options?: RequestSaveOptions): Promise<SaveResult | void> => {
    const handler = handlerRef.current
    if (!handler || saving) return
    setSaving(true)
    try {
      const result = await handler()
      const msg = (result as SaveResult | void)?.message
      const record = (result as SaveResult | void)?.record

      if (record) {
        const docExists = activeDocument?.id === record.id
        if (docExists) {
          updateDocument(record.id, { name: record.name, pattern: record, type: record.type, dirty: false })
        } else {
          const newDoc = { id: record.id, type: record.type, name: record.name, pattern: record }
          if (activeDocument?.id) replaceDocument(activeDocument.id, newDoc)
        }
        if (record.projectPath && isTauri()) {
          try {
            const projectJson = JSON.stringify({ version: 1 as const, record }, null, 2)
            await writeProjectFile(
              record.projectPath,
              projectJson
            )
            const ws = (settings.workspaceDir ?? '').trim()
            if (ws) {
              const pathMod = await import('@tauri-apps/api/path')
              const ts = new Date().toISOString().replace(/[:.]/g, '-')
              const historyPath = await pathMod.join(ws, 'PatternSoft', '.patternsoft', 'history', record.id, `${ts}.patternsoft.json`)
              await writeProjectFile(historyPath, projectJson)
            }
          } catch {
            setMessage(t('Saved to your patterns, but the project file could not be written.'), 3000)
            return (result as SaveResult | void) ?? undefined
          }
        }
      }

      if (!options?.silent) setMessage(msg ?? t('Saved.'), 2200)
      setDirty(false)
      return (result as SaveResult | void) ?? undefined
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Save failed'), 3000)
      return undefined
    } finally {
      setSaving(false)
    }
  }, [activeDocument?.id, replaceDocument, saving, setMessage, settings.workspaceDir, updateDocument])

  // Autosave: reuses the same save handler a manual Ctrl+S would call, silenced so it
  // doesn't nag on every tick. Only runs while there's something dirty to save.
  useEffect(() => {
    if (!dirty || !hasHandler) return
    const timer = window.setInterval(() => {
      void requestSave({ silent: true })
    }, AUTOSAVE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [dirty, hasHandler, requestSave])

  const value = useMemo<SaveContextValue>(() => ({
    saving,
    dirty,
    setDirty,
    registerSaveHandler,
    requestSave,
    canSave,
  }), [saving, dirty, setDirty, registerSaveHandler, requestSave, canSave])

  return <SaveContext.Provider value={value}>{children}</SaveContext.Provider>
}

export function useSave() {
  const ctx = useContext(SaveContext)
  if (!ctx) throw new Error('useSave must be used within SaveProvider')
  return ctx
}

