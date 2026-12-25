/**
 * Translations. The English text is its own key: `t('Save pattern')` shows the Dutch, French,
 * German or Spanish text when one exists and the English otherwise, so a string nobody translated
 * yet still reads fine. Values go in numbered slots: `t('{0} pieces', n)`.
 *
 * The language is chosen once, at start-up (`initI18n`, before the app's modules load), because
 * some text is worked out when a module loads (garment and shape names, help pages). Changing the
 * language in Settings restarts the window.
 *
 * Adding a language: add it to LANGUAGES, add `locales/<code>.json`, and run
 * `node scripts/i18n-keys.mjs` to see what is missing.
 */

export type Language = 'en' | 'nl' | 'fr' | 'de' | 'es'
export type LanguageSetting = Language | 'system'

export const LANGUAGES: { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
]

const SETTINGS_KEY = 'patternsoft-settings:v1'

let dict: Record<string, string> | null = null
let current: Language = 'en'

/** The language the system asks for, if PatternSoft has it; English otherwise. */
export function systemLanguage(): Language {
  try {
    const wanted = typeof navigator !== 'undefined' ? [...(navigator.languages ?? []), navigator.language] : []
    for (const w of wanted) {
      const code = (w || '').slice(0, 2).toLowerCase()
      const hit = LANGUAGES.find((l) => l.code === code)
      if (hit) return hit.code
    }
  } catch {
    // no navigator (tests): English
  }
  return 'en'
}

export function isLanguageSetting(v: unknown): v is LanguageSetting {
  return v === 'system' || LANGUAGES.some((l) => l.code === v)
}

/** The language setting saved with the other settings (read directly: this runs before React). */
export function savedLanguageSetting(): LanguageSetting {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    const lang = raw ? (JSON.parse(raw) as { language?: unknown }).language : undefined
    return isLanguageSetting(lang) ? lang : 'system'
  } catch {
    return 'system'
  }
}

export function resolveLanguage(setting: LanguageSetting): Language {
  return setting === 'system' ? systemLanguage() : setting
}

const loaders = import.meta.glob<{ default: Record<string, string> }>('./locales/*.json')

/** Loads the saved language. Call once, before the rest of the app is imported. */
export async function initI18n(setting: LanguageSetting = savedLanguageSetting()): Promise<Language> {
  const lang = resolveLanguage(setting)
  const load = loaders[`./locales/${lang}.json`]
  if (lang !== 'en' && load) {
    try {
      setDictionary(lang, (await load()).default)
    } catch {
      setDictionary('en', null)
    }
  } else {
    setDictionary('en', null)
  }
  return current
}

/** Sets the translations directly (tests, and initI18n). */
export function setDictionary(lang: Language, d: Record<string, string> | null): void {
  current = d ? lang : 'en'
  dict = d
  if (typeof document !== 'undefined') document.documentElement.lang = current
}

export function currentLanguage(): Language {
  return current
}

/** The BCP 47 tag for number and date formatting. */
export function currentLocale(): string {
  return { en: 'en-GB', nl: 'nl-BE', fr: 'fr-BE', de: 'de-DE', es: 'es-ES' }[current]
}

/**
 * A number as people write it in the current language: "2,5" in Dutch, French, German and Spanish, "2.5"
 * in English. Takes a number or text with numbers in it ("2.5 cm", "1.25–1.5"); only points
 * between digits change. Never for files read by machines.
 */
export function decimal(value: number | string): string {
  const s = String(value)
  return current === 'en' ? s : s.replace(/(\d)\.(\d)/g, '$1,$2')
}

function fill(text: string, values: unknown[], localNumbers: boolean): string {
  if (!values.length) return text
  return text.replace(/\{(\d+)\}/g, (m, i: string) => {
    const v = values[Number(i)]
    if (v === undefined) return m
    return localNumbers && typeof v === 'number' ? decimal(v) : String(v)
  })
}

/**
 * The text in the current language. `{0}`, `{1}`… are replaced by the values that follow;
 * numbers among them get the language's decimal separator.
 */
export function t(text: string, ...values: unknown[]): string {
  return fill((dict && dict[text]) || text, values, true)
}

/** The same, always in English: for files read by machines, such as DXF for cutting rooms. */
export function en(text: string, ...values: unknown[]): string {
  return fill(text, values, false)
}

/**
 * A name that came from the pattern itself (a piece, an edge, a note on a piece). The library's
 * English names translate, numbers included ("Invisible zip 20 cm" through the key
 * "Invisible zip {0} cm"); anything people typed themselves shows as it is.
 */
export function tName(text: string): string {
  if (!dict || !text) return text
  const exact = dict[text]
  if (exact) return exact
  const nums: string[] = []
  const key = text.replace(/\d+(?:[.,]\d+)?/g, (m) => `{${nums.push(m) - 1}}`)
  if (nums.length && dict[key]) return t(key, ...nums.map((n) => decimal(n)))
  // A name made from another one ("Bodice front neck facing", "Skirt front lining", "Sleeve copy"):
  // the made part translates, and the name it was made from too.
  for (const pattern of NAME_PATTERNS) {
    const [before, after] = pattern.split('{0}')
    if (text.length <= before.length + after.length || !text.startsWith(before) || !text.endsWith(after)) continue
    const translated = dict[pattern]
    if (!translated) continue
    const inner = tName(text.slice(before.length, text.length - after.length))
    // Inside the sentence (not at its start) a name starts with a small letter, except in German.
    return t(pattern, translated.startsWith('{0}') ? inner : inSentence(inner))
  }
  return text
}

/**
 * Names the app makes from other names. Longest first: "{0} neck facing" before "{0} facing".
 */
export const NAME_PATTERNS = [
  '{0} all-in-one facing',
  '{0} armhole facing',
  '{0} neck facing',
  '{0} waist facing',
  '{0} hem facing',
  '{0} facing',
  '{0} lining',
  '{0} (mirrored)',
  '{0} (copy)',
  '{0} copy',
]

/** The pattern of a library name with numbers in it, as it is kept in the translations. */
export function nameKey(text: string): string {
  let i = 0
  return text.replace(/\d+(?:[.,]\d+)?/g, () => `{${i++}}`)
}

/** A name used inside a sentence: lower case, except in German, where nouns keep their capital. */
export function inSentence(name: string): string {
  return current === 'de' ? name : name.charAt(0).toLowerCase() + name.slice(1)
}

/** One or many: `tn(n, '{0} piece', '{0} pieces')`. */
export function tn(n: number, one: string, many: string, ...values: unknown[]): string {
  return t(n === 1 ? one : many, n, ...values)
}
