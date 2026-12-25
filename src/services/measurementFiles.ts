/**
 * Body measurement files: read the individual measurement files of Seamly2D and Valentina
 * (`.smis`, `.vit`), FreeSewing measurements sets (JSON or YAML) and simple CSV tables, and write
 * a person's measurements back out as a Seamly2D file or a CSV.
 *
 * Only the measurements PatternSoft drafts with are taken; everything else in a file is listed
 * as skipped, so the user sees what was not used. All values are stored in mm.
 */

import {
  BODY_MEASUREMENTS,
  type BodyMeasurementKey,
  type BodyMeasurements,
} from './blocks/bodyMeasurements'
import { t } from '../i18n'

export type FileUnit = 'mm' | 'cm' | 'in'

const MM_PER: Record<FileUnit, number> = { mm: 1, cm: 10, in: 25.4 }

/**
 * Seamly2D / Valentina names for each measurement (their known-measurement list). The first name
 * is the one written on export; the others are read too. `skirtLength` has no standard name, so it
 * goes out as a custom `@skirt_length` measurement.
 */
const SEAMLY_NAMES: Record<BodyMeasurementKey, string[]> = {
  bust: ['bust_circ'],
  highBust: ['highbust_circ'],
  waist: ['waist_circ'],
  hip: ['hip_circ'],
  neck: ['neck_circ'],
  waistToHip: ['height_waist_side_to_hip'],
  skirtLength: ['@skirt_length'],
  crotchDepth: ['rise_length_side_sitting'],
  outseam: ['leg_waist_side_to_ankle'],
  napeToWaist: ['neck_back_to_waist_b'],
  shoulder: ['shoulder_length'],
  upperArm: ['arm_upper_circ'],
  wrist: ['arm_wrist_circ'],
  armLength: ['arm_shoulder_tip_to_wrist'],
}

/**
 * FreeSewing names (`packages/config/src/measurements.mjs` in github.com/freesewing/freesewing)
 * for the measurements that mean the same as PatternSoft's, going by FreeSewing's measuring
 * guides (freesewing.org/docs/measurements). FreeSewing's `chest` is the full bust and `seat` the
 * fullest part of the hips; its `hips` is taken at the hip bones, higher up, so it isn't used. It
 * has no waist-to-ankle, nape-to-waist (`hpsToWaistBack` starts at the side of the neck) or
 * shoulder length, so those are left out rather than guessed.
 */
const FREESEWING_NAMES: Partial<Record<BodyMeasurementKey, string>> = {
  bust: 'chest',
  highBust: 'highBust',
  waist: 'waist',
  hip: 'seat',
  neck: 'neck',
  waistToHip: 'waistToSeat',
  crotchDepth: 'crotchDepth',
  upperArm: 'biceps',
  wrist: 'wrist',
  armLength: 'shoulderToWrist',
}

/** Plain names accepted in CSV files, besides the Seamly names and the English labels. */
const CSV_ALIASES: Record<BodyMeasurementKey, string[]> = {
  bust: ['bust', 'chest', 'full bust'],
  highBust: ['high bust', 'highbust', 'upper bust', 'upper chest'],
  waist: ['waist'],
  hip: ['hip', 'hips', 'full hip', 'seat'],
  neck: ['neck', 'neck base'],
  waistToHip: ['waist to hip', 'hip depth'],
  skirtLength: ['skirt length'],
  crotchDepth: ['body rise', 'crotch depth', 'rise', 'seated rise'],
  outseam: ['waist to ankle', 'outseam', 'outside leg'],
  napeToWaist: ['back waist length', 'nape to waist', 'back length'],
  shoulder: ['shoulder', 'shoulder length'],
  upperArm: ['upper arm', 'bicep', 'biceps'],
  wrist: ['wrist'],
  armLength: ['arm length', 'sleeve length'],
}

function normalise(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[_\-\s]+/g, ' ')
}

