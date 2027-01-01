import type { BodyMeasurementKey } from '../services/blocks/bodyMeasurements'
import { BODY_MEASUREMENT_INFO } from '../services/blocks/bodyMeasurements'
import { t } from '../i18n'

/**
 * A figure that shows where a body measurement is taken: a tape around the body for girths,
 * a line with end marks for lengths. Drawn for the measurement being typed, so nobody has to
 * guess what "back waist length" means.
 */

// The right half of the body, from the neck down the arm and back up the side to the foot;
// the left half is its mirror image (x → 200 − x). viewBox 0 0 200 420.
const HALF: [number, number][] = [
  [108, 66], [126, 72], [140, 78], [146, 86], [150, 120], [155, 168], [159, 222], [162, 240],
  [157, 248], [151, 240], [149, 226], [144, 172], [140, 152], [134, 114], [136, 132], [127, 176],
  [139, 214], [136, 250], [126, 322], [116, 396], [122, 408], [104, 409], [104, 396], [107, 322], [101, 246],
]

function bodyPath(): string {
  const right = HALF.map(([x, y]) => `${x} ${y}`)
  const left = [...HALF].reverse().map(([x, y]) => `${200 - x} ${y}`)
  return `M ${right.join(' L ')} L ${left.join(' L ')} Z`
}
const BODY = bodyPath()

type Mark =
  | { kind: 'girth'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'length'; points: [number, number][]; dashed?: boolean }

const L = 26 // lengths are drawn beside the body, left of the arm
const MARKS: Record<BodyMeasurementKey, Mark> = {
  bust: { kind: 'girth', cx: 100, cy: 130, rx: 37, ry: 5 },
  highBust: { kind: 'girth', cx: 100, cy: 114, rx: 35, ry: 5 },
  waist: { kind: 'girth', cx: 100, cy: 176, rx: 28, ry: 4 },
  hip: { kind: 'girth', cx: 100, cy: 214, rx: 40, ry: 5 },
  neck: { kind: 'girth', cx: 100, cy: 66, rx: 9, ry: 3 },
  upperArm: { kind: 'girth', cx: 145, cy: 128, rx: 8, ry: 2.5 },
  wrist: { kind: 'girth', cx: 154, cy: 224, rx: 6, ry: 2 },
  shoulder: { kind: 'length', points: [[108, 67], [145, 82]] },
  armLength: { kind: 'length', points: [[146, 84], [153, 168], [156, 226]] },
  napeToWaist: { kind: 'length', points: [[100, 58], [100, 176]], dashed: true },
  waistToHip: { kind: 'length', points: [[L, 176], [L, 214]] },
  skirtLength: { kind: 'length', points: [[L, 176], [L, 330]] },
  crotchDepth: { kind: 'length', points: [[L, 176], [L, 248]] },
  outseam: { kind: 'length', points: [[L, 176], [L, 398]] },
}

/** Level guides drawn faintly from the body to a length line, so it reads as "from here to here". */
function guides(points: [number, number][]): string {
  const xs = points.map((p) => p[0])
  if (Math.max(...xs) - Math.min(...xs) > 1 || xs[0] !== L) return ''
  const a = points[0]
  const b = points[points.length - 1]
  return `M ${L} ${a[1]} L 72 ${a[1]} M ${L} ${b[1]} L 80 ${b[1]}`
}

export function MeasurementFigure({ active, size = 110 }: { active: BodyMeasurementKey | null; size?: number }) {
  const mark = active ? MARKS[active] : null
  const label = active ? BODY_MEASUREMENT_INFO[active].label : ''
  return (
    <figure className="m-0 flex flex-col items-center" style={{ width: size }}>
      <svg
        viewBox="0 0 200 420"
        width={size}
        height={(size * 420) / 200}
        role="img"
        aria-label={active ? t('Where to measure: {0}', label) : t('Where to measure')}
      >
        <circle cx="100" cy="36" r="19" fill="var(--color-panel, #f4f4f5)" stroke="var(--color-border, #cbd5e1)" strokeWidth="2" />
        <path d={BODY} fill="var(--color-panel, #f4f4f5)" stroke="var(--color-border, #cbd5e1)" strokeWidth="2" strokeLinejoin="round" />
        <path d="M 100 246 L 100 176" stroke="var(--color-border, #cbd5e1)" strokeWidth="1" fill="none" opacity="0.6" />
        {mark?.kind === 'girth' && (
          <g data-mark={active}>
            <ellipse cx={mark.cx} cy={mark.cy} rx={mark.rx} ry={mark.ry} fill="none" stroke="var(--color-accent)" strokeWidth="3.5" />
          </g>
        )}
        {mark?.kind === 'length' && (
          <g data-mark={active}>
            {guides(mark.points) && (
              <path d={guides(mark.points)} stroke="var(--color-accent)" strokeWidth="1" strokeDasharray="3 3" fill="none" opacity="0.7" />
            )}
            <polyline
              points={mark.points.map((p) => p.join(',')).join(' ')}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={mark.dashed ? '7 5' : undefined}
            />
            {[mark.points[0], mark.points[mark.points.length - 1]].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="4.5" fill="var(--color-accent)" />
            ))}
          </g>
        )}
      </svg>
      <figcaption className="text-xs text-center mt-1" style={{ color: 'var(--color-text-muted)', minHeight: '2.6em', lineHeight: 1.3 }}>
        {active === 'napeToWaist' ? t('{0} (down the back)', label) : label}
      </figcaption>
    </figure>
  )
}
