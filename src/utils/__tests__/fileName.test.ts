import { describe, it, expect } from 'vitest'
import { safeFileStem } from '../fileName'

describe('safeFileStem', () => {
  it('keeps capitals, digits and accents (regression: they were replaced by _)', () => {
    expect(safeFileStem('Darted dress — Me')).toBe('Darted dress — Me')
    expect(safeFileStem('Size 38 Été')).toBe('Size 38 Été')
  })

  it('replaces characters that are not allowed in file names', () => {
    expect(safeFileStem('a/b\\c:d*e?f"g<h>i|j')).toBe('a_b_c_d_e_f_g_h_i_j')
    expect(safeFileStem('tab\there\nnewline')).toBe('tab_here_newline')
  })

  it('handles Windows-specific limits', () => {
    expect(safeFileStem('Skirt...')).toBe('Skirt')
    expect(safeFileStem('CON')).toBe('_CON')
    expect(safeFileStem('x'.repeat(200))).toHaveLength(80)
  })

  it('falls back when nothing is left', () => {
    expect(safeFileStem('   ')).toBe('pattern')
    expect(safeFileStem('...', 'export')).toBe('export')
    expect(safeFileStem(undefined)).toBe('pattern')
  })
})
