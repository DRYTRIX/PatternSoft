/**
 * Shared options for Export and Print dialogs so both stay in sync and new options are added once.
 */
export const DEFAULT_EXPORT_PRINT_OPTIONS = {
  marginMm: 10,
  includeSeamAllowance: true,
  includeGrainlines: true,
  includeNotches: true,
  includePieceLabels: false,
} as const

export type ExportPrintOptions = typeof DEFAULT_EXPORT_PRINT_OPTIONS
