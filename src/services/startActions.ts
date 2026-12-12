/**
 * App-wide "start a pattern" entry points. The start dialogs live in the CommandBar (always
 * mounted); Home, the empty canvas, the command palette and the menu all call startPattern()
 * so every path into a new pattern opens the same flow.
 */
import type { BlockId } from './blocks'

export type StartKind =
  /** The "how do you want to start?" chooser. */
  | 'chooser'
  /** Draft a block from body measurements (optionally preselecting a garment). */
  | 'measurements'
  /** Built-in templates (graded S/M/L shapes). */
  | 'template'
  /** Circle skirt, flounce, pocket… parametric shapes. */
  | 'generator'
  /** Empty canvas. */
  | 'blank'
  /** The fully-marked example pattern. */
  | 'sample'

export interface StartDetail {
  kind: StartKind
  block?: BlockId
  /** Saved body profile to draft for (measurements kind). */
  profileId?: string
}

export const START_EVENT = 'patternsoft-start'

export function startPattern(kind: StartKind, opts: { block?: BlockId; profileId?: string } = {}): void {
  window.dispatchEvent(new CustomEvent<StartDetail>(START_EVENT, { detail: { kind, ...opts } }))
}
