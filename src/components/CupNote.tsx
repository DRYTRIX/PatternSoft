import { cupFromMeasurements, type BodyMeasurements } from '../services/blocks'

/** What the bust/high-bust difference means for the bodice draft. */
export function CupNote({ m }: { m: BodyMeasurements }) {
  const { cup, diffMm } = cupFromMeasurements(m)
  const a = /^[AEF]/.test(cup) ? 'an' : 'a'
  const big = diffMm > 50 + 12
  const small = diffMm < 50 - 12
  return (
    <p
      className="text-xs"
      style={{
        marginTop: 4,
        color: big || small ? 'var(--color-accent)' : 'var(--color-text-muted)',
      }}
    >
      {big
        ? `About ${a} ${cup} cup: bodices get a full bust adjustment, with extra room and a deeper dart at the front only.`
        : small
          ? `About ${a} ${cup} cup: bodices get a little less room at the front (small bust adjustment).`
          : `About ${a} ${cup} cup, the cup standard patterns use. No bust adjustment needed.`}
    </p>
  )
}
