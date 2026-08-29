export type FabricTexture = 'none' | 'solid' | 'diagonal' | 'dots'

export interface Fabric {
  id: string
  name: string
  color: string
  texture?: FabricTexture
  /** Fabric weight in grams per square meter — the industry-standard unit. */
  weightGsm?: number
  /** Relative stretch, 0 (rigid/woven) to 1 (very stretchy knit) — a comparison index, not a lab measurement. */
  stretch?: number
  /** Free text, e.g. "100% cotton", "65% polyester / 35% cotton" — real fiber blends don't fit a closed enum. */
  fiberContent?: string
  /** Approximate relative cost per meter (consistent unit across the library, for comparison — not a real price feed). */
  costPerMeter?: number
  /** Free-text sustainability note, e.g. "GOTS certified organic", "recycled polyester". */
  sustainability?: string
}

interface FabricsFile {
  version: number
  fabrics: Fabric[]
}

function assetUrl(path: string): string {
  const base = new URL(import.meta.env.BASE_URL || '/', window.location.href)
  return new URL(path.replace(/^\//, ''), base).toString()
}

export async function getFabrics(): Promise<Fabric[]> {
  const res = await fetch(assetUrl('fabrics.json'), { cache: 'no-cache' })
  if (!res.ok) throw new Error(`Failed to load fabrics (${res.status})`)
  const json = (await res.json()) as FabricsFile
  return Array.isArray(json.fabrics) ? json.fabrics : []
}