function nameMap(): Map<string, BodyMeasurementKey> {
  const map = new Map<string, BodyMeasurementKey>()
  for (const info of BODY_MEASUREMENTS) {
    const k = info.key
    // The label is in the app's language, so a CSV written by PatternSoft in Dutch reads back too.
    for (const n of [k, info.label, ...SEAMLY_NAMES[k], ...CSV_ALIASES[k]]) map.set(normalise(n), k)
  }
  return map
}

/** The PatternSoft measurement a name in a file stands for, if any. */
export function measurementForName(name: string): BodyMeasurementKey | null {
  return nameMap().get(normalise(name)) ?? null
}

export interface ImportedMeasurements {
  /** The person's name from the file, or null when it has none. */
  name: string | null
  /** The measurements found, in mm. Missing ones are left out. */
  measurements: Partial<BodyMeasurements>
  /** Names in the file that PatternSoft does not use (or whose value is not a number). */
  skipped: string[]
  unit: FileUnit
}

export class MeasurementFileError extends Error {}

function parseUnit(raw: string | null | undefined): FileUnit | null {
  const u = (raw ?? '').trim().toLowerCase()
  if (u === 'mm' || u === 'cm') return u
  if (u === 'in' || u === 'inch' || u === 'inches' || u === '"') return 'in'
  return null
}

/** "92", "92.5" or "92,5" → 92.5; anything else (a formula, text) → NaN. */
function parseNumber(raw: string | null | undefined): number {
  const s = (raw ?? '').trim().replace(',', '.')
  return /^[-+]?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN
}

/** Reads a Seamly2D `.smis` or Valentina `.vit` individual measurement file. */
export function parseSeamlyMeasurements(xml: string): ImportedMeasurements {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const root = doc.documentElement
  if (!root || doc.getElementsByTagName('parsererror').length || !['vit', 'smis'].includes(root.nodeName)) {
    throw new MeasurementFileError(t('This is not a Seamly2D or Valentina measurement file.'))
  }
  const child = (name: string) => Array.from(root.children).find((c) => c.nodeName === name) ?? null
  const unit = parseUnit(child('unit')?.textContent) ?? 'cm'
  const personal = child('personal')
  const part = (name: string) => personal?.getElementsByTagName(name)[0]?.textContent?.trim() ?? ''
  const fullName = [part('given-name'), part('family-name')].filter(Boolean).join(' ')

  const measurements: Partial<BodyMeasurements> = {}
  const skipped: string[] = []
  const list = child('body-measurements')
  for (const m of Array.from(list?.getElementsByTagName('m') ?? [])) {
    const name = m.getAttribute('name') ?? ''
    const key = measurementForName(name)
    const value = parseNumber(m.getAttribute('value'))
    if (!key || !Number.isFinite(value) || value <= 0 || measurements[key] !== undefined) {
      if (name) skipped.push(name)
      continue
    }
    measurements[key] = Math.round(value * MM_PER[unit] * 10) / 10
  }
  return { name: fullName || null, measurements, skipped, unit }
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === sep) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

/**
 * Reads a CSV table with one measurement per row: name, value, and optionally a unit column.
 * The unit can also be in the value header ("value (cm)"). Semicolons work as separators too
 * (spreadsheets in comma-decimal countries), and so do decimal commas.
 * Without any unit, `fallbackUnit` (the user's display unit) is assumed.
 */
