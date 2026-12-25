// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  MeasurementFileError,
  measurementFileName,
  parseCsvMeasurements,
  parseFreeSewingMeasurements,
  parseMeasurementFile,
  parseSeamlyMeasurements,
  toMeasurementCsv,
  toSeamlyVit,
} from '../measurementFiles'
import { DEFAULT_BODY_MEASUREMENTS } from '../blocks/bodyMeasurements'

const SMIS = `<?xml version="1.0" encoding="UTF-8"?>
<smis>
    <version>0.3.4</version>
    <read-only>false</read-only>
    <notes/>
    <unit>cm</unit>
    <pm_system>998</pm_system>
    <personal>
        <family-name>Janssens</family-name>
        <given-name>An</given-name>
        <gender>female</gender>
    </personal>
    <body-measurements>
        <m name="bust_circ" value="92"/>
        <m name="waist_circ" value="74.5"/>
        <m name="hip_circ" value="99"/>
        <m name="arm_wrist_circ" value="16"/>
        <m name="head_circ" value="56"/>
        <m name="neck_circ" value="bust_circ*0.4"/>
    </body-measurements>
</smis>`

describe('Seamly2D and Valentina files', () => {
  it('reads the measurements PatternSoft uses, in mm, and lists the rest', () => {
    const r = parseSeamlyMeasurements(SMIS)
    expect(r.name).toBe('An Janssens')
    expect(r.unit).toBe('cm')
    expect(r.measurements).toEqual({ bust: 920, waist: 745, hip: 990, wrist: 160 })
    // head_circ is not used; a formula value cannot be read.
    expect(r.skipped).toEqual(['head_circ', 'neck_circ'])
  })

  it('converts mm and inch files', () => {
    const inch = SMIS.replace('<unit>cm</unit>', '<unit>inch</unit>')
    expect(parseSeamlyMeasurements(inch).measurements.bust).toBeCloseTo(92 * 25.4, 1)
    const mm = SMIS.replace('<unit>cm</unit>', '<unit>mm</unit>')
    expect(parseSeamlyMeasurements(mm).measurements.bust).toBe(92)
  })

  it('refuses XML that is not a measurement file', () => {
    expect(() => parseSeamlyMeasurements('<svg/>')).toThrow(MeasurementFileError)
    expect(() => parseSeamlyMeasurements('<vit><unclosed></vit>')).toThrow(MeasurementFileError)
  })

  it('writes a .vit file that reads back the same', () => {
    const m = { ...DEFAULT_BODY_MEASUREMENTS, bust: 935 }
    const xml = toSeamlyVit('Mum & me', m)
    expect(xml).toContain('<given-name>Mum &amp; me</given-name>')
    expect(xml).toContain('<m name="bust_circ" value="93.5"/>')
    expect(xml).toContain('name="@skirt_length"')
    const back = parseSeamlyMeasurements(xml)
    expect(back.name).toBe('Mum & me')
    expect(back.measurements).toEqual(m)
    expect(back.skipped).toEqual([])
  })
})

describe('CSV files', () => {
  it('reads names, labels and Seamly names with a unit column', () => {
    const csv = 'measurement,value,unit\nBust,36,in\nwaist_circ,74,cm\nHigh bust,880,mm\nShoe size,39,\n'
    const r = parseCsvMeasurements(csv, 'cm')
    expect(r.measurements).toEqual({ bust: 914.4, waist: 740, highBust: 880 })
    expect(r.skipped).toEqual(['Shoe size'])
  })

  it('takes the unit from the header, else the fallback; reads semicolons and decimal commas', () => {
    expect(parseCsvMeasurements('name;value (cm)\nhip;98,5', 'in').measurements).toEqual({ hip: 985 })
    expect(parseCsvMeasurements('waist,30\nhip,40', 'in').measurements).toEqual({ waist: 762, hip: 1016 })
  })

  it('writes a CSV that reads back the same, in any unit', () => {
    const m = { ...DEFAULT_BODY_MEASUREMENTS }
    for (const unit of ['mm', 'cm', 'in'] as const) {
      const back = parseCsvMeasurements(toMeasurementCsv(m, unit), 'mm').measurements
      for (const [k, v] of Object.entries(m)) expect(back[k as keyof typeof m]).toBeCloseTo(v, 0)
    }
  })
})

