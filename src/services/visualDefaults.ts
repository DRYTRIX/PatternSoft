import type { GradingTable, PatternPiece } from '../types/visual'
import { createPieceId, createPointId } from '../types/visual'

export const DEFAULT_SIZES = ['S', 'M', 'L'] as const
export const BASE_SIZE = 'M'

export function createEmptyPiece(name = 'Piece 1'): PatternPiece {
  return {
    id: createPieceId(),
    name,
    points: [],
    closed: true,
    seamAllowanceMm: 0,
    grainLine: null,
    grainLineLocked: false,
    notches: [],
    darts: [],
    group: '',
    layerId: 'layer-default',
    appearance: { material: '', color: '#ffffff', texture: 'none' },
  }
}

export function createEmptyGrading(sizes: string[] = [...DEFAULT_SIZES], baseSize: string = BASE_SIZE): GradingTable {
  const deltas: GradingTable['deltas'] = {}
  for (const s of sizes) {
    if (s !== baseSize) deltas[s] = {}
  }
  return { baseSize, sizes, deltas, rules: [], bindings: {} }
}

/** Single-size grading for formula/parametric export and print (one size "One"). */
export const SINGLE_SIZE_GRADING = createEmptyGrading(['One'], 'One')

export function createDefaultPiece(): PatternPiece {
  const p = createEmptyPiece('Piece 1')
  p.points = [
    { id: createPointId(), x: 100, y: 50 },
    { id: createPointId(), x: 200, y: 50 },
    { id: createPointId(), x: 200, y: 150 },
    { id: createPointId(), x: 100, y: 150 },
  ]
  return p
}

