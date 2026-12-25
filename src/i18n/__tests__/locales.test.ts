import { afterEach, describe, expect, it } from 'vitest'
import { fabrics } from '../../../public/fabrics.json'
import { extractKeys, loadLocale } from '../../../scripts/i18n-keys.mjs'
import { dataKeys } from '../dataKeys'
import { decimal, en, inSentence, LANGUAGES, setDictionary, t, tn, tName } from '..'
import { formatLengthMm } from '../../utils/units'
import { formatLengthForInput, parseLengthToMm } from '../../utils/lengthInput'
import { formatFabricLength } from '../../services/layout/cutting'

const codes = LANGUAGES.map((l) => l.code).filter((c) => c !== 'en')
const extracted = extractKeys()
const used = new Set([...extracted, ...dataKeys()])
const slots = (s: string) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join(' ')
const edges = (s: string) => [/^\s*/.exec(s)![0], /\s*$/.exec(s)![0]]

it('includes every fabric name in the translation key check', () => {
  expect(extracted).toEqual(expect.arrayContaining(fabrics.map((fabric) => fabric.name)))
})

describe.each(codes)('%s translation', (code) => {
  const dict = loadLocale(code)

  it('covers every text the app shows', () => {
    expect([...used].filter((k) => !dict[k])).toEqual([])
  })

  it('has no texts the app no longer uses', () => {
    expect(Object.keys(dict).filter((k) => !used.has(k))).toEqual([])
  })

  it('keeps every {n} slot of the English', () => {
    expect(Object.entries(dict).filter(([k, v]) => slots(k) !== slots(v)).map(([k]) => k)).toEqual([])
  })

  it('keeps the spaces around fragments that are joined to other text', () => {
    const off = Object.entries(dict).filter(([k, v]) => edges(k).join('|') !== edges(v).join('|'))
    expect(off.map(([k]) => k)).toEqual([])
  })
})

describe('t, tn and tName', () => {
  afterEach(() => setDictionary('en', null))

  it('falls back to the English and fills the slots', () => {
    expect(t('Page {0} of {1}', 2, 5)).toBe('Page 2 of 5')
    expect(t('Never translated')).toBe('Never translated')
  })

  it('uses the dictionary of the language', () => {
    setDictionary('nl', { 'Page {0} of {1}': 'Pagina {0} van {1}' })
    expect(t('Page {0} of {1}', 2, 5)).toBe('Pagina 2 van 5')
  })

  it('picks one or many', () => {
    setDictionary('nl', { '{0} thing to check': '{0} punt om na te kijken', '{0} things to check': '{0} punten om na te kijken' })
    expect(tn(1, '{0} thing to check', '{0} things to check')).toBe('1 punt om na te kijken')
    expect(tn(3, '{0} thing to check', '{0} things to check')).toBe('3 punten om na te kijken')
  })

  it('translates library names, numbers included, and leaves typed names alone', () => {
    setDictionary('fr', { 'Invisible zip {0} cm': 'Fermeture invisible {0} cm', Sleeve: 'Manche' })
    expect(tName('Sleeve')).toBe('Manche')
    expect(tName('Invisible zip 20 cm')).toBe('Fermeture invisible 20 cm')
    expect(tName('My own piece 3')).toBe('My own piece 3')
  })

  it('lowercases names inside a sentence, except in German', () => {
    setDictionary('nl', {})
    expect(inSentence('Zijnaad')).toBe('zijnaad')
    setDictionary('de', {})
    expect(inSentence('Seitennaht')).toBe('Seitennaht')
  })

  it('writes decimals the way the language does, and leaves English and whole numbers alone', () => {
    expect(decimal(2.5)).toBe('2.5')
    setDictionary('nl', { 'Seam allowance {0} cm': 'Naadwaarde {0} cm' })
    expect(decimal(2.5)).toBe('2,5')
    expect(decimal('1.25–1.5 m')).toBe('1,25–1,5 m')
    expect(decimal(1200)).toBe('1200')
    expect(t('Seam allowance {0} cm', 1.5)).toBe('Naadwaarde 1,5 cm')
    expect(en('Seam allowance {0} cm', 1.5)).toBe('Seam allowance 1.5 cm')
    expect(formatLengthMm(305, 'cm', 1)).toBe('30,5 cm')
    expect(formatLengthForInput(206, 'cm')).toBe('20,6')
    expect(parseLengthToMm(formatLengthForInput(206, 'cm'), 'cm')).toBeCloseTo(206)
    expect(formatFabricLength(1250, 'cm')).toBe('1,3 m')
  })

  it('translates names made from other names: facings, linings, copies', () => {
    setDictionary('nl', { 'Bodice front': 'Lijfje voor', '{0} neck facing': 'Halsbeleg {0}', '{0} copy': '{0} kopie', '{0} facing': 'Beleg {0}' })
    expect(tName('Bodice front neck facing')).toBe('Halsbeleg lijfje voor')
    expect(tName('Bodice front neck facing copy')).toBe('Halsbeleg lijfje voor kopie')
    // A typed name keeps its own words; only the made part translates.
    expect(tName('My yoke facing')).toBe('Beleg my yoke')
    expect(tName('Interfacing')).toBe('Interfacing')
    setDictionary('de', { 'Bodice front': 'Oberteil vorne', '{0} neck facing': 'Halsbeleg {0}' })
    expect(tName('Bodice front neck facing')).toBe('Halsbeleg Oberteil vorne')
  })
})
