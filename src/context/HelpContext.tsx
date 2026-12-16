import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { HelpContent, type HelpTab } from '../components/HelpContent'
import { DialogShell } from '../components/DialogShell'
import { t } from '../i18n'

export type { HelpTab }

interface HelpContextValue {
  openHelp: (tab?: HelpTab) => void
  helpOpen: boolean
  setHelpOpen: (open: boolean) => void
  helpInitialTab: HelpTab | undefined
  setHelpInitialTab: (tab: HelpTab | undefined) => void
  onStartTutorial: () => void
  setOnStartTutorial: (fn: () => void) => void
}

const HelpContext = createContext<HelpContextValue | null>(null)

export function HelpProvider({ children }: { children: ReactNode }) {
  const [helpOpen, setHelpOpen] = useState(false)
  const [helpInitialTab, setHelpInitialTab] = useState<HelpTab | undefined>(undefined)
  const tutorialRef = useRef<() => void>(() => {})

  const openHelp = useCallback((tab?: HelpTab) => {
    setHelpInitialTab(tab)
    setHelpOpen(true)
  }, [])

  const onStartTutorial = useCallback(() => {
    setHelpOpen(false)
    tutorialRef.current()
  }, [])

  const setOnStartTutorial = useCallback((fn: () => void) => {
    tutorialRef.current = fn
  }, [])

  const value: HelpContextValue = {
    openHelp,
    helpOpen,
    setHelpOpen,
    helpInitialTab,
    setHelpInitialTab,
    onStartTutorial,
    setOnStartTutorial,
  }

  return (
    <HelpContext.Provider value={value}>
      {children}
      {helpOpen && (
        <DialogShell
          open={true}
          onClose={() => setHelpOpen(false)}
          header={t('Help')}
          maxWidth="max-w-2xl"
          blurBackdrop={true}
        >
          <p className="text-small mb-3" style={{ color: 'var(--color-text-muted)' }}>
            {t('Press')}{' '}<span className="font-mono">?</span>{' '}{t('to open this help.')}
          </p>
          <div className="min-h-0 overflow-auto" style={{ maxHeight: '70vh' }}>
            <HelpContent initialTab={helpInitialTab} onStartTutorial={onStartTutorial} />
          </div>
        </DialogShell>
      )}
    </HelpContext.Provider>
  )
}

export function useHelp() {
  const ctx = useContext(HelpContext)
  if (!ctx) throw new Error('useHelp must be used within HelpProvider')
  return ctx
}
