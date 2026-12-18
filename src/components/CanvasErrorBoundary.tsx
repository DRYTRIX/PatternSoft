import { Component, type ErrorInfo, type ReactNode } from 'react'
import { t } from '../i18n'

interface Props {
  children: ReactNode
  fallbackTitle?: string
  onRetry?: () => void
}

interface State {
  hasError: boolean
  error: Error | null
}

/**
 * Error boundary for the canvas/visual editor. Catches runtime errors so the rest of the app stays usable.
 */
export class CanvasErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Canvas error:', error, info.componentStack)
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, error: null })
    this.props.onRetry?.()
  }

  render(): ReactNode {
    if (this.state.hasError && this.state.error) {
      return (
        <div
          className="flex flex-col items-center justify-center gap-4 p-8 flex-1 min-h-0 panel-chrome"
          style={{ background: 'var(--color-panel)' }}
        >
          <h3 className="text-panel-title">
            {this.props.fallbackTitle ?? t('Something went wrong in the canvas')}
          </h3>
          <p className="text-small max-w-md text-center" style={{ color: 'var(--color-text-muted)' }}>
            {this.state.error.message}
          </p>
          <button
            type="button"
            className="btn-primary px-4 py-2 text-small"
            onClick={this.handleRetry}
          >
            {t('Try again')}
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
