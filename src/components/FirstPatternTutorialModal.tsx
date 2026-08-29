import { useState } from 'react'
import { DialogShell } from './DialogShell'

const STEPS: { title: string; body: string; actionLabel?: string }[] = [
  {
    title: 'Create a new pattern',
    body: 'Click "New" in the toolbar (or press Ctrl/Cmd+N) and choose a document type. For your first pattern, we recommend **Visual pattern** — start blank or from a template, or pick **From block** to adjust a base block (bodice, skirt, sleeve) to your measurements.',
    actionLabel: 'Open New document',
  },
  {
    title: 'Draft your piece',
    body: 'Use Add point and Curve to draw the outline, or start from a block and adjust key measurements. Add a grainline and notches as you go. Prefer working from formulas? Try a Formula draft (beta) instead.',
  },
  {
    title: 'Grade and refine',
    body: 'Add sizes and grade rules in the Visual editor to scale your draft across a size range. Use the Grading tab to see which rule drives each point.',
  },
  {
    title: 'Export or print',
    body: 'Use Export… to save as PDF (tiled for home printing), SVG, DXF, or other formats. Use "Send to Layout" to arrange pieces on fabric, drag and rotate, then Re-nest. Use Print preview for tiled printing.',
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
    <DialogShell open={open} onClose={onClose} header="First pattern walkthrough" maxWidth="max-w-md" titleId="tutorial-title">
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
              aria-label={`Step ${i + 1}`}
            />
          ))}
        </div>
        <div className="text-small space-y-3" style={{ color: 'var(--color-text-muted)' }}>
          <h3 className="font-medium" style={{ color: 'var(--color-text)' }}>
            {current.title}
          </h3>
          <p className="whitespace-pre-line">
            {current.body.replace(/\*\*(.*?)\*\*/g, '$1')}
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
          <button
            type="button"
            className="btn-secondary px-3 py-1.5 text-small"
            onClick={onClose}
          >
            Close
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-small"
              disabled={isFirst}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              Back
            </button>
            <button
              type="button"
              className="btn-primary px-3 py-1.5 text-small"
              onClick={() => (isLast ? onClose() : setStep((s) => s + 1))}
            >
              {isLast ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </DialogShell>
  )
}
