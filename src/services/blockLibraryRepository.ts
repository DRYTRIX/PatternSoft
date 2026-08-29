/**
 * User-authorable block library: save a piece as currently drawn, under a name,
 * and insert a fresh copy of it into any visual project later. This is a saved
 * geometry snapshot (like a stamp/template), not a re-parametrizable generator —
 * unlike `services/blockGenerators/*`, editing a saved block's measurements after
 * insertion means editing points directly, not regenerating from new inputs.
 * Persisted independently of the pattern repository via `localStore.ts`.
 */

import type { LocalStoreRecord } from './localStore'
import { createLocalStore } from './localStore'
import type { PatternPiece } from '../types/visual'

export interface BlockLibraryRecord extends LocalStoreRecord {
  name: string
  description?: string
  piece: PatternPiece
}

const store = createLocalStore<BlockLibraryRecord>({
  idbDbName: 'patternsoft-blocks',
  idbStoreName: 'blocks',
  lsKey: 'patternsoft-blocks:v1',
  tauriListCmd: 'ps_blocks_list',
  tauriGetCmd: 'ps_blocks_get',
  tauriPutCmd: 'ps_blocks_put',
  tauriDeleteCmd: 'ps_blocks_delete',
})

export function createBlockId(): string {
  return `block-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function listBlocks(): Promise<BlockLibraryRecord[]> {
  return store.list()
}

export function getBlock(id: string): Promise<BlockLibraryRecord | null> {
  return store.get(id)
}

export function addBlock(record: BlockLibraryRecord): Promise<void> {
  return store.add(record)
}

export function updateBlock(id: string, updates: Partial<BlockLibraryRecord>): Promise<void> {
  return store.update(id, updates)
}

export function removeBlock(id: string): Promise<void> {
  return store.remove(id)
}
