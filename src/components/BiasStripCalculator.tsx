import { useMemo, useState } from 'react'
import { calculateBiasStrips } from '../services/calculators/biasStrip'
import { DialogShell } from './DialogShell'

const FABRIC_WIDTH_PRESETS = [
  { label: 'Full width (110 cm)', value: 1100 },
  { label: 'Full width (150 cm)', value: 1500 },
  { label: 'Half width (55 cm)', value: 550 },
  { label: 'Half width (75 cm)', value: 750 },
  { label: 'Custom', value: 0 },
]

export function BiasStripCalculator({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [totalLengthMm, setTotalLengthMm] = useState(2000)
  const [stripWidthMm, setStripWidthMm] = useState(50)
  const [fabricWidthMm, setFabricWidthMm] = useState(1100)
  const [fabricLengthMm, setFabricLengthMm] = useState<number | ''>(1000)
  const [presetIndex, setPresetIndex] = useState(0)

  const effectiveFabricWidth =
    presetIndex === FABRIC_WIDTH_PRESETS.length - 1 ? fabricWidthMm : (FABRIC_WIDTH_PRESETS[presetIndex].value || fabricWidthMm)

  const result = useMemo(
    () =>
      calculateBiasStrips({
        totalLengthMm,
        stripWidthMm,
        fabricWidthMm: effectiveFabricWidth,
        fabricLengthMm: typeof fabricLengthMm === 'number' ? fabricLengthMm : undefined,
      }),
    [totalLengthMm, stripWidthMm, effectiveFabricWidth, fabricLengthMm]
  )

  if (!open) return null

  return (
    <DialogShell open={open} onClose={onClose} header="Bias strip calculator" maxWidth="max-w-md">
      <div className="space-y-4">
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Calculate how many bias strips to cut and how much fabric you need. Adjust fabric width if you don&apos;t have full width.
          </p>
          <label className="block text-small">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Total bias length needed (mm)</span>
            <input
              type="number"
              min={1}
              value={totalLengthMm}
              onChange={(e) => setTotalLengthMm(Math.max(1, Number(e.target.value) || 0))}
              className="input-base w-full px-3 py-2 text-small font-mono"
            />
          </label>
          <label className="block text-small">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Strip cut width (mm)</span>
            <input
              type="number"
              min={1}
              step={1}
              value={stripWidthMm}
              onChange={(e) => setStripWidthMm(Math.max(1, Number(e.target.value) || 0))}
              className="input-base w-full px-3 py-2 text-small font-mono"
            />
          </label>
          <div>
            <span className="block text-small mb-1" style={{ color: 'var(--color-text-muted)' }}>Fabric width</span>
            <select
              value={presetIndex}
              onChange={(e) => {
                const i = Number(e.target.value)
                setPresetIndex(i)
                if (FABRIC_WIDTH_PRESETS[i].value > 0) setFabricWidthMm(FABRIC_WIDTH_PRESETS[i].value)
              }}
              className="input-base w-full px-3 py-2 text-small"
            >
              {FABRIC_WIDTH_PRESETS.map((p, i) => (
                <option key={i} value={i}>
                  {p.label}
                </option>
              ))}
            </select>
            {presetIndex === FABRIC_WIDTH_PRESETS.length - 1 && (
              <input
                type="number"
                min={1}
                value={fabricWidthMm}
                onChange={(e) => setFabricWidthMm(Math.max(1, Number(e.target.value) || 0))}
                className="input-base w-full mt-2 px-3 py-2 text-small font-mono"
                placeholder="Width (mm)"
              />
            )}
          </div>
          <label className="block text-small">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>Fabric length (mm) — optional</span>
            <input
              type="number"
              min={0}
              value={fabricLengthMm === '' ? '' : fabricLengthMm}
              onChange={(e) => {
                const v = e.target.value
                setFabricLengthMm(v === '' ? '' : Math.max(0, Number(v) || 0))
              }}
              placeholder="Leave empty for recommendation only"
              className="input-base w-full px-3 py-2 text-small font-mono"
            />
          </label>
          <div
            className="p-3 rounded border text-small"
            style={{
              borderColor: 'var(--color-border-subtle)',
              background: 'var(--color-panel)',
            }}
          >
            <div className="font-medium mb-1">Result</div>
            <p className="mb-2">{result.summary}</p>
            {result.squareSideMm != null && (
              <p className="mb-1" style={{ color: 'var(--color-text-muted)' }}>
                Square for yardage: {Math.ceil(result.squareSideMm)} mm
              </p>
            )}
            {result.recommendedFabricLengthMm != null && effectiveFabricWidth > 0 && (
              <p className="mb-1" style={{ color: 'var(--color-text-muted)' }}>
                Recommended length: ≥ {Math.ceil(result.recommendedFabricLengthMm)} mm
              </p>
            )}
            {result.numStrips > 0 && (
              <p className="mb-1" style={{ color: 'var(--color-text-muted)' }}>
                Number of strips: {result.numStrips}
              </p>
            )}
          </div>
        </div>
    </DialogShell>
  )
}
