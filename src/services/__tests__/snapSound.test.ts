import { afterEach, describe, expect, it, vi } from 'vitest'
import { MIN_TICK_GAP_MS, isNewSnap, playSnapTick, resetSnapSound } from '../snapSound'

describe('snap sound', () => {
  afterEach(() => {
    resetSnapSound()
    vi.unstubAllGlobals()
  })

  it('ticks on a new snap point, not on release or the same point', () => {
    expect(isNewSnap(null, { x: 1, y: 2 })).toBe(true)
    expect(isNewSnap({ x: 1, y: 2 }, { x: 1, y: 2 })).toBe(false)
    expect(isNewSnap({ x: 1, y: 2 }, { x: 3, y: 2 })).toBe(true)
    expect(isNewSnap({ x: 1, y: 2 }, null)).toBe(false)
  })

  it('merges ticks that come too close together', () => {
    const node = () => ({
      connect: vi.fn((n: unknown) => n ?? node()),
      start: vi.fn(),
      stop: vi.fn(),
      type: '',
      frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    })
    const created: unknown[] = []
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'running'
        currentTime = 0
        destination = {}
        createOscillator() {
          const n = node()
          created.push(n)
          return n
        }
        createGain() {
          return node()
        }
      },
    )
    expect(playSnapTick(1000)).toBe(true)
    expect(playSnapTick(1000 + MIN_TICK_GAP_MS / 2)).toBe(false)
    expect(playSnapTick(1000 + MIN_TICK_GAP_MS + 1)).toBe(true)
    expect(created).toHaveLength(2)
  })

  it('stays silent where there is no Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined)
    expect(playSnapTick(5000)).toBe(false)
  })
})
