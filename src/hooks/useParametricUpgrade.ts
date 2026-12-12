import { useCallback, useEffect, useRef, useState } from 'react'
import type { VisualProject } from '../types/visual'
import { addSnapshot, createSnapshot } from '../services/snapshotHistory'
import { getPattern } from '../services/repository'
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
 * docs/PARAMETRIC_MODEL.md). A brand-new document (no pattern id yet, i.e. never saved) is
 * parametric-tracked immediately, no prompt — there's no existing v1 data to protect. For an
 * existing pattern, offers the dialog once per pattern id — on decline it won't ask again for
 * that pattern; on confirm, it backs up the current state to Version History first (never
 * destructive) and flips `upgraded`, which callers use to start including the parametric mirror in
 * their save payload.
 */
/** Version History label for the copy kept before the one-time format update. */
export const UPGRADE_BACKUP_LABEL = 'Automatic backup before a format update'

export function useParametricUpgrade(
  patternId: string | undefined,
  visual: unknown
): UseParametricUpgradeResult {
  const alreadyUpgraded = isParametricUpgraded(visual)
  // No id yet means this document has never been saved -- there's no existing v1 data to
  // protect, so it's parametric-tracked from the start instead of being offered an "upgrade"
  // for something that doesn't exist. Its first save already includes the parametric mirror.
  const isNewDocument = !patternId
  const [upgraded, setUpgraded] = useState(alreadyUpgraded || isNewDocument)
  const [dialogOpen, setDialogOpen] = useState(false)
  const askedForRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    setUpgraded(isParametricUpgraded(visual) || !patternId)
  }, [visual, patternId])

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
          // Only a pattern that was saved before has anything to protect: a freshly drafted one
          // (it has an id but isn't in My patterns yet) would just get a confusing extra version.
          if (await getPattern(patternId)) {
            await addSnapshot(createSnapshot(patternId, backupProject, UPGRADE_BACKUP_LABEL))
          }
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
