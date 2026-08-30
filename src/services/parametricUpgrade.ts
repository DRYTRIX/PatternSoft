/**
 * Tracks and applies the one-time "upgrade to parametric model" flow for existing v1 visual
 * projects (see docs/PARAMETRIC_MODEL.md — Phase 2). The Visual editor keeps editing
 * `pieces`/`grading` literally, unchanged; once a project is upgraded, every save additionally
 * derives and persists a `parametric` mirror (via `migrateProjectPieces`) alongside them, proving
 * the round-trip in production ahead of the Phase 3 UI cut-over.
 */
import type { GradingTable, PatternPiece } from '../types/visual'
import type { PieceGraph } from '../types/pieceGraph'
import { migrateProjectPieces } from './parametricMigration'

const ASKED_KEY = 'patternsoft-parametric-upgrade:asked:v1'

function readAskedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(ASKED_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : []
    )
  } catch {
    return new Set()
  }
}

function writeAskedIds(ids: Set<string>) {
  try {
    localStorage.setItem(ASKED_KEY, JSON.stringify(Array.from(ids)))
  } catch {
    // Best-effort — worst case the dialog is offered again next time. Never block on this.
  }
}

/** Whether we've already asked (accept or decline) about upgrading this pattern. */
export function hasBeenAskedToUpgrade(patternId: string): boolean {
  return readAskedIds().has(patternId)
}

export function markAskedToUpgrade(patternId: string): void {
  const ids = readAskedIds()
  ids.add(patternId)
  writeAskedIds(ids)
}

/** A visual document's persisted shape is version-less today (v1) or `{ version: 2, parametric }` once upgraded. */
export function isParametricUpgraded(visual: unknown): boolean {
  if (!visual || typeof visual !== 'object') return false
  return (visual as { version?: unknown }).version === 2
}

/**
 * Derives the parametric mirror for every piece, to spread into a save payload alongside the
 * still-authoritative `pieces`/`grading`. Never throws — a migration failure is logged and falls
 * back to `{ version: 1 }` (equivalent to not-yet-upgraded for that one save) rather than blocking
 * the save. Always returns a complete `version`, so callers can spread this as the sole source of
 * that field without also writing an explicit `version:` literal alongside it.
 */
export function buildParametricMirror(
  pieces: PatternPiece[],
  grading: GradingTable
): { version: 1 | 2; parametric?: PieceGraph[] } {
  try {
    return { version: 2, parametric: migrateProjectPieces(pieces, grading) }
  } catch (e) {
    console.warn('Parametric mirror generation failed; saving without it.', e)
    return { version: 1 }
  }
}
