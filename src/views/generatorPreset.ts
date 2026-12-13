import type { GeneratorKind } from '../services/generators/catalog'

/** The shape "Make a shape" opens on next (set by the template picker), used once. */
let preset: GeneratorKind | null = null

export function setGeneratorPreset(kind: GeneratorKind): void {
  preset = kind
}

export function takeGeneratorPreset(): GeneratorKind | null {
  const k = preset
  preset = null
  return k
}
