/** Inline SVG icons for the visual editor toolbar. 16×16, currentColor. */

const svgProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function IconSelect() {
  return (
    <svg {...svgProps}>
      <path d="M3 3l7.07 16.97 2.51-5.5 5.5-2.51L3 3z" />
    </svg>
  )
}

export function IconAddPoint() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 5v4M12 15v4M5 12h4M15 12h4" />
    </svg>
  )
}

export function IconCurve() {
  return (
    <svg {...svgProps}>
      <path d="M4 20c4-4 8-8 16-8" />
      <path d="M4 12c4 4 8 4 16 0" />
      <path d="M4 4c4 4 8 8 16 8" />
    </svg>
  )
}

export function IconGrainline() {
  return (
    <svg {...svgProps}>
      <line x1="5" y1="19" x2="19" y2="5" />
      <path d="M8 5l3 3-3 3M16 19l-3-3 3-3" />
    </svg>
  )
}

export function IconNotch() {
  return (
    <svg {...svgProps}>
      <path d="M12 6l-3 6h6l-3-6z" />
    </svg>
  )
}

export function IconMeasure() {
  return (
    <svg {...svgProps}>
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="8" y1="8" x2="8" y2="16" />
      <line x1="16" y1="8" x2="16" y2="16" />
    </svg>
  )
}

export function IconAnnotate() {
  return (
    <svg {...svgProps}>
      <path d="M21 14a4 4 0 0 1-4 4H9l-6 3V6a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8z" />
      <line x1="8" y1="8" x2="16" y2="8" />
      <line x1="8" y1="12" x2="14" y2="12" />
    </svg>
  )
}

export function IconRectangle() {
  return (
    <svg {...svgProps}>
      <rect x="4" y="6" width="16" height="12" />
    </svg>
  )
}

export function IconLine() {
  return (
    <svg {...svgProps}>
      <line x1="5" y1="19" x2="19" y2="5" />
    </svg>
  )
}

export function IconOffset() {
  return (
    <svg {...svgProps}>
      <path d="M6 18V6h8v12H6z" strokeDasharray="2 2" />
      <path d="M4 20V4h12v16H4z" />
    </svg>
  )
}

export function IconConstrained() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 4v2M12 18v2M4 12h2M18 12h2" />
      <path d="M7.5 7.5l2 2M14.5 14.5l2 2M14.5 7.5l-2 2M7.5 14.5l-2 2" />
    </svg>
  )
}

export function IconPerpendicular() {
  return (
    <svg {...svgProps}>
      <line x1="6" y1="18" x2="18" y2="6" />
      <line x1="12" y1="4" x2="12" y2="20" />
    </svg>
  )
}

export function IconBisect() {
  return (
    <svg {...svgProps}>
      <path d="M5 19L12 5l7 14" />
      <path d="M12 5v14" />
    </svg>
  )
}

export function IconCompass() {
  return (
    <svg {...svgProps}>
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      <circle cx="12" cy="12" r="8" />
    </svg>
  )
}

export function IconDart() {
  return (
    <svg {...svgProps}>
      <path d="M12 4l-4 8h4l-2 6 6-8h-4l4-6z" />
    </svg>
  )
}
