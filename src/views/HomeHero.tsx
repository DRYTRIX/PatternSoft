import { useEffect, useMemo, useState } from 'react'
import { PatternPreview } from '../components/PatternPreview'
import { StartIcons } from '../components/NewDocumentModal'
import { useSettings } from '../context/SettingsContext'
import { startPattern } from '../services/startActions'
import { useAppLayout } from '../context/AppLayoutContext'
import { BLOCKS, BODY_PROFILES_CHANGED_EVENT, DEFAULT_BODY_MEASUREMENTS, loadBodyProfiles, type BlockId, type BodyProfile } from '../services/blocks'
import { formatLengthForInput } from '../utils/lengthInput'

const FEATURED: BlockId[] = ['skirt-aline', 'tee', 'trousers']

function SecondaryStart({
  icon,
  title,
  description,
  onClick,
}: {
  icon: React.ReactNode
  title: string
  description: string
  onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} className="start-option flex items-start text-left focus-outline" style={{ gap: 'var(--space-3)', padding: 'var(--space-3)' }}>
      <span className="start-option-icon" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-small font-medium" style={{ color: 'var(--color-text)' }}>
          {title}
        </span>
        <span className="block text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 2, lineHeight: 1.4 }}>
          {description}
        </span>
      </span>
    </button>
  )
}

const STEPS = [
  { n: 1, title: 'Measure', text: 'Take a few body measurements with a tape measure.' },
  { n: 2, title: 'Draft', text: 'Pick a garment — the pattern is drafted to fit you.' },
  { n: 3, title: 'Adjust', text: 'Move lines, add style, check seams match.' },
  { n: 4, title: 'Print', text: 'Print on A4 or Letter at home and tape together.' },
]

/**
 * Top of the Home screen: "What are you making?" — the measurement-led start (the core
 * promise for someone sewing for themselves), other ways to start, and saved measurements.
 */