export function parseCsvMeasurements(text: string, fallbackUnit: FileUnit): ImportedMeasurements {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'))
  if (!lines.length) throw new MeasurementFileError(t('The file is empty.'))
  const sep = lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ','

  let rows = lines.map((l) => splitCsvLine(l, sep))
  let unit = fallbackUnit
  let unitCol = -1
  let seamlyCol = -1
  const header = rows[0]
  if (header.length >= 2 && !Number.isFinite(parseNumber(header[1]))) {
    unitCol = header.findIndex((h, i) => i >= 2 && normalise(h) === 'unit')
    seamlyCol = header.findIndex((h, i) => i >= 2 && normalise(h) === 'seamly2d name')
    const inHeader = /\((mm|cm|in|inch|inches)\)/i.exec(header[1])
    unit = parseUnit(inHeader?.[1]) ?? unit
    rows = rows.slice(1)
  }

  const measurements: Partial<BodyMeasurements> = {}
  const skipped: string[] = []
  for (const row of rows) {
    const [name = '', rawValue = ''] = row
    const key = measurementForName(name) ?? (seamlyCol >= 0 ? measurementForName(row[seamlyCol] ?? '') : null)
    const rowUnit = (unitCol >= 0 ? parseUnit(row[unitCol]) : null) ?? unit
    const value = parseNumber(rawValue)
    if (!key || !Number.isFinite(value) || value <= 0 || measurements[key] !== undefined) {
      if (name) skipped.push(name)
      continue
    }
    measurements[key] = Math.round(value * MM_PER[rowUnit] * 10) / 10
  }
  return { name: null, measurements, skipped, unit }
}

type Json = { [key: string]: unknown }
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The measurements of a FreeSewing set, wherever they are in the data: a set, an export, or bare. */
function freeSewingSet(data: unknown): { name: string | null; values: Json } | null {
  if (!isObject(data)) return null
  if (isObject(data.data)) return freeSewingSet(data.data) // an API response: { result, data }
  if (Array.isArray(data.sets)) {
    // An account export: the first set that has measurements.
    for (const set of data.sets) {
      const found = freeSewingSet(set)
      if (found && Object.keys(found.values).length) return found
    }
    return null
  }
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : null
  for (const key of ['measurements', 'measies']) {
    let values = data[key]
    if (typeof values === 'string') {
      try {
        values = JSON.parse(values)
      } catch {
        values = null
      }
    }
    if (isObject(values)) return { name, values }
  }
  // Just the measurements, as in a pattern's settings.
  const known = new Set(Object.values(FREESEWING_NAMES).map((n) => n.toLowerCase()))
  return Object.keys(data).some((k) => known.has(k.toLowerCase())) ? { name: null, values: data } : null
}

/**
 * The few lines of FreeSewing's YAML that matter: top-level `name:` and the `measurements:`
 * (or `measies:`) block of `key: value` lines under it. Enough for its public set download.
 */
