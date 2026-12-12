import { createContext, useContext, useState, useCallback, useEffect, useMemo, type ReactNode } from 'react'

export interface CommandItem {
  id: string
  label: string
  shortcut?: string
  keywords?: string[]
  /** One muted line under the name: what the command does. */
  hint?: string
  run: () => void
}

interface CommandPaletteContextValue {
  open: boolean
  setOpen: (open: boolean) => void
  registerCommands: (commands: CommandItem[]) => void
  commands: CommandItem[]
}

const CommandPaletteContext = createContext<CommandPaletteContextValue | null>(null)

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [commands, setCommands] = useState<CommandItem[]>([])

  const registerCommands = useCallback((next: CommandItem[]) => {
    setCommands(next)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toLowerCase().includes('mac')
      const mod = isMac ? e.metaKey : e.ctrlKey
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = useMemo(
    () => ({ open, setOpen, registerCommands, commands }),
    [open, registerCommands, commands]
  )

  return (
    <CommandPaletteContext.Provider value={value}>
      {children}
    </CommandPaletteContext.Provider>
  )
}

export function useCommandPalette() {
  const ctx = useContext(CommandPaletteContext)
  if (!ctx) return { open: false, setOpen: () => {}, registerCommands: () => {}, commands: [] }
  return ctx
}