describe('parseMeasurementFile', () => {
  it('picks the format from the extension or the content', () => {
    expect(parseMeasurementFile('an.smis', SMIS, 'cm').measurements.bust).toBe(920)
    expect(parseMeasurementFile('an.txt', SMIS, 'cm').measurements.bust).toBe(920)
    expect(parseMeasurementFile('an.csv', 'bust,90', 'cm').measurements.bust).toBe(900)
  })

  it('fails when nothing usable is in the file', () => {
    expect(() => parseMeasurementFile('x.csv', 'shoe size,39', 'cm')).toThrow(MeasurementFileError)
    expect(() => parseMeasurementFile('x.csv', '', 'cm')).toThrow(MeasurementFileError)
  })

  it('makes safe file names', () => {
    expect(measurementFileName('Mum / Dad', 'vit')).toBe('Mum-Dad-measurements.vit')
    expect(measurementFileName('  ', 'csv')).toBe('measurements.csv')
  })
})

// A public set as freesewing.org serves it (`/sets/:id.json`, from `asPublicSet` in its backend):
// lengths in mm whatever the units, plus `shoulderSlope` in degrees.
const FREESEWING_JSON = JSON.stringify({
  author: 'FreeSewing.org',
  type: 'measurementsSet',
  about: 'Contains measurements in mm as well as metadata',
  id: 1234,
  name: 'Example person',
  notes: '',
  measurements: {
    biceps: 285,
    chest: 920,
    crotchDepth: 270,
    highBust: 870,
    hips: 860,
    hpsToWaistBack: 420,
    neck: 360,
    seat: 990,
    shoulderSlope: 13,
    shoulderToWrist: 590,
    waist: 745,
    waistToSeat: 205,
    wrist: 158,
  },
  units: 'imperial',
})

const FREESEWING_YAML = `author: FreeSewing.org
type: measurementsSet
about: Contains measurements in mm as well as metadata
id: 1234
name: 'Example person'
measurements:
  biceps: 285
  chest: 920
  seat: 990
  waist: 745
  ankle: 230
units: metric
`

describe('FreeSewing measurements sets', () => {
  it('reads the measurements PatternSoft uses from a public set, in mm, and lists the rest', () => {
    const r = parseFreeSewingMeasurements(FREESEWING_JSON)
    expect(r.name).toBe('Example person')
    expect(r.unit).toBe('mm')
    expect(r.measurements).toEqual({
      upperArm: 285,
      bust: 920,
      crotchDepth: 270,
      highBust: 870,
      neck: 360,
      hip: 990,
      armLength: 590,
      waist: 745,
      waistToHip: 205,
      wrist: 158,
    })
    // `hips` is at the hip bones (not the fullest part), `hpsToWaistBack` starts at the neck's side.
    expect(r.skipped.sort()).toEqual(['hips', 'hpsToWaistBack', 'shoulderSlope'])
  })

  it('reads the YAML download', () => {
    const r = parseFreeSewingMeasurements(FREESEWING_YAML)
    expect(r.name).toBe('Example person')
    expect(r.measurements).toEqual({ upperArm: 285, bust: 920, hip: 990, waist: 745 })
    expect(r.skipped).toEqual(['ankle'])
  })

  it('reads a set from the API, from an account export, or just the measurements', () => {
    const measies = { chest: 1000, waist: 800 }
    expect(parseFreeSewingMeasurements(JSON.stringify({ result: 'success', set: 1, data: { name: 'A', measies } })).measurements).toEqual({ bust: 1000, waist: 800 })
    const exported = { username: 'x', sets: [{ name: 'Empty', measies: {} }, { name: 'Me', measies: JSON.stringify(measies) }] }
    const r = parseFreeSewingMeasurements(JSON.stringify(exported))
    expect(r.name).toBe('Me')
    expect(r.measurements).toEqual({ bust: 1000, waist: 800 })
    expect(parseFreeSewingMeasurements(JSON.stringify(measies)).measurements).toEqual({ bust: 1000, waist: 800 })
  })

  it('refuses JSON that is not a measurements set', () => {
    expect(() => parseFreeSewingMeasurements('{"hello": "world"}')).toThrow(MeasurementFileError)
    expect(() => parseFreeSewingMeasurements('{not json')).toThrow(MeasurementFileError)
  })

  it('is picked by parseMeasurementFile from the extension or the content', () => {
    expect(parseMeasurementFile('me.json', FREESEWING_JSON, 'cm').measurements.bust).toBe(920)
    expect(parseMeasurementFile('me.yaml', FREESEWING_YAML, 'cm').measurements.hip).toBe(990)
    expect(parseMeasurementFile('download.txt', FREESEWING_JSON, 'in').measurements.waist).toBe(745)
    // A CSV is still read as a CSV.
    expect(parseMeasurementFile('me.csv', 'measurement,value (cm)\nwaist,74', 'cm').measurements.waist).toBe(740)
  })
})
