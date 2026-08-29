import type { PatternPiece } from '../../types/visual'
import { piecesToDxf, type DxfLayerScheme } from '../dxfExport'

export function exportDxfFromPieces(opts: {
  pieces: PatternPiece[]
  includeSeamAllowance?: boolean
  includeGrainlines?: boolean
  includeNotches?: boolean
  curveSegments?: number
  variant?: 'R12' | 'R2000'
  layerScheme?: DxfLayerScheme
}): string {
  return piecesToDxf(opts.pieces, {
    includeSeamAllowance: opts.includeSeamAllowance ?? true,
    includeGrainlines: opts.includeGrainlines ?? true,
    includeNotches: opts.includeNotches ?? true,
    curveSegments: opts.curveSegments,
    variant: opts.variant,
    layerScheme: opts.layerScheme,
  })
}

