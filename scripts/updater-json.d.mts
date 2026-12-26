/** Types for `updater-json.mjs`, so its tests can use it. */
export interface UpdaterEntry {
  signature: string
  url: string
}
export interface LatestJson {
  version: string
  notes: string
  pub_date: string
  platforms: Record<string, UpdaterEntry>
}
export const REQUIRED_KEYS: string[]
export function buildLatest(
  names: string[],
  readSig: (name: string) => string | null,
  version: string,
  baseUrl: string,
  notes?: string,
  pubDate?: string,
): LatestJson
export function missingKeys(latest: LatestJson): string[]
