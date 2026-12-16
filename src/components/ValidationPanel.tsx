import type { ValidationResult, ValidationIssue } from '../services/validation'
import { t } from '../i18n'

interface ValidationPanelProps {
  result: ValidationResult | null
  onValidate?: () => void
  /** When set, show a button that runs validation (e.g. from parent). */
  showValidateButton?: boolean
  /** When set, issue rows are clickable and call this with the issue (jump to issue). */
  onJumpToIssue?: (issue: ValidationIssue) => void
}

export function ValidationPanel({ result, onValidate, showValidateButton = true, onJumpToIssue }: ValidationPanelProps) {
  const errors = result?.issues.filter((i) => i.severity === 'error') ?? []
  const warnings = result?.issues.filter((i) => i.severity === 'warning') ?? []

  const handleIssueClick = (issue: ValidationIssue) => {
    if (issue.pieceId && onJumpToIssue) onJumpToIssue(issue)
  }

  const renderIssue = (issue: ValidationIssue, i: number) => {
    const clickable = Boolean(issue.pieceId && onJumpToIssue)
    const isError = issue.severity === 'error'
    return (
      <li key={`${issue.pieceId ?? ''}-${issue.code}-${i}`}>
        <div
          className={`flex items-start text-small ${clickable ? 'cursor-pointer validation-issue' : ''}`}
          style={{
            gap: 'var(--space-2)',
            padding: '8px 10px',
            borderRadius: 'var(--input-radius)',
            border: '1px solid var(--color-border-subtle)',
            borderLeft: `3px solid ${isError ? 'var(--color-error)' : 'var(--color-warning)'}`,
          }}
          role={clickable ? 'button' : undefined}
          tabIndex={clickable ? 0 : undefined}
          onClick={() => handleIssueClick(issue)}
          onKeyDown={(e) => {
            if (clickable && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault()
              handleIssueClick(issue)
            }
          }}
        >
          <span className="min-w-0 flex-1">
            <span className="block font-medium" style={{ color: 'var(--color-text)' }}>
              <span className="sr-only">{isError ? t('Must fix: ') : t('Worth checking: ')}</span>
              {issue.message}
            </span>
            {issue.hint && (
              <span className="block text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 2, lineHeight: 1.45 }}>
                {issue.hint}
              </span>
            )}
          </span>
          {clickable && (
            <span className="text-xs shrink-0" style={{ color: 'var(--color-accent-hover)' }} aria-hidden>
              {t('Show')}
            </span>
          )}
        </div>
      </li>
    )
  }

  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="section-label">{t('Pattern check')}</h4>
        {showValidateButton && onValidate && (
          <button type="button" className="btn-secondary px-2 py-1 text-small" onClick={onValidate}>
            {t('Check again')}
          </button>
        )}
      </div>
      {!result ? (
        <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          {t('Checks your pieces for problems before you print or cut.')}
        </p>
      ) : result.issues.length === 0 ? (
        <div
          className="text-small"
          style={{
            padding: 'var(--space-3)',
            borderRadius: 'var(--input-radius)',
            background: 'color-mix(in srgb, var(--color-success) 8%, transparent)',
          }}
        >
          <p className="font-medium" style={{ color: 'var(--color-text)' }}>{t('Everything looks good.')}</p>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 4, lineHeight: 1.5 }}>
            {t('Every piece is closed, has a grainline, and its seam allowance draws cleanly. Ready to print.')}
          </p>
        </div>
      ) : (
        <>
          {errors.length > 0 && (
            <section className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
              <p className="text-xs font-medium" style={{ color: 'var(--color-error)' }}>
                {t('Fix before printing ({0})', errors.length)}
              </p>
              <ul className="flex flex-col" style={{ gap: 'var(--space-2)' }}>{errors.map(renderIssue)}</ul>
            </section>
          )}
          {warnings.length > 0 && (
            <section className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
              <p className="text-xs font-medium" style={{ color: 'var(--color-warning)' }}>
                {t('Worth checking ({0})', warnings.length)}
              </p>
              <ul className="flex flex-col" style={{ gap: 'var(--space-2)' }}>{warnings.map(renderIssue)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
