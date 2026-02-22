export type FabricTexture = 'none' | 'solid' | 'diagonal' | 'dots'

export interface Fabric {
  id: string
  name: string
  color: string
  texture?: FabricTexture
}

interface FabricsFileV1 {
  version: 1
  fabrics: Fabric[]
}

function assetUrl(path: string): string {
  const base = new URL(import.meta.env.BASE_URL || '/', window.location.href)
  return new URL(path.replace(/^\//, ''), base).toString()
}

export async function getFabrics(): Promise<Fabric[]> {
  const res = await fetch(assetUrl('fabrics.json'), { cache: 'no-cache' })
  if (!res.ok) throw new Error(`Failed to load fabrics (${res.status})`)
  const json = (await res.json()) as FabricsFileV1
  return Array.isArray(json.fabrics) ? json.fabrics : []
}

