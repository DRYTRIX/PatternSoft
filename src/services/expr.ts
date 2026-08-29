export class ExprError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExprError'
  }
}

/**
 * Functions available inside grade-rule/measurement formulas. Kept as a small,
 * fixed dispatch table (no dynamic property access on arbitrary strings) so the
 * evaluator never gains the ability to run anything but this closed set — same
 * "no eval, no arbitrary code execution" property the rest of this module has.
 * Trig functions take/return degrees, matching how angles are expressed
 * everywhere else in the app (e.g. `angleAtPointDeg` in visualEngine.ts).
 */
const FUNCTIONS: Record<string, { arity: 1 | 2; fn: (...args: number[]) => number }> = {
  sqrt: { arity: 1, fn: (x) => Math.sqrt(x) },
  abs: { arity: 1, fn: (x) => Math.abs(x) },
  sin: { arity: 1, fn: (x) => Math.sin((x * Math.PI) / 180) },
  cos: { arity: 1, fn: (x) => Math.cos((x * Math.PI) / 180) },
  min: { arity: 2, fn: (a, b) => Math.min(a, b) },
  max: { arity: 2, fn: (a, b) => Math.max(a, b) },
  pow: { arity: 2, fn: (a, b) => Math.pow(a, b) },
}

type Token =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'func'; v: string }
  | { t: 'op'; v: '+' | '-' | '*' | '/' }
  | { t: 'lparen' }
  | { t: 'rparen' }
  | { t: 'comma' }

function tokenize(input: string): Token[] {
  const s = (input ?? '').trim()
  const out: Token[] = []
  let i = 0
  while (i < s.length) {
    const ch = s[i]
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++
      continue
    }
    if (ch === '(') {
      out.push({ t: 'lparen' })
      i++
      continue
    }
    if (ch === ')') {
      out.push({ t: 'rparen' })
      i++
      continue
    }
    if (ch === ',') {
      out.push({ t: 'comma' })
      i++
      continue
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      out.push({ t: 'op', v: ch })
      i++
      continue
    }
    const isDigit = ch >= '0' && ch <= '9'
    if (isDigit || ch === '.') {
      let j = i + 1
      while (j < s.length) {
        const c = s[j]
        if ((c >= '0' && c <= '9') || c === '.') j++
        else break
      }
      const raw = s.slice(i, j)
      const n = Number(raw)
      if (!Number.isFinite(n)) throw new ExprError(`Invalid number: "${raw}"`)
      out.push({ t: 'num', v: n })
      i = j
      continue
    }
    const isIdStart = (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_'
    if (isIdStart) {
      let j = i + 1
      while (j < s.length) {
        const c = s[j]
        const ok =
          (c >= 'a' && c <= 'z') ||
          (c >= 'A' && c <= 'Z') ||
          (c >= '0' && c <= '9') ||
          c === '_'
        if (!ok) break
        j++
      }
      const raw = s.slice(i, j)
      // A bare identifier immediately followed by '(' (whitespace allowed between)
      // is a function call, e.g. "sqrt(x)" or "sqrt (x)" — everything else is a variable.
      let k = j
      while (k < s.length && (s[k] === ' ' || s[k] === '\t' || s[k] === '\n' || s[k] === '\r')) k++
      const isCall = s[k] === '('
      out.push(isCall ? { t: 'func', v: raw } : { t: 'id', v: raw })
      i = j
      continue
    }
    throw new ExprError(`Unexpected character: "${ch}"`)
  }
  return out
}

function precedence(op: '+' | '-' | '*' | '/'): number {
  if (op === '*' || op === '/') return 2
  return 1
}

type RpnTok =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: '+' | '-' | '*' | '/' }
  | { t: 'uop'; v: '-' } // unary minus
  | { t: 'call'; v: string; argc: number }

