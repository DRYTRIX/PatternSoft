import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { AppLayoutProvider } from './context/AppLayoutContext'
import { StatusBarProvider } from './context/StatusBarContext'
import { UndoRedoProvider } from './context/UndoRedoContext'
import { LayoutUndoProvider } from './context/LayoutUndoContext'
import { SaveProvider } from './context/SaveContext'
import { SettingsProvider } from './context/SettingsContext'
import { VisualSelectionProvider } from './context/VisualSelectionContext'
import { HelpProvider } from './context/HelpContext'
import { CommandPaletteProvider } from './context/CommandPaletteContext'
import App from './App'
import { registerOffline } from './services/offline'
import './index.css'

registerOffline()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <AppLayoutProvider>
        <SettingsProvider>
          <StatusBarProvider>
            <UndoRedoProvider>
              <LayoutUndoProvider>
              <SaveProvider>
                <VisualSelectionProvider>
                  <HelpProvider>
                    <CommandPaletteProvider>
                      <App />
                    </CommandPaletteProvider>
                  </HelpProvider>
                </VisualSelectionProvider>
              </SaveProvider>
              </LayoutUndoProvider>
            </UndoRedoProvider>
          </StatusBarProvider>
        </SettingsProvider>
      </AppLayoutProvider>
    </AppErrorBoundary>
  </StrictMode>,
)
