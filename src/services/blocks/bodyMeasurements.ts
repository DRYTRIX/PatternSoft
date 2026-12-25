/**
 * Personal body measurements used to draft blocks (skirt, bodice, sleeve) that fit one
 * specific person — the core workflow for someone sewing for themselves. All values in mm;
 * the UI converts to/from the user's display unit.
 *
 * Persisted to localStorage (one profile per "person", e.g. "Me", "Mum") rather than the
 * Measurement Manager's formula tables: these are plain body measurements a sewist takes
 * with a tape measure, and the block wizard needs them instantly with no async store.
 */

import { t } from '../../i18n'
export type BodyMeasurementKey =
  | 'bust'
  | 'highBust'
  | 'waist'
  | 'hip'
  | 'waistToHip'
  | 'skirtLength'
  | 'napeToWaist'
  | 'shoulder'
  | 'neck'
  | 'upperArm'
  | 'wrist'
  | 'armLength'
  | 'crotchDepth'
  | 'outseam'

export type BodyMeasurements = Record<BodyMeasurementKey, number>

export interface BodyMeasurementInfo {
  key: BodyMeasurementKey
  label: string
  /** One-line "how to measure" hint, written for someone holding a tape measure. */
  howTo: string
  /** Plausible range in mm, used for gentle warnings (not hard validation). */
  minMm: number
  maxMm: number
  group: 'Around the body' | 'Lengths' | 'Arms & shoulders'
}

export const BODY_MEASUREMENTS: BodyMeasurementInfo[] = [
  { key: 'bust', label: t('Bust'), howTo: t('Around the fullest part of the bust, tape level across the back.'), minMm: 600, maxMm: 1700, group: 'Around the body' },
  { key: 'highBust', label: t('High bust'), howTo: t('Around the chest under the arms, above the bust, tape high across the back.'), minMm: 600, maxMm: 1600, group: 'Around the body' },
  { key: 'waist', label: t('Waist'), howTo: t('Around your natural waist — the narrowest part, where you bend sideways.'), minMm: 450, maxMm: 1600, group: 'Around the body' },
  { key: 'hip', label: t('Hip'), howTo: t('Around the fullest part of the hips and seat, feet together.'), minMm: 650, maxMm: 1800, group: 'Around the body' },
  { key: 'neck', label: t('Neck'), howTo: t('Around the base of the neck, over the collarbone notch.'), minMm: 280, maxMm: 550, group: 'Around the body' },
  { key: 'waistToHip', label: t('Waist to hip'), howTo: t('At the side, from the waist down to the fullest part of the hip.'), minMm: 120, maxMm: 320, group: 'Lengths' },
  { key: 'skirtLength', label: t('Skirt length'), howTo: t('At the side, from the waist down to where you want the hem.'), minMm: 250, maxMm: 1200, group: 'Lengths' },
  { key: 'crotchDepth', label: t('Body rise'), howTo: t('Sit straight on a hard chair: at the side, from the waist down to the seat of the chair.'), minMm: 200, maxMm: 400, group: 'Lengths' },
  { key: 'outseam', label: t('Waist to ankle'), howTo: t('At the side, from the waist down to the ankle bone (where trousers end).'), minMm: 750, maxMm: 1250, group: 'Lengths' },
  { key: 'napeToWaist', label: t('Back waist length'), howTo: t('Down the spine, from the bone at the base of the neck to the waist.'), minMm: 320, maxMm: 520, group: 'Lengths' },
  { key: 'shoulder', label: t('Shoulder'), howTo: t('From the base of the neck to the shoulder bone, along the top of one shoulder.'), minMm: 90, maxMm: 180, group: 'Arms & shoulders' },
  { key: 'upperArm', label: t('Upper arm'), howTo: t('Around the fullest part of the upper arm, arm relaxed.'), minMm: 200, maxMm: 500, group: 'Arms & shoulders' },
  { key: 'wrist', label: t('Wrist'), howTo: t('Around the wrist bone.'), minMm: 120, maxMm: 250, group: 'Arms & shoulders' },
  { key: 'armLength', label: t('Arm length'), howTo: t('From the shoulder bone, over a slightly bent elbow, to the wrist bone.'), minMm: 450, maxMm: 720, group: 'Arms & shoulders' },
]

export const BODY_MEASUREMENT_INFO: Record<BodyMeasurementKey, BodyMeasurementInfo> = Object.fromEntries(
  BODY_MEASUREMENTS.map((m) => [m.key, m])
) as Record<BodyMeasurementKey, BodyMeasurementInfo>

