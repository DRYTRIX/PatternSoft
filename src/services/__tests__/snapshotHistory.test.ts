import { describe, it, expect } from 'vitest'
import type { VisualProject } from '../../types/visual'
import { createPointId } from '../../types/visual'
import { createSnapshot, changedPieceIds } from '../snapshotHistory'

function project(overrides: Partial<VisualProject> = {}): VisualProject {
  return {
    version: 1,
    pieces: [
      {
        id: 'p1',
        name: 'Front',
        points: [
          { id: 'a', x: 0, y: 0 },
          { id: 'b', x: 100, y: 0 },
        ],
        closed: false,
        notches: [],
      },
    ],
    grading: { baseSize: 'M', sizes: ['M'], deltas: {}, rules: [] },
    metadata: { name: 'Test', description: '' },
    ...overrides,
  }
}

describe('createSnapshot', () => {
  it('deep-clones the project so later mutation of the source does not affect the snapshot', () => {
    const proj = project()
    const snap = createSnapshot('pattern-1', proj, 'v1')
    proj.pieces[0].points[0].x = 999
    expect(snap.project.pieces[0].points[0].x).toBe(0)
  })

  it('carries the pattern id, label, and matching created/updated timestamps', () => {
    const snap = createSnapshot('pattern-1', project(), 'Before grading')
    expect(snap.patternId).toBe('pattern-1')
    expect(snap.label).toBe('Before grading')
    expect(snap.createdAt).toBe(snap.updatedAt)
    expect(snap.id).toBeTruthy()
  })
})

describe('changedPieceIds', () => {
  it('reports no changes between two snapshots of the same unmodified project', () => {
    const proj = project()
    const a = createSnapshot('p', proj)
    const b = createSnapshot('p', proj)
    expect(changedPieceIds(a, b)).toEqual(new Set())
  })

  it('detects a moved point as a changed piece', () => {
    const a = createSnapshot('p', project())
    const movedProject = project()
    movedProject.pieces[0].points[1].x = 150
    const b = createSnapshot('p', movedProject)
    expect(changedPieceIds(a, b)).toEqual(new Set(['p1']))
  })

  it('detects an added piece', () => {
    const a = createSnapshot('p', project())
    const withExtra = project()
    withExtra.pieces.push({ id: 'p2', name: 'Back', points: [{ id: createPointId(), x: 0, y: 0 }], closed: false, notches: [] })
    const b = createSnapshot('p', withExtra)
    expect(changedPieceIds(a, b)).toEqual(new Set(['p2']))
  })

  it('detects a removed piece', () => {
    const a = createSnapshot('p', project())
    const b = createSnapshot('p', project({ pieces: [] }))
    expect(changedPieceIds(a, b)).toEqual(new Set(['p1']))
  })
})
