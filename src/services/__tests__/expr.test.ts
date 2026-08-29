import { describe, it, expect } from 'vitest'
import { evaluateExpression, ExprError } from '../expr'

describe('evaluateExpression — arithmetic (existing behavior)', () => {
  it('handles the four basic operators, parens, and unary minus', () => {
    expect(evaluateExpression('2 + 3 * 4', {})).toBe(14)
    expect(evaluateExpression('(2 + 3) * 4', {})).toBe(20)
    expect(evaluateExpression('-5 + 2', {})).toBe(-3)
    expect(evaluateExpression('waist / 2', { waist: 80 })).toBe(40)
  })

  it('throws on an unknown variable', () => {
    expect(() => evaluateExpression('a + 1', {})).toThrow(ExprError)
  })
})

describe('evaluateExpression — function calls', () => {
  it('evaluates sqrt, abs, pow, min, max', () => {
    expect(evaluateExpression('sqrt(9)', {})).toBe(3)
    expect(evaluateExpression('abs(-4)', {})).toBe(4)
    expect(evaluateExpression('pow(2, 10)', {})).toBe(1024)
    expect(evaluateExpression('min(3, 7)', {})).toBe(3)
    expect(evaluateExpression('max(3, 7)', {})).toBe(7)
  })

  it('evaluates sin/cos in degrees', () => {
    expect(evaluateExpression('sin(90)', {})).toBeCloseTo(1, 10)
    expect(evaluateExpression('cos(0)', {})).toBeCloseTo(1, 10)
    expect(evaluateExpression('cos(180)', {})).toBeCloseTo(-1, 10)
  })

  it('combines functions with operators and variables', () => {
    expect(evaluateExpression('min(3,7)+max(1,2)', {})).toBe(5)
    expect(evaluateExpression('sqrt(a) + 1', { a: 16 })).toBe(5)
  })

  it('supports nested function calls', () => {
    // 3-4-5 right triangle
    expect(evaluateExpression('sqrt(pow(a,2)+pow(b,2))', { a: 3, b: 4 })).toBe(5)
  })

  it('supports a function call as one operand of an arithmetic expression', () => {
    expect(evaluateExpression('2 * sqrt(16)', {})).toBe(8)
  })

  it('throws for an unknown function name', () => {
    expect(() => evaluateExpression('foo(1)', {})).toThrow(ExprError)
  })

  it('throws when a function is called with the wrong number of arguments', () => {
    expect(() => evaluateExpression('sqrt(1,2)', {})).toThrow(ExprError)
    expect(() => evaluateExpression('min(1)', {})).toThrow(ExprError)
  })

  it('throws when a function call is missing its parens', () => {
    // "sqrt" alone (not followed by "(") is treated as an unknown variable, not a function.
    expect(() => evaluateExpression('sqrt', {})).toThrow(ExprError)
  })
})
