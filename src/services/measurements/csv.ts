export interface CsvTable {
  headers: string[]
  rows: string[][]
}

function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let i = 0
  let inQuotes = false
  while (i < line.length) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        const next = line[i + 1]
        if (next === '"') {
          cur += '"'
          i += 2
          continue
        }
        inQuotes = false
        i++
        continue
      }
      cur += ch
      i++
      continue
    }
    if (ch === '"') {
      inQuotes = true
      i++
      continue
    }
    if (ch === ',') {
      out.push(cur)
      cur = ''
      i++
      continue
    }
    cur += ch
    i++
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

export function parseCsv(text: string): CsvTable {
  const raw = String(text ?? '')
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0)
  if (lines.length === 0) throw new Error('CSV is empty')
  const headers = parseCsvLine(lines[0])
  if (headers.length < 2) throw new Error('CSV must have at least 2 columns')
  const rows = lines.slice(1).map(parseCsvLine)
  return { headers, rows }
}

