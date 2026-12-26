/**
 * Formulas in Seamly2D and Valentina files (`.sm2d`, `.val`, `.smis`, `.vit`, …).
 *
 * Both apps use muParser: numbers, variables (measurement names like `bust_circ`, custom
 * measurements `@x`, variables `#x`, and the lengths and angles of what is already drawn, like
 * `Line_A_A1`), `+ - * / ^`, comparisons, `&& ||`, `?:` and functions. Trigonometry works in
 * radians, as in muParser; the `…D` variants (`sinD`, `atanD`) work in degrees.
 *
 * This is a small recursive-descent evaluator over that grammar. It never runs code from the
 * file: names are looked up in a table, and functions come from the fixed list below.
 */

export class FormulaError extends Error {
  /** The variable that wasn't known, when that is why it failed. */
  readonly unknown?: string

  constructor(message: string, unknown?: string) {
    super(message)
    this.name = 'FormulaError'
    this.unknown = unknown
  }
}

const RAD = Math.PI / 180

type Fn = { min: number; max: number; fn: (...a: number[]) => number }
const one = (fn: (x: number) => number): Fn => ({ min: 1, max: 1, fn })
const many = (fn: (...a: number[]) => number): Fn => ({ min: 1, max: Infinity, fn })

const FUNCTIONS: Record<string, Fn> = {
  sin: one(Math.sin),
  cos: one(Math.cos),
  tan: one(Math.tan),
  asin: one(Math.asin),
  acos: one(Math.acos),
  atan: one(Math.atan),
  sinh: one(Math.sinh),
  cosh: one(Math.cosh),
  tanh: one(Math.tanh),
  asinh: one(Math.asinh),
  acosh: one(Math.acosh),
  atanh: one(Math.atanh),
  sinD: one((x) => Math.sin(x * RAD)),
  cosD: one((x) => Math.cos(x * RAD)),
  tanD: one((x) => Math.tan(x * RAD)),
  asinD: one((x) => Math.asin(x) / RAD),
  acosD: one((x) => Math.acos(x) / RAD),
  atanD: one((x) => Math.atan(x) / RAD),
  degTorad: one((x) => x * RAD),
  radTodeg: one((x) => x / RAD),
  sqrt: one(Math.sqrt),
  abs: one(Math.abs),
  sign: one(Math.sign),
  rint: one(Math.round),
  r2cm: one((x) => Math.round(x * 10) / 10),
  csrCm: one((x) => x),
  csrInch: one((x) => x),
  ln: one(Math.log),
  log: one(Math.log10),
  log10: one(Math.log10),
  log2: one(Math.log2),
  exp: one(Math.exp),
  min: many((...a) => Math.min(...a)),
  max: many((...a) => Math.max(...a)),
  sum: many((...a) => a.reduce((s, x) => s + x, 0)),
  avg: many((...a) => a.reduce((s, x) => s + x, 0) / a.length),
  fmod: { min: 2, max: 2, fn: (a, b) => a % b },
}

const CONSTANTS: Record<string, number> = { _pi: Math.PI, _e: Math.E }

type Tok = { k: 'num'; v: number } | { k: 'id'; v: string } | { k: 'op'; v: string }

// Valentina separates function arguments with ";" ("," can be a decimal comma there).
const OPS = ['&&', '||', '<=', '>=', '==', '!=', '+', '-', '*', '/', '^', '(', ')', ',', ';', '<', '>', '?', ':']

function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) {
      i++
      continue
    }
    const num = /^(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?/.exec(src.slice(i))
    if (num) {
      out.push({ k: 'num', v: Number(num[0]) })
      i += num[0].length
      continue
    }
    // Names: letters in any script, digits, _, and the @ / # prefixes of custom names.
    const id = /^[@#]?[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(i))
    if (id) {
      out.push({ k: 'id', v: id[0] })
      i += id[0].length
      continue
    }
    const op = OPS.find((o) => src.startsWith(o, i))
    if (!op) throw new FormulaError(`Unexpected "${c}" in formula`)
    out.push({ k: 'op', v: op })
    i += op.length
  }
  return out
}

/** Looks a name up; returns undefined when unknown. */
export type Lookup = (name: string) => number | undefined

