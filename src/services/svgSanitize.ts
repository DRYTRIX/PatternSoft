export function stripFreesewingBranding(svgString: string): string {
  try {
    const parser = new DOMParser()
    const doc = parser.parseFromString(svgString, 'image/svg+xml')
    const svg = doc.querySelector('svg')
    if (!svg) return svgString

    const kill: Element[] = []
    const all = Array.from(svg.querySelectorAll('*'))
    for (const el of all) {
      const tag = el.tagName.toLowerCase()
      const id = (el.getAttribute('id') ?? '').toLowerCase()
      const cls = (el.getAttribute('class') ?? '').toLowerCase()
      const href =
        (el.getAttribute('href') ?? el.getAttribute('xlink:href') ?? '').toLowerCase()
      const text = (el.textContent ?? '').toLowerCase()

      const looksLikeLogo =
        id.includes('logo') ||
        cls.includes('logo') ||
        href.includes('logo') ||
        text.includes('freesewing') ||
        text.includes('freepattern') ||
        text.includes('patternsoft')

      if (tag === 'image' && looksLikeLogo) kill.push(el)
      if (tag === 'text' && looksLikeLogo) kill.push(el)
      if (tag === 'g' && looksLikeLogo) kill.push(el)
    }

    for (const el of kill) el.remove()

    // Remove any <metadata> blocks which can include branding.
    svg.querySelectorAll('metadata').forEach((m) => m.remove())

    const out = new XMLSerializer().serializeToString(doc)
    return out
  } catch {
    return svgString
  }
}