/**
 * Standard-size starting points (EU 34–54 / UK 6–26), so nobody faces a blank form. Up to 44 the
 * girths grow 4 cm a size, from 44 on 6 cm, as in common European size charts.
 */
/** Women's sizes: UK = EU − 28 and US = UK − 4 (EU 36 = UK 8 = US 4). */
export const STANDARD_SIZES: { id: string; label: string; m: BodyMeasurements }[] = [
  { id: '34', label: t('EU 34 · UK 6 · US 2'), m: { bust: 800, highBust: 750, waist: 620, hip: 860, waistToHip: 197, skirtLength: 600, napeToWaist: 395, shoulder: 116, neck: 340, upperArm: 248, wrist: 145, armLength: 575, crotchDepth: 260, outseam: 995 } },
  { id: '36', label: t('EU 36 · UK 8 · US 4'), m: { bust: 840, highBust: 790, waist: 660, hip: 900, waistToHip: 200, skirtLength: 600, napeToWaist: 400, shoulder: 118, neck: 350, upperArm: 260, wrist: 150, armLength: 580, crotchDepth: 265, outseam: 1000 } },
  { id: '38', label: t('EU 38 · UK 10 · US 6'), m: { bust: 880, highBust: 830, waist: 700, hip: 940, waistToHip: 203, skirtLength: 600, napeToWaist: 405, shoulder: 120, neck: 360, upperArm: 272, wrist: 155, armLength: 585, crotchDepth: 270, outseam: 1005 } },
  { id: '40', label: t('EU 40 · UK 12 · US 8'), m: { bust: 920, highBust: 870, waist: 740, hip: 980, waistToHip: 206, skirtLength: 600, napeToWaist: 410, shoulder: 122, neck: 370, upperArm: 284, wrist: 160, armLength: 590, crotchDepth: 275, outseam: 1010 } },
  { id: '42', label: t('EU 42 · UK 14 · US 10'), m: { bust: 960, highBust: 910, waist: 780, hip: 1020, waistToHip: 209, skirtLength: 600, napeToWaist: 415, shoulder: 124, neck: 380, upperArm: 296, wrist: 165, armLength: 595, crotchDepth: 280, outseam: 1015 } },
  { id: '44', label: t('EU 44 · UK 16 · US 12'), m: { bust: 1000, highBust: 950, waist: 820, hip: 1060, waistToHip: 212, skirtLength: 600, napeToWaist: 420, shoulder: 126, neck: 390, upperArm: 308, wrist: 170, armLength: 600, crotchDepth: 285, outseam: 1020 } },
  { id: '46', label: t('EU 46 · UK 18 · US 14'), m: { bust: 1060, highBust: 1010, waist: 880, hip: 1120, waistToHip: 215, skirtLength: 600, napeToWaist: 425, shoulder: 128, neck: 400, upperArm: 324, wrist: 175, armLength: 600, crotchDepth: 290, outseam: 1025 } },
  { id: '48', label: t('EU 48 · UK 20 · US 16'), m: { bust: 1120, highBust: 1070, waist: 940, hip: 1180, waistToHip: 218, skirtLength: 600, napeToWaist: 430, shoulder: 130, neck: 410, upperArm: 340, wrist: 180, armLength: 600, crotchDepth: 295, outseam: 1030 } },
  { id: '50', label: t('EU 50 · UK 22 · US 18'), m: { bust: 1180, highBust: 1130, waist: 1000, hip: 1240, waistToHip: 221, skirtLength: 600, napeToWaist: 435, shoulder: 132, neck: 420, upperArm: 356, wrist: 185, armLength: 600, crotchDepth: 300, outseam: 1035 } },
  { id: '52', label: t('EU 52 · UK 24 · US 20'), m: { bust: 1240, highBust: 1190, waist: 1060, hip: 1300, waistToHip: 224, skirtLength: 600, napeToWaist: 440, shoulder: 134, neck: 430, upperArm: 372, wrist: 190, armLength: 600, crotchDepth: 305, outseam: 1040 } },
  { id: '54', label: t('EU 54 · UK 26 · US 22'), m: { bust: 1300, highBust: 1250, waist: 1120, hip: 1360, waistToHip: 227, skirtLength: 600, napeToWaist: 445, shoulder: 136, neck: 440, upperArm: 388, wrist: 195, armLength: 600, crotchDepth: 310, outseam: 1045 } },
]

/** The standard size with this id (EU 34–54); EU 40, the middle of the range, when there is none. */
export function standardSize(id: string): (typeof STANDARD_SIZES)[number] {
  return STANDARD_SIZES.find((s) => s.id === id) ?? STANDARD_SIZES.find((s) => s.id === '40')!
}

