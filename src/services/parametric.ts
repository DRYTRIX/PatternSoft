import { about, collection, designs, requiredMeasurements } from '@freesewing/collection'

export interface ParametricDesignInfo {
  id: string
  name: string
  measurementKeys: string[]
  difficulty?: number
  tags?: string[]
}

export type ParametricOptionDef =
  | { key: string; kind: 'boolean'; defaultValue: boolean; menu?: string }
  | { key: string; kind: 'number'; defaultValue: number; min?: number; max?: number; step?: number; unit?: 'pct' | 'mm' | 'ratio' | 'number'; menu?: string }
  | { key: string; kind: 'select'; defaultValue: string; options: string[]; menu?: string }

const ALL_DESIGNS: ParametricDesignInfo[] = (collection as string[]).map((id: string) => ({
  id,
  name: about[id as keyof typeof about]?.name ?? id,
  measurementKeys: (requiredMeasurements as Record<string, string[]>)[id] ?? [],
  difficulty: about[id as keyof typeof about]?.difficulty,
  tags: about[id as keyof typeof about]?.tags,
}))

export const ALL_PARAMETRIC_DESIGNS: ParametricDesignInfo[] = [...ALL_DESIGNS].sort((a, b) => a.name.localeCompare(b.name))

// Keep the default list "extensive" but still usable: designs with <= 6 required measurements.
export const PARAMETRIC_DESIGNS: ParametricDesignInfo[] = ALL_DESIGNS
  .filter((d) => d.measurementKeys.length <= 6)
  .sort((a, b) => a.name.localeCompare(b.name))

export type DesignId = string

function normalizeDesignId(designId: string): string {
  return designId.trim().toLowerCase()
}

export interface ParametricSettings {
  measurements: Record<string, number>
  options?: Record<string, unknown>
  paperless?: boolean
}

export function generateParametricSvg(
  designId: DesignId,
  settings: ParametricSettings
): string {
  const id = normalizeDesignId(designId)
  const Ctor = (designs as unknown as Record<string, new (s: ParametricSettings) => { draft: () => { render: () => string } }>)[id]
  if (!Ctor) throw new Error(`Unknown design: ${designId}`)
  return new Ctor(settings).draft().render()
}

export function generateParametricSvgs(
  designId: DesignId,
  measurementSets: Array<{ name: string; measurements: Record<string, number> }>,
  options?: { options?: Record<string, unknown>; paperless?: boolean }
): Array<{ sizeName: string; svg: string }> {
  return measurementSets.map((set) => ({
    sizeName: set.name,
    svg: generateParametricSvg(designId, { measurements: set.measurements, options: options?.options, paperless: options?.paperless }),
  }))
}

export function getParametricOptionDefs(designId: DesignId): ParametricOptionDef[] {
  const id = normalizeDesignId(designId)
  const Ctor = (designs as unknown as Record<string, unknown>)[id] as
    | { patternConfig?: { options?: Record<string, unknown> } }
    | undefined
  const raw = (Ctor?.patternConfig?.options ?? {}) as Record<string, unknown>
  const out: ParametricOptionDef[] = []
  for (const [key, def] of Object.entries(raw)) {
    const menu =
      def && typeof def === 'object' && 'menu' in def && typeof (def as Record<string, unknown>).menu === 'string'
        ? ((def as Record<string, unknown>).menu as string)
        : undefined
    if (typeof def === 'boolean') {
      out.push({ key, kind: 'boolean', defaultValue: def, menu })
      continue
    }
    if (typeof def === 'number') {
      out.push({ key, kind: 'number', defaultValue: def, unit: 'number', menu })
      continue
    }
    if (typeof def === 'string') {
      out.push({ key, kind: 'select', defaultValue: def, options: [def], menu })
      continue
    }
    if (def && typeof def === 'object') {
      const d = def as Record<string, unknown>
      if (Array.isArray(d.list)) {
        const options = d.list.filter((x): x is string => typeof x === 'string')
        const dflt = typeof d.dflt === 'string' ? d.dflt : options[0] ?? ''
        out.push({ key, kind: 'select', defaultValue: dflt, options, menu })
        continue
      }
      const min = typeof d.min === 'number' ? d.min : undefined
      const max = typeof d.max === 'number' ? d.max : undefined
      const unit =
        typeof d.pct === 'number' ? 'pct'
          : typeof d.mm === 'number' ? 'mm'
            : typeof d.dflt === 'number' ? 'number'
              : 'number'
      const defaultValue =
        typeof d.pct === 'number' ? d.pct
          : typeof d.mm === 'number' ? d.mm
            : typeof d.dflt === 'number' ? d.dflt
              : 0
      out.push({ key, kind: 'number', defaultValue, min, max, step: 0.1, unit, menu })
      continue
    }
  }
  return out
}

export function getParametricDefaultOptions(designId: DesignId): Record<string, unknown> {
  const defs = getParametricOptionDefs(designId)
  const out: Record<string, unknown> = {}
  for (const d of defs) {
    out[d.key] = d.defaultValue
  }
  return out
}
