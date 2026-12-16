import type { ReactNode } from 'react'
import { useSettings } from '../context/SettingsContext'
import { DialogShell } from './DialogShell'
import { t } from '../i18n'

export type NewDocumentType = 'visual' | 'formula' | 'generator' | 'block' | 'blank'

function StartOption({
  title,
  description,
  icon,
  recommended,
  onClick,
}: {
  title: string
  description: string
  icon: ReactNode
  recommended?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="start-option w-full text-left flex items-start focus-outline"
      data-recommended={recommended || undefined}
      style={{ gap: 'var(--space-3)', padding: 'var(--space-3) var(--space-4)' }}
    >
      <span className="start-option-icon" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="flex items-center font-medium" style={{ gap: 'var(--space-2)', color: 'var(--color-text)' }}>
          {title}
          {recommended && <span className="badge-accent">{t('Recommended')}</span>}
        </span>
        <span className="block text-small" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
          {description}
        </span>
      </span>
    </button>
  )
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

export const StartIcons = {
  measure: (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <rect x="2.5" y="8" width="19" height="8" rx="1.5" />
      <path d="M6 8v3M9 8v2M12 8v3M15 8v2M18 8v3" />
    </svg>
  ),
  template: (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <path d="M7 3h7l1 4 3 1v13H7z" />
      <path d="M10 11h5M10 15h5" />
    </svg>
  ),
  shape: (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <path d="M4 20A16 16 0 0 1 20 4" />
      <path d="M9 20a11 11 0 0 1 11-11" />
      <path d="M4 20h5M20 4v5" />
    </svg>
  ),
  blank: (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <path d="M5 19l4-12 6 3 4 9z" />
      <circle cx="9" cy="7" r="1.2" fill="currentColor" />
      <circle cx="15" cy="10" r="1.2" fill="currentColor" />
    </svg>
  ),
  formula: (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <path d="M5 7h6M8 4v6M14 17h6M5 17l4 0M15 5l5 5M20 5l-5 5" />
    </svg>
  ),
}

export function NewDocumentModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (type: NewDocumentType) => void
}) {
  const { settings } = useSettings()
  const showFormula = settings.expertMode

  if (!open) return null

  return (
    <DialogShell open={open} onClose={onClose} header={t('Start a new pattern')} maxWidth="max-w-lg">
      <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
        <StartOption
          recommended
          icon={StartIcons.measure}
          title={t('Draft from your measurements')}
          description={t('Skirt, bodice, sleeve or dress drafted to fit you — darts, notches and seam allowance included.')}
          onClick={() => onPick('block')}
        />
        <StartOption
          icon={StartIcons.template}
          title={t('Start from a template')}
          description={t('Ready-made pieces in standard sizes — skirts, sleeves, collars, pockets, facings…')}
          onClick={() => onPick('visual')}
        />
        <StartOption
          icon={StartIcons.shape}
          title={t('Make a shape')}
          description={t('Circle skirts, flounces, pockets and bias strips, calculated from a few numbers.')}
          onClick={() => onPick('generator')}
        />
        <StartOption
          icon={StartIcons.blank}
          title={t('Blank canvas')}
          description={t('Draw your own pieces point by point, or trace over a photo or PDF.')}
          onClick={() => onPick('blank')}
        />
        {showFormula && (
          <StartOption
            icon={StartIcons.formula}
            title={t('Formula draft (beta)')}
            description={t('Draft from measurement formulas — for experienced pattern makers.')}
            onClick={() => onPick('formula')}
          />
        )}
      </div>
    </DialogShell>
  )
}
