/**
 * Shared options for Export and Print dialogs so both stay in sync and new options are added once.
 */
export const DEFAULT_EXPORT_PRINT_OPTIONS = {
  marginMm: 10,
  includeSeamAllowance: true,
  includeGrainlines: true,
  includeNotches: true,
  // Name, size and "cut 2" on every piece: without them a stack of printed pieces is a puzzle.
  includePieceLabels: true,
} as const

export type ExportPrintOptions = typeof DEFAULT_EXPORT_PRINT_OPTIONS
