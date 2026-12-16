import { useMemo, useState } from 'react'
import { calculateBiasStrips } from '../services/calculators/biasStrip'
import { DialogShell } from './DialogShell'
import { LengthInput } from '../ui/LengthInput'
import { useSettings } from '../context/SettingsContext'
import { formatLengthMm } from '../utils/units'
import { t } from '../i18n'

const FABRIC_WIDTH_PRESETS = [
  { label: t('Full width (110 cm / 44″)'), value: 1100 },
  { label: t('Full width (150 cm / 60″)'), value: 1500 },
  { label: t('Half width (55 cm / 22″)'), value: 550 },
  { label: t('Half width (75 cm / 30″)'), value: 750 },
  { label: t('Other width'), value: 0 },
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
  const { settings } = useSettings()
  const units = settings.units
  const fmt = (mm: number) => formatLengthMm(Math.ceil(mm), units, units === 'mm' ? 0 : 1)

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
    <DialogShell open={open} onClose={onClose} header={t('Bias strip calculator')} maxWidth="max-w-md">
      <div className="space-y-4">
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            {t("Calculate how many bias strips to cut and how much fabric you need. Adjust fabric width if you don't have full width.")}
          </p>
          <label className="flex items-center justify-between gap-3 text-small">
            <span style={{ color: 'var(--color-text-muted)' }}>{t('Bias binding needed (total length)')}</span>
            <LengthInput valueMm={totalLengthMm} units={units} minMm={1} width={120} ariaLabel={t('Bias binding needed')} onCommit={(mm) => setTotalLengthMm(Math.max(1, mm))} />
          </label>
          <label className="flex items-center justify-between gap-3 text-small">
            <span style={{ color: 'var(--color-text-muted)' }}>{t('Width to cut each strip')}</span>
            <LengthInput valueMm={stripWidthMm} units={units} minMm={1} width={120} ariaLabel={t('Strip cut width')} onCommit={(mm) => setStripWidthMm(Math.max(1, mm))} />
          </label>
          <div>
            <span className="block text-small mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Fabric width')}</span>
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
              <div className="mt-2">
                <LengthInput valueMm={fabricWidthMm} units={units} minMm={1} width={120} ariaLabel={t('Fabric width')} onCommit={(mm) => setFabricWidthMm(Math.max(1, mm))} />
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 text-small">
            <span style={{ color: 'var(--color-text-muted)' }}>{t('Fabric length you have (optional)')}</span>
            <span className="flex items-center gap-2">
              {fabricLengthMm === '' ? (
                <button type="button" className="btn-secondary px-2 py-1 text-small" onClick={() => setFabricLengthMm(1000)}>
                  {t('Enter length')}
                </button>
              ) : (
                <>
                  <LengthInput valueMm={fabricLengthMm} units={units} width={120} ariaLabel={t('Fabric length you have')} onCommit={(mm) => setFabricLengthMm(Math.max(0, mm))} />
                  <button type="button" className="text-xs hover:underline" style={{ color: 'var(--color-text-muted)' }} onClick={() => setFabricLengthMm('')}>
                    {t('Clear')}
                  </button>
                </>
              )}
            </span>
          </div>
          <div
            className="p-3 rounded border text-small"
            style={{
              borderColor: 'var(--color-border-subtle)',
              background: 'var(--color-panel)',
            }}
          >
            <div className="font-medium mb-1">{t('Result')}</div>
            <p className="mb-2">
              {typeof fabricLengthMm === 'number' && fabricLengthMm > 0
                ? result.isEnough
                  ? t('Your piece of fabric gives about {0} of bias — enough.', fmt(result.lengthYieldedMm))
                  : t('Your piece of fabric gives about {0} of bias; you need {1}.', fmt(result.lengthYieldedMm), fmt(totalLengthMm))
                : t('To get {0} of bias:', fmt(totalLengthMm))}
            </p>
            {result.recommendedFabricLengthMm != null && effectiveFabricWidth > 0 && (
              <p className="mb-1" style={{ color: 'var(--color-text-muted)' }}>
                {t('Buy at least {0} of this fabric width', fmt(result.recommendedFabricLengthMm))}
              </p>
            )}
            {result.squareSideMm != null && (
              <p className="mb-1" style={{ color: 'var(--color-text-muted)' }}>
                {result.recommendedFabricLengthMm != null && effectiveFabricWidth > 0 ? t('or cut') : t('Or cut')} a{' '}
                {fmt(result.squareSideMm)}{' '}{t('square for continuous bias')}
              </p>
            )}
            {result.numStrips > 0 && (
              <p className="mb-1" style={{ color: 'var(--color-text-muted)' }}>
                {t('About')}{' '}{result.numStrips}{' '}{t('strip')}{result.numStrips === 1 ? '' : 's'}{' '}{t('across the full width, joined end to end')}
              </p>
            )}
          </div>
        </div>
    </DialogShell>
  )
}