function parseFreeSewingYaml(text: string): Json {
  const out: Json = {}
  let block: Json | null = null
  const unquote = (v: string) => v.trim().replace(/^(['"])(.*)\1$/, '$2')
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#') || line.trim() === '---') continue
    const m = /^(\s*)([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line)
    if (!m) continue
    const [, indent, key, value] = m
    if (!indent) {
      block = null
      if ((key === 'measurements' || key === 'measies') && !value.trim()) out[key] = block = {}
      else out[key] = unquote(value)
    } else if (block) {
      block[key] = unquote(value)
    }
  }
  return out
}

/**
 * Reads a FreeSewing measurements set: the JSON or YAML that freesewing.org offers for a set, a
 * set from its API, or an account data export (the first set in it). FreeSewing stores every
 * length in mm, whatever units the set is shown in.
 */
export function parseFreeSewingMeasurements(text: string): ImportedMeasurements {
  const trimmed = text.replace(/^\uFEFF/, '').trim()
  let data: unknown
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      data = JSON.parse(trimmed)
    } catch {
      throw new MeasurementFileError(t('This is not a FreeSewing measurements file.'))
    }
  } else {
    data = parseFreeSewingYaml(trimmed)
  }
  const set = freeSewingSet(data)
  if (!set) throw new MeasurementFileError(t('This is not a FreeSewing measurements file.'))

  const byName = new Map(Object.entries(FREESEWING_NAMES).map(([k, n]) => [n.toLowerCase(), k as BodyMeasurementKey]))
  const measurements: Partial<BodyMeasurements> = {}
  const skipped: string[] = []
  for (const [name, raw] of Object.entries(set.values)) {
    const key = byName.get(name.toLowerCase())
    const value = typeof raw === 'number' ? raw : parseNumber(typeof raw === 'string' ? raw : '')
    if (!key || !Number.isFinite(value) || value <= 0 || measurements[key] !== undefined) {
      skipped.push(name)
      continue
    }
    measurements[key] = Math.round(value * 10) / 10
  }
  return { name: set.name, measurements, skipped, unit: 'mm' }
}

/** A FreeSewing set by its extension (`.json`, `.yaml`, `.yml`) or its content. */
function looksLikeFreeSewing(ext: string, text: string): boolean {
  if (ext === 'json' || ext === 'yaml' || ext === 'yml') return true
  const start = text.trimStart()
  return start.startsWith('{') || /^(author|type|measurements|measies)\s*:/m.test(text)
}

/**
 * Reads a measurement file by its extension or content: `.smis`, `.vit` (or any XML), a
 * FreeSewing set (`.json`, `.yaml`), or CSV.
 */
export function parseMeasurementFile(fileName: string, text: string, fallbackUnit: FileUnit): ImportedMeasurements {
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  const result =
    ext === 'smis' || ext === 'vit' || text.trimStart().startsWith('<')
      ? parseSeamlyMeasurements(text)
      : looksLikeFreeSewing(ext, text)
        ? parseFreeSewingMeasurements(text)
        : parseCsvMeasurements(text, fallbackUnit)
  if (!Object.keys(result.measurements).length) {
    throw new MeasurementFileError(t('No body measurements PatternSoft uses were found in the file.'))
  }
  return result
}

function round(v: number): string {
  return String(Math.round(v * 100) / 100)
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * A Valentina / Seamly2D individual measurement file (`.vit`, format 0.3.3), in cm. Seamly2D
 * opens these and converts them to its newer `.smis` format.
 */
export function toSeamlyVit(name: string, m: BodyMeasurements): string {
  const rows = BODY_MEASUREMENTS.map((info) => {
    const seamly = SEAMLY_NAMES[info.key][0]
    const value = round(m[info.key] / 10)
    return seamly.startsWith('@')
      ? `        <m description="" full_name="${xmlEscape(info.label)}" name="${seamly}" value="${value}"/>`
      : `        <m name="${seamly}" value="${value}"/>`
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<vit>',
    '    <!--Measurements exported from PatternSoft.-->',
    '    <version>0.3.3</version>',
    '    <read-only>false</read-only>',
    '    <notes/>',
    '    <unit>cm</unit>',
    '    <pm_system>998</pm_system>',
    '    <personal>',
    '        <family-name/>',
    `        ${name.trim() ? `<given-name>${xmlEscape(name.trim())}</given-name>` : '<given-name/>'}`,
    '        <birth-date>1800-01-01</birth-date>',
    '        <gender>unknown</gender>',
    '        <email/>',
    '    </personal>',
    '    <body-measurements>',
    ...rows,
    '    </body-measurements>',
    '</vit>',
    '',
  ].join('\n')
}

function csvCell(s: string): string {
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** A CSV table (measurement, value, unit, Seamly2D name) that PatternSoft and spreadsheets read back. */
export function toMeasurementCsv(m: BodyMeasurements, unit: FileUnit): string {
  const lines = ['measurement,value,unit,seamly2d_name']
  for (const info of BODY_MEASUREMENTS) {
    lines.push([csvCell(info.label), round(m[info.key] / MM_PER[unit]), unit, SEAMLY_NAMES[info.key][0]].join(','))
  }
  return `${lines.join('\n')}\n`
}

/** A file name from a person's name: "Mum" → "Mum-measurements.vit". */
export function measurementFileName(personName: string, ext: 'vit' | 'csv'): string {
  const base = personName.trim().replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '-')
  return base ? `${base}-measurements.${ext}` : `measurements.${ext}`
}
