export type PatternType = 'parametric' | 'visual'

export interface PatternBase {
  id: string
  type: PatternType
  name: string
  description: string
  notes?: string
  tags: string[]
  sizes: string[]
  thumbnailPath: string | null
  projectPath: string | null
  createdAt: string // ISO
  updatedAt: string // ISO
}

export interface ParametricPatternData {
  designId: string
  measurementSets: Array<{ name: string; measurements: Record<string, number> }>
}

export interface Pattern extends PatternBase {
  type: 'parametric'
  parametric?: ParametricPatternData
}

export interface VisualPatternData {
  pieces: unknown[] // defined in Phase 2
  gradingTable: Record<string, unknown>
  sizes: string[]
}

export interface VisualPattern extends PatternBase {
  type: 'visual'
  visual?: VisualPatternData
}

export type PatternEntry = Pattern | VisualPattern

export function isParametric(p: PatternEntry): p is Pattern {
  return p.type === 'parametric'
}

export function isVisual(p: PatternEntry): p is VisualPattern {
  return p.type === 'visual'
}
