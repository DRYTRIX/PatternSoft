const INVALID = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*'])
// Names Windows refuses as file names, whatever the extension.
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/**
 * A file name stem that works on Windows, macOS and Linux: characters that are not allowed in
 * file names become `_`, runs of whitespace collapse, and trailing dots/spaces are dropped.
 * Letters, digits, accents and other Unicode are kept as typed.
 */
export function safeFileStem(input: string | null | undefined, fallback = 'pattern', maxLength = 80): string {
  let out = ''
  for (const ch of (input ?? '').trim()) {
    const code = ch.codePointAt(0) ?? 0
    out += code < 32 || code === 127 || INVALID.has(ch) ? '_' : ch
  }
  out = out.replace(/\s+/g, ' ').slice(0, maxLength).replace(/[. ]+$/, '').trim()
  if (!out) return fallback
  return RESERVED.test(out) ? `_${out}` : out
}
