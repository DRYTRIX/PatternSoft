import { useCallback } from 'react'
import type { MeasurementProfile } from '../types/measurementProfile'
import {
  MEASUREMENT_PROFILE_PRESETS,
  MEASUREMENT_PROFILE_PRESET_OPTIONS,
  type MeasurementProfilePresetKey,
} from '../types/measurementProfile'

export interface BlockMeasurementFormProps {
  profile: MeasurementProfile
  onChange: (profile: MeasurementProfile) => void
  onGenerate?: (profile: MeasurementProfile) => void
  showPreset?: boolean
  submitLabel?: string
}

export function BlockMeasurementForm({
  profile,
  onChange,
  onGenerate,
  showPreset = true,
  submitLabel = 'Generate',
}: BlockMeasurementFormProps) {
  const setField = useCallback(
    (field: keyof MeasurementProfile, value: number) => {
      onChange({ ...profile, [field]: value })
    },
    [profile, onChange]
  )

  const loadPreset = useCallback(
    (key: MeasurementProfilePresetKey) => {
      onChange({ ...MEASUREMENT_PROFILE_PRESETS[key] })
    },
    [onChange]
  )

  return (
    <div className="flex flex-col gap-4">
      {showPreset && (
        <div>
          <label htmlFor="block-measurement-preset" className="block text-small font-medium mb-1">
            Load preset
          </label>
          <select
            id="block-measurement-preset"
            className="input-base px-3 py-2 text-small w-full max-w-xs"
            value=""
            onChange={(e) => {
              const v = e.target.value as MeasurementProfilePresetKey
              if (v) loadPreset(v)
            }}
            aria-label="Load measurement preset"
          >
            <option value="">— Custom —</option>
            {MEASUREMENT_PROFILE_PRESET_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block text-small">
          <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>
            Bust (mm)
          </span>
          <input
            id="block-bust-mm"
            type="number"
            min={1}
            value={profile.bustMm}
            onChange={(e) => setField('bustMm', Number(e.target.value) || 0)}
            className="input-base w-full px-3 py-2 text-small font-mono"
            aria-label="Bust measurement in mm"
          />
        </label>
        <label className="block text-small">
          <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>
            Waist (mm)
          </span>
          <input
            id="block-waist-mm"
            type="number"
            min={1}
            value={profile.waistMm}
            onChange={(e) => setField('waistMm', Number(e.target.value) || 0)}
            className="input-base w-full px-3 py-2 text-small font-mono"
            aria-label="Waist measurement in mm"
          />
        </label>
        <label className="block text-small">
          <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>
            Hip (mm)
          </span>
          <input
            id="block-hip-mm"
            type="number"
            min={1}
            value={profile.hipMm}
            onChange={(e) => setField('hipMm', Number(e.target.value) || 0)}
            className="input-base w-full px-3 py-2 text-small font-mono"
            aria-label="Hip measurement in mm"
          />
        </label>
        <label className="block text-small">
          <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>
            Height (mm)
          </span>
          <input
            id="block-height-mm"
            type="number"
            min={1}
            value={profile.heightMm}
            onChange={(e) => setField('heightMm', Number(e.target.value) || 0)}
            className="input-base w-full px-3 py-2 text-small font-mono"
            aria-label="Height in mm"
          />
        </label>
        <label className="block text-small">
          <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>
            Arm length (mm)
          </span>
          <input
            id="block-arm-length-mm"
            type="number"
            min={1}
            value={profile.armLengthMm}
            onChange={(e) => setField('armLengthMm', Number(e.target.value) || 0)}
            className="input-base w-full px-3 py-2 text-small font-mono"
            aria-label="Arm length in mm"
          />
        </label>
      </div>

      {onGenerate && (
        <button
          type="button"
          className="btn-primary px-4 py-2 text-small w-fit"
          onClick={() => onGenerate(profile)}
        >
          {submitLabel}
        </button>
      )}
    </div>
  )
}
