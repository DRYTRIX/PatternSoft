import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render } from '@testing-library/react'
import { fireEvent } from '@testing-library/react'
import { LayoutView } from '../LayoutView'
import { SettingsProvider } from '../../context/SettingsContext'
import { LayoutUndoProvider } from '../../context/LayoutUndoContext'
import type { PatternRecord } from '../../services/repository'

function square(id: string, size: number) {
  return [
    { id: `${id}-p0`, x: 0, y: 0 },
    { id: `${id}-p1`, x: size, y: 0 },
    { id: `${id}-p2`, x: size, y: size },
    { id: `${id}-p3`, x: 0, y: size },
  ]
}

function makePattern(): PatternRecord {
  return {
    id: 'p1',
    type: 'visual',
    name: 'Test pattern',
    description: '',
    tags: [],
    sizes: ['One'],
    thumbnailPath: null,
    projectPath: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    visual: {
      pieces: [
        { id: 'a', name: 'A', points: square('a', 100), closed: true, notches: [] },
        { id: 'b', name: 'B', points: square('b', 100), closed: true, notches: [] },
      ],
    },
  }
}

// jsdom implements neither SVG coordinate transforms nor pointer capture; stub the minimum
// LayoutView's drag handlers need so a pointerdown/pointermove/pointerup sequence behaves like
// a 1:1 screen-to-SVG-user-unit drag (identity transform is fine — the test only cares about
// relative displacement, not real screen scaling).
beforeEach(() => {
  SVGSVGElement.prototype.createSVGPoint = function () {
    let px = 0
    let py = 0
    return {
      get x() {
        return px
      },
      set x(v: number) {
        px = v
      },
      get y() {
        return py
      },
      set y(v: number) {
        py = v
      },
      matrixTransform() {
        return { x: px, y: py }
      },
    } as unknown as DOMPoint
  }
  SVGSVGElement.prototype.getScreenCTM = function () {
    return { inverse: () => ({}) } as unknown as DOMMatrix
  }
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
})

afterEach(() => {
  // @ts-expect-error test-only cleanup of the stubs installed above
  delete SVGSVGElement.prototype.createSVGPoint
  // @ts-expect-error test-only cleanup of the stubs installed above
  delete SVGSVGElement.prototype.getScreenCTM
})

function renderLayout(pattern: PatternRecord) {
  return render(
    <SettingsProvider>
      <LayoutUndoProvider>
        <LayoutView openedPattern={pattern} />
      </LayoutUndoProvider>
    </SettingsProvider>
  )
}

describe('LayoutView overlap highlight', () => {
  it('does not mark pieces as overlapping right after auto-nest placement', () => {
    const { container } = renderLayout(makePattern())
    const paths = container.querySelectorAll('svg path[stroke]')
    for (const path of paths) {
      expect(path.getAttribute('stroke')).not.toBe('var(--color-error)')
    }
  })

  it('highlights both pieces with the error stroke once a manual drag makes them overlap', () => {
    const { container } = renderLayout(makePattern())
    const svg = container.querySelector('svg') as SVGSVGElement
    const pieceGroups = svg.querySelectorAll('g[transform^="translate"]')
    expect(pieceGroups.length).toBe(2)

    // Auto-nest's shelf packer places same-size squares side by side along one row (with the
    // configured gap), so dragging the first piece purely along X by roughly its own width
    // lands it on top of the second piece without needing to know exact placement coordinates.
    const firstPath = pieceGroups[0].querySelector('path') as SVGPathElement
    fireEvent.pointerDown(firstPath, { clientX: 0, clientY: 0, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: 140, clientY: 0, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: 140, clientY: 0, pointerId: 1 })

    const overlapPaths = container.querySelectorAll('svg path[stroke="var(--color-error)"]')
    expect(overlapPaths.length).toBe(2)
  })
})
