import { Component, type ErrorInfo, type ReactNode } from 'react'
import { logClientError } from '../services/clientLog'
import { t } from '../i18n'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

/**
 * Top-level error boundary — a throw anywhere in the tree (Inspector, a dialog, a view that
 * isn't wrapped in its own boundary) would otherwise unmount the whole app to a blank page.
 * This is deliberately generic and app-wide, unlike CanvasErrorBoundary which only covers the
 * canvas pane inside VisualView.
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    void logClientError(error.message, error.stack ?? info.componentStack ?? undefined)
  }

  handleReload = (): void => {
    window.location.reload()
  }

  render(): ReactNode {
    if (this.state.hasError && this.state.error) {
      return (
        <div
          className="flex flex-col items-center justify-center gap-4 h-screen p-8"
          style={{ background: 'var(--color-app-bg)', color: 'var(--color-text)' }}
          role="alert"
        >
          <h1 className="text-window-title">{t('Something went wrong')}</h1>
          <p className="text-small max-w-md text-center" style={{ color: 'var(--color-text-muted)' }}>
            {t("PatternSoft hit an unexpected error and can't continue safely. Your last saved work is not affected — reload to try again.")}
          </p>
          <p className="text-xs font-mono max-w-md text-center break-words" style={{ color: 'var(--color-text-muted)' }}>
            {this.state.error.message}
          </p>
          <button type="button" className="btn-primary px-4 py-2 text-small" onClick={this.handleReload}>
            {t('Reload')}
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
