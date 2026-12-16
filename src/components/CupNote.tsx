import { cupFromMeasurements, type BodyMeasurements } from '../services/blocks'
import { t } from '../i18n'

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
        ? t('About {0} {1} cup: bodices get a full bust adjustment, with extra room and a deeper dart at the front only.', a, cup)
        : small
          ? t('About {0} {1} cup: bodices get a little less room at the front (small bust adjustment).', a, cup)
          : t('About {0} {1} cup, the cup standard patterns use. No bust adjustment needed.', a, cup)}
    </p>
  )
}
