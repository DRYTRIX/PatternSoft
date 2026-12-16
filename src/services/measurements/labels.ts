import { t } from '../../i18n'
const LABELS: Record<string, string> = {
  neck: t('Neck'),
  chest: t('Chest'),
  waist: t('Waist'),
  hips: t('Hips'),
  seat: t('Seat'),
  shoulderToShoulder: t('Shoulder to shoulder'),
  shoulderSlope: t('Shoulder slope'),
  biceps: t('Biceps'),
  wrist: t('Wrist'),
  inseam: t('Inseam'),
  outseam: t('Outseam'),
  height: t('Height'),
}

export function labelForMeasurementKey(key: string): string {
  const k = (key ?? '').trim()
  if (!k) return ''
  return LABELS[k] ?? prettyKey(k)
}

export function prettyKey(s: string): string {
  return s
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())
}

