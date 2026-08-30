import { useCallback, useEffect, useRef, useState } from 'react'
import type { VisualProject } from '../types/visual'
import { addSnapshot, createSnapshot } from '../services/snapshotHistory'
import {
  hasBeenAskedToUpgrade,
  isParametricUpgraded,
  markAskedToUpgrade,
} from '../services/parametricUpgrade'

export interface UseParametricUpgradeResult {
  /** Whether this document's saves should include the parametric mirror (see parametricUpgrade.ts). */
  upgraded: boolean
  /** Whether the one-time upgrade-confirmation dialog should be shown right now. */
  dialogOpen: boolean
  /** Confirm: takes a backup snapshot of the given (pre-upgrade) project state, then marks upgraded. */
  confirmUpgrade: (backupProject: VisualProject) => Promise<void>
  declineUpgrade: () => void
}

/**
 * Drives the Phase 2 "upgrade to parametric model" one-time prompt (see
 * docs/PARAMETRIC_MODEL.md). Offers the dialog once per pattern id — on decline it won't ask again
 * this pattern; on confirm, it backs up the current state to Version History first (never
 * destructive) and flips `upgraded`, which callers use to start including the parametric mirror in
 * their save payload.
 */
export function useParametricUpgrade(
  patternId: string | undefined,
  visual: unknown
): UseParametricUpgradeResult {
  const alreadyUpgraded = isParametricUpgraded(visual)
  const [upgraded, setUpgraded] = useState(alreadyUpgraded)
  const [dialogOpen, setDialogOpen] = useState(false)
  const askedForRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    setUpgraded(isParametricUpgraded(visual))
  }, [visual])

  useEffect(() => {
    if (!patternId || alreadyUpgraded) return
    if (askedForRef.current === patternId) return
    askedForRef.current = patternId
    if (hasBeenAskedToUpgrade(patternId)) return
    setDialogOpen(true)
  }, [patternId, alreadyUpgraded])

  const confirmUpgrade = useCallback(
    async (backupProject: VisualProject) => {
      if (patternId) {
        try {
          await addSnapshot(
            createSnapshot(
              patternId,
              backupProject,
              'Before parametric upgrade'
            )
          )
        } catch {
          // Best-effort backup; still proceed — the upgrade itself never touches pieces/grading,
          // it only adds a derived `parametric` mirror alongside them, so there's nothing to undo.
        }
        markAskedToUpgrade(patternId)
      }
      setUpgraded(true)
      setDialogOpen(false)
    },
    [patternId]
  )

  const declineUpgrade = useCallback(() => {
    if (patternId) markAskedToUpgrade(patternId)
    setDialogOpen(false)
  }, [patternId])

  return { upgraded, dialogOpen, confirmUpgrade, declineUpgrade }
}
