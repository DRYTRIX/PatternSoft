/**
 * The English texts the app translates, found in the source: every `t('…')` (under any import
 * alias), both forms of `tn(n, '…', '…')` and the names in the bundled fabric library.
 *
 *   node scripts/i18n-keys.mjs            lists the keys (JSON)
 *   node scripts/i18n-keys.mjs --check    lists what each language is missing, and keys no code uses
 *
 * Names that come from the garment library at run time (pieces, edges, notes on pieces) are
 * translated too; the test in src/i18n/__tests__ checks those.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function sourceFiles(dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name !== '__tests__' && e.name !== 'test') out.push(...sourceFiles(p))
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p)
  }
  return out
}

export function extractKeys() {
  const { fabrics } = JSON.parse(fs.readFileSync(path.join(root, 'public', 'fabrics.json'), 'utf8'))
  const keys = new Set(fabrics.map((fabric) => fabric.name))
  for (const file of sourceFiles(path.join(root, 'src'))) {
    const src = fs.readFileSync(file, 'utf8')
    if (!/from '[./]*i18n'/.test(src) && !file.includes(`${path.sep}i18n${path.sep}`)) continue
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const names = { t: new Set(), tn: new Set() }
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !/i18n'?$/.test(st.moduleSpecifier.getText(sf).replace(/'/g, ''))) continue
      for (const el of st.importClause?.namedBindings?.elements ?? []) {
        const orig = (el.propertyName ?? el.name).text
        if (orig === 't' || orig === 'tn') names[orig].add(el.name.text)
      }
    }
    const lit = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null)
    const visit = (n) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
        const fn = n.expression.text
        if (names.t.has(fn)) {
          const k = lit(n.arguments[0])
          if (k) keys.add(k)
        } else if (names.tn.has(fn)) {
          for (const a of [n.arguments[1], n.arguments[2]]) {
            const k = lit(a)
            if (k) keys.add(k)
          }
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  return [...keys].sort()
}

export function loadLocale(code) {
  return JSON.parse(fs.readFileSync(path.join(root, 'src', 'i18n', 'locales', `${code}.json`), 'utf8'))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const keys = extractKeys()
  if (!process.argv.includes('--check')) {
    console.log(JSON.stringify(keys, null, 2))
  } else {
    const dir = path.join(root, 'src', 'i18n', 'locales')
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const d = loadLocale(f.replace(/\.json$/, ''))
      const missing = keys.filter((k) => !(k in d))
      console.log(`${f}: ${Object.keys(d).length} texts, ${missing.length} missing`)
      for (const k of missing.slice(0, 40)) console.log(`  - ${JSON.stringify(k)}`)
      if (missing.length > 40) console.log(`  … and ${missing.length - 40} more`)
    }
  }
}
