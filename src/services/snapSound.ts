/**
 * The optional snap sound (Settings → Drawing): a short, quiet tick when the pointer snaps to a
 * point, so you can feel a snap without watching the marker. Made with Web Audio, no sound file.
 */

let ctx: AudioContext | null = null
let lastAt = 0
/** Ticks closer together than this merge into one, so a fast drag over the grid doesn't buzz. */
export const MIN_TICK_GAP_MS = 60

function audio(): AudioContext | null {
  if (ctx) return ctx
  const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext
  if (!Ctor) return null
  try {
    ctx = new Ctor()
  } catch {
    return null
  }
  return ctx
}

/** Plays the tick, unless one just played. Returns whether it played. */
export function playSnapTick(now = performance.now()): boolean {
  if (now - lastAt < MIN_TICK_GAP_MS) return false
  const ac = audio()
  if (!ac) return false
  lastAt = now
  if (ac.state === 'suspended') void ac.resume().catch(() => undefined)
  const t0 = ac.currentTime
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(1600, t0)
  osc.frequency.exponentialRampToValueAtTime(900, t0 + 0.03)
  gain.gain.setValueAtTime(0.06, t0)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04)
  osc.connect(gain).connect(ac.destination)
  osc.start(t0)
  osc.stop(t0 + 0.045)
  return true
}

/** Whether moving the snap marker from `prev` to `next` should tick: a new snap, not a release. */
export function isNewSnap(prev: { x: number; y: number } | null, next: { x: number; y: number } | null): boolean {
  if (!next) return false
  if (!prev) return true
  return Math.abs(prev.x - next.x) > 1e-6 || Math.abs(prev.y - next.y) > 1e-6
}

/** Forgets the last tick and the audio context (tests). */
export function resetSnapSound(): void {
  lastAt = 0
  ctx = null
}
