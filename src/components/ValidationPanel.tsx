import type { ValidationResult } from '../services/validation'

interface ValidationPanelProps {
  result: ValidationResult | null
  onValidate?: () => void
  /** When set, show a button that runs validation (e.g. from parent). */
  showValidateButton?: boolean
}

export function ValidationPanel({ result, onValidate, showValidateButton = true }: ValidationPanelProps) {
  const errors = result?.issues.filter((i) => i.severity === 'error') ?? []
  const warnings = result?.issues.filter((i) => i.severity === 'warning') ?? []

  return (
    <div className="panel-chrome p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-small font-medium" style={{ color: 'var(--color-text)' }}>
          Validation
        </h4>
        {showValidateButton && onValidate && (
          <button type="button" className="btn-secondary px-2 py-1 text-small" onClick={onValidate}>
            Validate for Production
          </button>
        )}
      </div>
      {!result ? (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Run validation to check for errors and warnings.
        </p>
      ) : result.valid ? (
        <p className="text-xs" style={{ color: 'var(--color-success)' }}>
          No errors or warnings.
        </p>
      ) : (
        <ul className="space-y-1.5 text-small">
          {errors.map((issue) => (
            <li key={`${issue.pieceId ?? ''}-${issue.code}-${issue.message}`} className="flex items-start gap-2">
              <span className="shrink-0 font-medium" style={{ color: 'var(--color-error)' }}>Error:</span>
              <span>{issue.message}</span>
              {issue.pieceId && <span className="font-mono text-xs" style={{ color: 'var(--color-text-muted)' }}>{issue.pieceId.slice(0, 8)}…</span>}
            </li>
          ))}
          {warnings.map((issue) => (
            <li key={`${issue.pieceId ?? ''}-${issue.code}-${issue.message}`} className="flex items-start gap-2">
              <span className="shrink-0 font-medium" style={{ color: 'var(--color-warning)' }}>Warning:</span>
              <span>{issue.message}</span>
              {issue.pieceId && <span className="font-mono text-xs" style={{ color: 'var(--color-text-muted)' }}>{issue.pieceId.slice(0, 8)}…</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
