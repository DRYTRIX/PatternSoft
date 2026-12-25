/**
 * The English names the garment library and the shape generators put into patterns: piece
 * names, edge and seam names, template names, notes written on pieces, garment names and the piece lists in the picker.
 * They stay English in the pattern (the drafting code recognises them) and are translated where
 * they are shown, so every language needs them too. Used by the translation tests and by
 * `scripts/i18n-keys.mjs --check` through them.
 */
import { BLOCKS, BLOCK_CATEGORIES, DEFAULT_BODY_MEASUREMENTS } from '../services/blocks'
import { BODY_MEASUREMENTS } from '../services/blocks/bodyMeasurements'
import { extrasFor } from '../services/blocks/accessories'
import { lengthenLines } from '../services/fitAdjustments'
import { SHAPES } from '../services/generators/catalog'
import templates from '../../public/templates/manifest.json'
import type { PatternPiece } from '../types/visual'
import { NAME_PATTERNS, nameKey } from '.'

export function dataKeys(): string[] {
  // Names of the app's own tabs (`AppLayoutContext`), numbered when there are several.
  const keys = new Set<string>([...BLOCK_CATEGORIES, 'Home', 'Settings', 'My measurements', 'Make a shape', 'Make a shape 2', 'Untitled', 'Untitled 2', 'Default', 'Layer'])
  const addPiece = (p: PatternPiece) => {
    if (p.name?.trim()) keys.add(p.name.trim())
    for (const l of Object.values(p.edgeLabels ?? {})) if (l?.trim()) keys.add(l.trim())
    for (const e of p.namedEdges ?? []) if (e.seam?.trim()) keys.add(e.seam.trim())
    for (const a of p.pieceAnnotations ?? []) if (a.text?.trim()) keys.add(a.text.trim())
    for (const l of lengthenLines(p)) keys.add(l.label)
  }
  for (const b of BLOCKS) {
    keys.add(b.name)
    for (const x of b.pieces) keys.add(x)
    for (const on of [true, false]) {
      const extras = Object.fromEntries(extrasFor(b.id).map((e) => [e.id, on]))
      for (const p of b.draft(DEFAULT_BODY_MEASUREMENTS, { seamMm: 15, hemMm: 30, extras })) addPiece(p)
    }
    for (const e of b.extras) if (e.adds) keys.add(e.adds)
  }
  for (const m of BODY_MEASUREMENTS) keys.add(m.group)
  // The templates that come with the app (`templateLibrary` translates their names).
  for (const tpl of templates.templates) keys.add(tpl.name).add(tpl.category)
  keys.add('Detail pieces')
  for (const s of SHAPES) {
    // Every option of a choice field, since one can make a different piece (a cushion's back).
    const variants = [s.defaults]
    for (const f of s.fields) {
      for (const o of f.kind === 'choice' ? (f.options ?? []) : []) variants.push({ ...s.defaults, [f.key]: o.value })
    }
    for (const values of variants) {
      try {
        addPiece(s.build(values, s.label))
      } catch {
        // a shape that can't be built with its defaults is caught by its own tests
      }
    }
  }
  // (The name patterns already have their slot: they don't go through nameKey.)
  return [...new Set([...[...keys].map(nameKey), ...NAME_PATTERNS])].sort()
}
