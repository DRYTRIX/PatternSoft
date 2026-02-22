const LABELS: Record<string, string> = {
  neck: 'Neck',
  chest: 'Chest',
  waist: 'Waist',
  hips: 'Hips',
  seat: 'Seat',
  shoulderToShoulder: 'Shoulder to shoulder',
  shoulderSlope: 'Shoulder slope',
  biceps: 'Biceps',
  wrist: 'Wrist',
  inseam: 'Inseam',
  outseam: 'Outseam',
  height: 'Height',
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