function toRpn(tokens: Token[]): RpnTok[] {
  const out: RpnTok[] = []
  type StackItem =
    | { t: 'op'; v: '+' | '-' | '*' | '/' }
    | { t: 'uop'; v: '-' }
    | { t: 'lparen'; isFunc: false }
    | { t: 'lparen'; isFunc: true; funcName: string; argCount: number }
  const stack: StackItem[] = []
  // Set by a `func` token; consumed by the `(` that must immediately follow it
  // (guaranteed by the tokenizer, which only emits `func` when a `(` is next).
  let pendingFunc: string | null = null

  let prev: Token | null = null
  for (const tok of tokens) {
    if (tok.t === 'num') {
      out.push(tok)
      prev = tok
      continue
    }
    if (tok.t === 'id') {
      out.push(tok)
      prev = tok
      continue
    }
    if (tok.t === 'func') {
      pendingFunc = tok.v
      prev = tok
      continue
    }
    if (tok.t === 'op') {
      // unary minus when at start or after operator, lparen, or comma
      const isUnaryMinus = tok.v === '-' && (!prev || prev.t === 'op' || prev.t === 'lparen' || prev.t === 'comma')
      if (isUnaryMinus) {
        // unary ops behave like highest precedence
        while (stack.length) {
          const top = stack[stack.length - 1]
          if (top.t === 'uop') {
            out.push(stack.pop() as RpnTok)
            continue
          }
          break
        }
        stack.push({ t: 'uop', v: '-' })
        prev = tok
        continue
      }
      while (stack.length) {
        const top = stack[stack.length - 1]
        if (top.t === 'op') {
          const pTop = precedence(top.v)
          const pTok = precedence(tok.v)
          if (pTop >= pTok) {
            out.push(stack.pop() as RpnTok)
            continue
          }
        }
        if (top.t === 'uop') {
          out.push(stack.pop() as RpnTok)
          continue
        }
        break
      }
      stack.push({ t: 'op', v: tok.v })
      prev = tok
      continue
    }
    if (tok.t === 'lparen') {
      if (pendingFunc != null) {
        stack.push({ t: 'lparen', isFunc: true, funcName: pendingFunc, argCount: 1 })
        pendingFunc = null
      } else {
        stack.push({ t: 'lparen', isFunc: false })
      }
      prev = tok
      continue
    }
    if (tok.t === 'comma') {
      while (stack.length && stack[stack.length - 1].t !== 'lparen') {
        out.push(stack.pop() as RpnTok)
      }
      const top = stack[stack.length - 1]
      if (!top || top.t !== 'lparen' || !top.isFunc) {
        throw new ExprError('Unexpected "," outside a function call')
      }
      top.argCount++
      prev = tok
      continue
    }
    if (tok.t === 'rparen') {
      while (stack.length && stack[stack.length - 1].t !== 'lparen') {
        out.push(stack.pop() as RpnTok)
      }
      const top = stack.pop()
      if (!top || top.t !== 'lparen') throw new ExprError('Mismatched parentheses')
      if (top.isFunc) {
        out.push({ t: 'call', v: top.funcName, argc: top.argCount })
      }
      // Apply unary minus immediately after closing paren if present
      if (stack.length && stack[stack.length - 1].t === 'uop') {
        out.push(stack.pop() as RpnTok)
      }
      prev = tok
      continue
    }
  }
  if (pendingFunc != null) throw new ExprError(`Expected "(" after function "${pendingFunc}"`)
  while (stack.length) {
    const top = stack.pop()
    if (!top || top.t === 'lparen') throw new ExprError('Mismatched parentheses')
    out.push(top as RpnTok)
  }
  return out
}

export function evaluateExpression(expr: string, vars: Record<string, number>): number {
  const tokens = tokenize(expr)
  if (!tokens.length) throw new ExprError('Empty expression')
  const rpn = toRpn(tokens)
  const st: number[] = []

  for (const tok of rpn) {
    if (tok.t === 'num') {
      st.push(tok.v)
      continue
    }
    if (tok.t === 'id') {
      const v = vars[tok.v]
      if (!Number.isFinite(v)) throw new ExprError(`Unknown variable: "${tok.v}"`)
      st.push(v)
      continue
    }
    if (tok.t === 'uop') {
      const a = st.pop()
      if (a == null) throw new ExprError('Invalid unary operator')
      st.push(-a)
      continue
    }
    if (tok.t === 'op') {
      const b = st.pop()
      const a = st.pop()
      if (a == null || b == null) throw new ExprError('Invalid operator application')
      switch (tok.v) {
        case '+': st.push(a + b); break
        case '-': st.push(a - b); break
        case '*': st.push(a * b); break
        case '/': st.push(a / b); break
      }
      continue
    }
    if (tok.t === 'call') {
      const def = FUNCTIONS[tok.v]
      if (!def) throw new ExprError(`Unknown function: "${tok.v}"`)
      if (tok.argc !== def.arity) {
        throw new ExprError(`Function "${tok.v}" expects ${def.arity} argument${def.arity === 1 ? '' : 's'}, got ${tok.argc}`)
      }
      const args: number[] = []
      for (let k = 0; k < tok.argc; k++) {
        const v = st.pop()
        if (v == null) throw new ExprError(`Invalid arguments to "${tok.v}"`)
        args.unshift(v)
      }
      st.push(def.fn(...args))
      continue
    }
  }
  if (st.length !== 1) throw new ExprError('Invalid expression')
  const res = st[0]
  if (!Number.isFinite(res)) throw new ExprError('Expression did not evaluate to a finite number')
  return res
}
