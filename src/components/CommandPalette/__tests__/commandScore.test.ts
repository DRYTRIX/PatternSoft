import { describe, expect, it } from 'vitest'
import { commandScore } from '../CommandPalette'

describe('commandScore', () => {
  it('does not match letters scattered across unrelated words', () => {
    expect(commandScore('dart', { label: 'Show / hide properties panel', keywords: ['panel', 'inspector', 'properties'] })).toBe(0)
  })
  it('ranks a name match above a keyword match', () => {
    const tool = commandScore('dart', { label: 'Tool: Dart', keywords: ['tool', 'dart'] })
    const other = commandScore('dart', { label: 'Something', keywords: ['dart'] })
    expect(tool).toBeGreaterThan(other)
    expect(other).toBeGreaterThan(0)
  })
  it('finds keywords by word start', () => {
    expect(commandScore('fabric', { label: 'Go to Cutting layout', keywords: ['how much fabric'] })).toBeGreaterThan(0)
  })
})