/** Evaluates a formula. Throws FormulaError for bad syntax or an unknown name. */
export function evaluateFormula(formula: string, lookup: Lookup): number {
  const src = (formula ?? '').trim()
  if (!src) throw new FormulaError('Empty formula')
  const toks = tokenize(src)
  let p = 0
  const peek = () => toks[p]
  const isOp = (v: string) => peek()?.k === 'op' && peek().v === v
  const expect = (v: string) => {
    if (!isOp(v)) throw new FormulaError(`Expected "${v}" in formula`)
    p++
  }

  // Precedence, lowest first: ?: , ||, &&, comparisons, + -, * /, unary, ^
  const ternary = (): number => {
    const c = or()
    if (!isOp('?')) return c
    p++
    const a = ternary()
    expect(':')
    const b = ternary()
    return c !== 0 ? a : b
  }
  const or = (): number => {
    let v = and()
    while (isOp('||')) {
      p++
      const r = and()
      v = v !== 0 || r !== 0 ? 1 : 0
    }
    return v
  }
  const and = (): number => {
    let v = cmp()
    while (isOp('&&')) {
      p++
      const r = cmp()
      v = v !== 0 && r !== 0 ? 1 : 0
    }
    return v
  }
  const cmp = (): number => {
    let v = add()
    for (;;) {
      const t = peek()
      if (t?.k !== 'op' || !['<', '>', '<=', '>=', '==', '!='].includes(t.v)) return v
      p++
      const r = add()
      v = (t.v === '<' ? v < r : t.v === '>' ? v > r : t.v === '<=' ? v <= r : t.v === '>=' ? v >= r : t.v === '==' ? v === r : v !== r) ? 1 : 0
    }
  }
  const add = (): number => {
    let v = mul()
    while (isOp('+') || isOp('-')) {
      const o = toks[p++].v
      const r = mul()
      v = o === '+' ? v + r : v - r
    }
    return v
  }
  const mul = (): number => {
    let v = unary()
    while (isOp('*') || isOp('/')) {
      const o = toks[p++].v
      const r = unary()
      v = o === '*' ? v * r : v / r
    }
    return v
  }
  // muParser: unary minus binds looser than ^, so -2^2 = -4.
  const unary = (): number => {
    if (isOp('-')) {
      p++
      return -unary()
    }
    if (isOp('+')) {
      p++
      return unary()
    }
    return pow()
  }
  const pow = (): number => {
    const base = atom()
    if (!isOp('^')) return base
    p++
    return Math.pow(base, unary())
  }
  const atom = (): number => {
    const t = peek()
    if (!t) throw new FormulaError('Formula ends too early')
    if (t.k === 'num') {
      p++
      return t.v
    }
    if (t.k === 'op' && t.v === '(') {
      p++
      const v = ternary()
      expect(')')
      return v
    }
    if (t.k === 'id') {
      p++
      if (isOp('(')) {
        const f = FUNCTIONS[t.v]
        if (!f) throw new FormulaError(`Unknown function ${t.v}()`, t.v)
        p++
        const args: number[] = []
        if (!isOp(')')) {
          args.push(ternary())
          while (isOp(',') || isOp(';')) {
            p++
            args.push(ternary())
          }
        }
        expect(')')
        if (args.length < f.min || args.length > f.max) throw new FormulaError(`Wrong number of values for ${t.v}()`)
        return f.fn(...args)
      }
      if (t.v in CONSTANTS) return CONSTANTS[t.v]
      const v = lookup(t.v)
      if (v === undefined || !Number.isFinite(v)) throw new FormulaError(`Unknown name ${t.v}`, t.v)
      return v
    }
    throw new FormulaError(`Unexpected "${t.v}" in formula`)
  }

  const v = ternary()
  if (p < toks.length) throw new FormulaError('Unexpected text at the end of the formula')
  if (!Number.isFinite(v)) throw new FormulaError('The formula has no finite value')
  return v
}

/** The names a formula uses (variables, not functions or constants). */
export function formulaNames(formula: string): string[] {
  try {
    const toks = tokenize(formula ?? '')
    return [...new Set(toks.filter((t, i) => t.k === 'id' && !(toks[i + 1]?.k === 'op' && toks[i + 1].v === '(') && !(t.v in CONSTANTS)).map((t) => t.v as string))]
  } catch {
    return []
  }
}
