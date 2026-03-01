import { createContext, useContext, useState, useCallback, useMemo, useRef, type ReactNode } from 'react'

export interface VisualStatus {
  x: number
  y: number
  zoom: number
  snap: boolean
  /** Current tool name for status bar (e.g. "Select", "Measure"). */
  toolName?: string
  /** Active measurement when measure tool is in use (e.g. "125 mm"). */
  activeMeasurement?: string
}

interface StatusBarState {
  visual: VisualStatus | null
  message: string | null
}

interface StatusBarContextValue {
  status: StatusBarState
  setVisualStatus: (s: VisualStatus | null) => void
  setMessage: (message: string | null, ttlMs?: number) => void
}

const StatusBarStateContext = createContext<StatusBarState | null>(null)
const StatusBarActionsContext = createContext<Pick<StatusBarContextValue, 'setVisualStatus' | 'setMessage'> | null>(null)

export function StatusBarProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<StatusBarState>({ visual: null, message: null })
  const messageTimerRef = useRef<number | null>(null)

  const setVisualStatus = useCallback((s: VisualStatus | null) => {
    setStatus((prev) => ({ ...prev, visual: s }))
  }, [])

  const setMessage = useCallback((message: string | null, ttlMs: number = 2500) => {
    if (messageTimerRef.current != null) {
      window.clearTimeout(messageTimerRef.current)
      messageTimerRef.current = null
    }
    setStatus((prev) => ({ ...prev, message }))
    if (message) {
      messageTimerRef.current = window.setTimeout(() => {
        setStatus((prev) => ({ ...prev, message: null }))
        messageTimerRef.current = null
      }, ttlMs)
    }
  }, [])

  const actions = useMemo(() => ({ setVisualStatus, setMessage }), [setMessage, setVisualStatus])

  return (
    <StatusBarActionsContext.Provider value={actions}>
      <StatusBarStateContext.Provider value={status}>{children}</StatusBarStateContext.Provider>
    </StatusBarActionsContext.Provider>
  )
}

export function useStatusBarState() {
  const ctx = useContext(StatusBarStateContext)
  if (!ctx) throw new Error('useStatusBarState must be used within StatusBarProvider')
  return ctx
}

export function useStatusBarActions() {
  const ctx = useContext(StatusBarActionsContext)
  if (!ctx) throw new Error('useStatusBarActions must be used within StatusBarProvider')
  return ctx
}

export function useStatusBar() {
  const status = useStatusBarState()
  const actions = useStatusBarActions()
  return { status, ...actions }
}
