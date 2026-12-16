import { useState } from 'react'
import { DialogShell } from './DialogShell'
import { t } from '../i18n'

const STEPS: { title: string; body: string; actionLabel?: string }[] = [
  {
    title: t('1 · Measure and draft'),
    body: t('On Home, pick a garment under **Draft from your measurements**, enter a few body measurements (each field shows how to take it) and PatternSoft drafts a pattern that fits you. Your measurements are remembered for the next pattern.'),
    actionLabel: t('Start a pattern'),
  },
  {
    title: t('2 · Adjust the fit'),
    body: t('Click a piece to select it. Drag points to reshape it, or click a length written on the piece and type the one you want. Seam allowance, cut count and "cut on fold" live there too.'),
  },
  {
    title: t('3 · Check'),
    body: t('The panel shows **Pattern looks good** when every piece is closed, has a grainline and draws its seam allowance cleanly. If something needs fixing, the **Check** tab says what and takes you to it.'),
  },
  {
    title: t('4 · Print and cut'),
    body: t('**Print & export → Print at home** tiles the pattern onto Letter or A4 pages with a test square. Then open **Cutting layout** to see how much fabric to buy for your fabric width.'),
  },
]

export function FirstPatternTutorialModal({
  open,
  onClose,
  onOpenNewDocument,
}: {
  open: boolean
  onClose: () => void
  onOpenNewDocument: () => void
}) {
  const [step, setStep] = useState(0)

  if (!open) return null

  const current = STEPS[step]
  const isFirst = step === 0
  const isLast = step === STEPS.length - 1

  const handleAction = () => {
    if (step === 0 && onOpenNewDocument) {
      onOpenNewDocument()
      onClose()
    }
  }

  return (
    <DialogShell open={open} onClose={onClose} header={t('First pattern walkthrough')} maxWidth="max-w-md" titleId="tutorial-title">
      <div className="flex flex-col gap-4">
        <div className="flex gap-1">
          {STEPS.map((_, i) => (
            <button
              key={i}
              type="button"
              className="w-2 h-2 rounded-full focus-outline"
              style={{
                background: i === step ? 'var(--color-accent)' : 'var(--color-border-subtle)',
              }}
              onClick={() => setStep(i)}
              aria-label={t('Step {0}', i + 1)}
            />
          ))}
        </div>
        <div className="text-small space-y-3" style={{ color: 'var(--color-text-muted)' }}>
          <h3 className="font-medium" style={{ color: 'var(--color-text)' }}>
            {current.title}
          </h3>
          <p className="whitespace-pre-line">
            {current.body.split('**').map((part, i) => (i % 2 === 1 ? <strong key={i} style={{ color: 'var(--color-text)' }}>{part}</strong> : part))}
          </p>
          {current.actionLabel && step === 0 && (
            <button
              type="button"
              className="btn-primary px-4 py-2 text-small"
              onClick={handleAction}
            >
              {current.actionLabel}
            </button>
          )}
        </div>
        <div className="flex justify-between pt-2">
          {isLast ? (
            <span />
          ) : (
            <button
              type="button"
              className="px-2 py-1.5 text-small rounded hover:underline focus-visible:ring-2 focus-visible:ring-[var(--color-focus-ring)]"
              style={{ color: 'var(--color-text-muted)' }}
              onClick={onClose}
            >
              {t('Skip tour')}
            </button>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-small"
              disabled={isFirst}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              {t('Back')}
            </button>
            <button
              type="button"
              className="btn-primary px-3 py-1.5 text-small"
              onClick={() => (isLast ? onClose() : setStep((s) => s + 1))}
            >
              {isLast ? t('Done') : t('Next')}
            </button>
          </div>
        </div>
      </div>
    </DialogShell>
  )
}