export function HomeHero({ hasPatterns }: { hasPatterns: boolean }) {
  const { settings } = useSettings()
  const { openDocument } = useAppLayout()
  const openMeasurements = () => openDocument({ id: 'measurement-manager', type: 'measurementManager', name: 'My measurements' })
  const [profiles, setProfiles] = useState<BodyProfile[]>(() => loadBodyProfiles())
  useEffect(() => {
    const refresh = () => setProfiles(loadBodyProfiles())
    window.addEventListener(BODY_PROFILES_CHANGED_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(BODY_PROFILES_CHANGED_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  const thumbs = useMemo(
    () =>
      FEATURED.map((id) => {
        const b = BLOCKS.find((x) => x.id === id)!
        return { block: b, pieces: b.draft(profiles[0]?.measurements ?? DEFAULT_BODY_MEASUREMENTS, { seamMm: 0, hemMm: 0 }) }
      }),
    [profiles]
  )

  const fmt = (mm: number) => `${formatLengthForInput(mm, settings.units)}${settings.units === 'in' ? '″' : ` ${settings.units}`}`
  const me = profiles[0]

  return (
    <section aria-labelledby="home-start-title" className="flex flex-col" style={{ gap: 'var(--space-5)' }}>
      <div>
        <h1 id="home-start-title" className="text-window-title" style={{ fontSize: 26, letterSpacing: '-0.01em', color: 'var(--color-text)' }}>
          What are you making?
        </h1>
        <p className="text-body" style={{ color: 'var(--color-text-muted)', marginTop: 4 }}>
          Draft patterns that fit your body, then print them at home.
        </p>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.55fr) minmax(280px, 1fr)', gap: 'var(--space-4)' }}>
        {/* Featured: draft from measurements */}
        <div className="home-card flex flex-col" style={{ padding: 'var(--space-4)', gap: 'var(--space-3)' }}>
          <div className="flex items-start justify-between" style={{ gap: 'var(--space-3)' }}>
            <div>
              <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <h2 className="text-panel-title" style={{ color: 'var(--color-text)' }}>
                  Draft from your measurements
                </h2>
                <span className="badge-accent">Best place to start</span>
              </div>
              <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
                Darts, notches, grainlines and seam allowance are all included.
              </p>
            </div>
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 'var(--space-3)' }}>
            {thumbs.map(({ block, pieces }) => (
              <button
                key={block.id}
                type="button"
                className="home-card flex flex-col text-left focus-outline overflow-hidden"
                style={{ padding: 0 }}
                onClick={() => startPattern('measurements', { block: block.id })}
                aria-label={`${block.name}: draft from your measurements`}
              >
                <div className="paper-grid" style={{ height: 120, borderBottom: '1px solid var(--color-border-subtle)' }}>
                  <PatternPreview pieces={pieces} detailed={false} style={{ width: '100%', height: '100%' }} label={`${block.name} preview`} />
                </div>
                <div style={{ padding: 'var(--space-2) var(--space-3)' }}>
                  <div className="text-small font-medium" style={{ color: 'var(--color-text)' }}>
                    {block.name}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    {pieces.length} pieces
                  </div>
                </div>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn-primary self-start focus-outline"
            style={{ padding: '8px 16px', borderRadius: 'var(--input-radius)', fontWeight: 500, fontSize: 'var(--text-sm)' }}
            onClick={() => startPattern('measurements')}
          >
            See all {BLOCKS.length} garments
          </button>
        </div>

        {/* Other ways to start + measurements */}
        <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
          <div className="home-card flex flex-col" style={{ padding: 'var(--space-4)', gap: 'var(--space-2)' }}>
            <div className="flex items-baseline justify-between">
              <span className="section-label">My measurements</span>
              <button
                type="button"
                className="text-small font-medium hover:underline focus-outline"
                style={{ color: 'var(--color-accent)' }}
                onClick={openMeasurements}
              >
                {me ? 'Edit' : 'Add'}
              </button>
            </div>
            {me ? (
              <div>
                <div className="text-small font-medium" style={{ color: 'var(--color-text)' }}>
                  {me.name}
                  {profiles.length > 1 && (
                    <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}> +{profiles.length - 1} more</span>
                  )}
                </div>
                <dl className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  {(['bust', 'waist', 'hip'] as const).map((k) => (
                    <div key={k}>
                      <dt className="text-xs capitalize" style={{ color: 'var(--color-text-muted)' }}>
                        {k}
                      </dt>
                      <dd className="text-small" style={{ fontFamily: "'IBM Plex Mono', monospace", color: 'var(--color-text)' }}>
                        {fmt(me.measurements[k])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                Save your measurements once and reuse them for every pattern.
              </p>
            )}
          </div>
          <SecondaryStart
            icon={StartIcons.template}
            title="Start from a template"
            description="Collars, pockets, facings, sleeves and more in standard sizes."
            onClick={() => startPattern('template')}
          />
          <SecondaryStart
            icon={StartIcons.shape}
            title="Make a shape"
            description="Circle skirt, flounce, pocket or bias strip from a few numbers."
            onClick={() => startPattern('generator')}
          />
          <SecondaryStart
            icon={StartIcons.blank}
            title="Blank canvas"
            description="Draw your own pieces or trace a photo."
            onClick={() => startPattern('blank')}
          />
        </div>
      </div>

      {!hasPatterns && (
        <div className="home-card" style={{ padding: 'var(--space-4)' }}>
          <div className="flex flex-wrap items-center justify-between" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
            <span className="section-label">How it works</span>
            <button
              type="button"
              className="text-small font-medium hover:underline focus-outline"
              style={{ color: 'var(--color-accent)' }}
              onClick={() => startPattern('sample')}
            >
              Open an example pattern →
            </button>
          </div>
          <ol className="grid list-none p-0 m-0" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 'var(--space-4)' }}>
            {STEPS.map((s) => (
              <li key={s.n} className="flex items-start" style={{ gap: 'var(--space-2)' }}>
                <span
                  className="shrink-0 inline-grid place-items-center text-xs font-semibold"
                  style={{ width: 22, height: 22, borderRadius: 999, background: 'var(--color-accent-subtle)', color: 'var(--color-accent)' }}
                  aria-hidden
                >
                  {s.n}
                </span>
                <span>
                  <span className="block text-small font-medium" style={{ color: 'var(--color-text)' }}>
                    {s.title}
                  </span>
                  <span className="block text-xs" style={{ color: 'var(--color-text-muted)', lineHeight: 1.4 }}>
                    {s.text}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
