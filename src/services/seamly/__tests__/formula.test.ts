import { describe, expect, it } from 'vitest'
import { evaluateFormula, FormulaError, formulaNames } from '../formula'

const none = () => undefined
const ev = (f: string, vars: Record<string, number> = {}) => evaluateFormula(f, (n) => vars[n])

describe('Seamly2D formulas', () => {
  it('follows muParser precedence', () => {
    expect(ev('1 + 2 * 3')).toBe(7)
    expect(ev('(1 + 2) * 3')).toBe(9)
    expect(ev('2 ^ 3 ^ 2')).toBe(512)
    expect(ev('-2 ^ 2')).toBe(-4)
    expect(ev('10 / 4')).toBe(2.5)
    expect(ev('1.5e1 + .5')).toBe(15.5)
  })

  it('handles comparisons, logic and the ternary', () => {
    expect(ev('a > 10 ? 1 : 2', { a: 11 })).toBe(1)
    expect(ev('a > 10 ? 1 : 2', { a: 3 })).toBe(2)
    expect(ev('a >= 3 && a != 4', { a: 3 })).toBe(1)
    expect(ev('0 || 0')).toBe(0)
    expect(ev('a < 1 ? 1 : a < 2 ? 2 : 3', { a: 1.5 })).toBe(2)
  })

  it('works trig in radians, and in degrees for the D variants', () => {
    expect(ev('sin(_pi / 2)')).toBeCloseTo(1)
    expect(ev('sinD(30)')).toBeCloseTo(0.5)
    expect(ev('atanD(1)')).toBeCloseTo(45)
    expect(ev('180/3.14159265*atan(1)')).toBeCloseTo(45, 4)
  })

  it('takes function arguments split by commas or semicolons', () => {
    expect(ev('max(1, 5, 3)')).toBe(5)
    expect(ev('max(0;#a-2)', { '#a': 1 })).toBe(0)
    expect(ev('min(2;3)')).toBe(2)
  })

  it('reads measurement, custom and drawing names, in any script', () => {
    expect(ev('bust_circ/4 + @ease + #inc', { bust_circ: 92, '@ease': 1, '#inc': 2 })).toBe(26)
    expect(ev('Line_A1_A2 * 2', { Line_A1_A2: 3 })).toBe(6)
    expect(ev('Line_А6_Г4*0.5', { Line_А6_Г4: 10 })).toBe(5)
  })

  it('reports unknown names and bad syntax', () => {
    expect(() => evaluateFormula('waist_circ + 1', none)).toThrow(FormulaError)
    try {
      evaluateFormula('waist_circ + 1', none)
    } catch (e) {
      expect((e as FormulaError).unknown).toBe('waist_circ')
    }
    expect(() => ev('1 +')).toThrow(FormulaError)
    expect(() => ev('(1')).toThrow(FormulaError)
    expect(() => ev('nope(1)')).toThrow(FormulaError)
    expect(() => ev('')).toThrow(FormulaError)
    expect(() => ev('1 / 0')).toThrow(FormulaError)
  })

  it('lists the names a formula uses', () => {
    expect(formulaNames('max(a; #b) + sin(_pi) + Line_A_B')).toEqual(['a', '#b', 'Line_A_B'])
  })
})
