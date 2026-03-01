import { describe, it, expect } from 'vitest'
import { EditorShell } from '../EditorShell'

describe('EditorShell', () => {
  it('exports a function component', () => {
    expect(typeof EditorShell).toBe('function')
  })
})