export const DEFAULT_BODY_MEASUREMENTS: BodyMeasurements = { ...standardSize('40').m }

/** Bust minus high bust that standard patterns (and these blocks) assume: a B cup. */
export const STANDARD_CUP_DIFF_MM = 50

/** Profiles saved before high bust was asked for: assume the standard (B-cup) difference. */
function withHighBust(m: BodyMeasurements, saved: Partial<BodyMeasurements>): BodyMeasurements {
  return saved.highBust ? m : { ...m, highBust: m.bust - STANDARD_CUP_DIFF_MM }
}

/**
 * Cup size in sewing terms (bust minus high bust, 1 inch per cup: A = 1", B = 2", C = 3", ...).
 * Pattern blocks are drafted for B; a bigger difference gets a full bust adjustment.
 */
export function cupFromMeasurements(m: Pick<BodyMeasurements, 'bust' | 'highBust'>): { cup: string; diffMm: number } {
  const diffMm = m.bust - m.highBust
  const steps = Math.round(diffMm / 25.4)
  const cups = ['AA', 'A', 'B', 'C', 'D', 'DD', 'E', 'F', 'G', 'H']
  return { cup: cups[Math.max(0, Math.min(cups.length - 1, steps))], diffMm }
}

/**
 * Sets one measurement. High bust follows the bust while it is still at the standard
 * difference (never measured), so a bigger bust alone doesn't read as a bigger cup.
 */
export function withMeasurement(m: BodyMeasurements, key: BodyMeasurementKey, mm: number): BodyMeasurements {
  if (key === 'bust' && Math.abs(m.bust - m.highBust - STANDARD_CUP_DIFF_MM) < 0.5) {
    return { ...m, bust: mm, highBust: mm - STANDARD_CUP_DIFF_MM }
  }
  return { ...m, [key]: mm }
}

export interface MeasurementWarning {
  key: BodyMeasurementKey
  message: string
}

/** Gentle plausibility checks — catches typos (e.g. cm typed into an mm field), never blocks. */
export function checkBodyMeasurements(m: BodyMeasurements): MeasurementWarning[] {
  const out: MeasurementWarning[] = []
  for (const info of BODY_MEASUREMENTS) {
    const v = m[info.key]
    if (!Number.isFinite(v) || v <= 0) {
      out.push({ key: info.key, message: t('{0} is missing.', info.label) })
    } else if (v < info.minMm || v > info.maxMm) {
      out.push({ key: info.key, message: t('{0} looks unusual — double-check the unit.', info.label) })
    }
  }
  if (m.waist > m.hip + 150) out.push({ key: 'waist', message: t('Waist is much larger than hip — is that right?') })
  if (m.highBust > m.bust + 20) out.push({ key: 'highBust', message: t('High bust is usually smaller than the full bust — check both.') })
  if (m.outseam > 0 && m.crotchDepth > 0 && m.outseam < m.crotchDepth + 350)
    out.push({ key: 'outseam', message: t('Waist to ankle is usually much longer than the body rise — check both.') })
  return out
}

// --- Persistence -----------------------------------------------------------------------

export interface BodyProfile {
  id: string
  name: string
  measurements: BodyMeasurements
  updatedAt: string
}

const STORAGE_KEY = 'patternsoft-body-profiles:v1'
/** Fired on window after profiles are saved, so views showing them can refresh. */
export const BODY_PROFILES_CHANGED_EVENT = 'patternsoft-body-profiles-changed'

export function loadBodyProfiles(): BodyProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as BodyProfile[]
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((p) => p && typeof p.id === 'string' && p.measurements)
      .map((p) => ({ ...p, measurements: withHighBust({ ...DEFAULT_BODY_MEASUREMENTS, ...p.measurements }, p.measurements) }))
  } catch {
    return []
  }
}

export function saveBodyProfiles(profiles: BodyProfile[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles))
    window.dispatchEvent(new Event(BODY_PROFILES_CHANGED_EVENT))
  } catch {
    // storage full / unavailable — measurements still work for this session
  }
}

export function upsertBodyProfile(profile: BodyProfile): BodyProfile[] {
  const list = loadBodyProfiles()
  const idx = list.findIndex((p) => p.id === profile.id)
  const next = idx >= 0 ? list.map((p, i) => (i === idx ? profile : p)) : [...list, profile]
  saveBodyProfiles(next)
  return next
}

export function createBodyProfileId(): string {
  return `body-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}
