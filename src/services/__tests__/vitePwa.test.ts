import { describe, expect, it } from 'vitest'
import { manifest, serviceWorker } from '../../../vite-pwa'

describe('web demo offline support', () => {
  it('gives the installed app an id of its own on the shared github.io origin', () => {
    const m = manifest('/PatternSoft/')
    expect(m.id).toBe('/PatternSoft/')
    expect(m.start_url).toBe('./')
    expect(m.display).toBe('standalone')
    expect((m.icons as { purpose: string }[]).map((i) => i.purpose)).toContain('maskable')
  })

  it('stores every file, with index.html as the start page, and is named after the build', () => {
    const sw = serviceWorker(['assets/app-abc.js', 'index.html', 'fabrics.json', 'sw.js'], 'v123')
    expect(sw).toContain("const CACHE = 'patternsoft-v123'")
    expect(sw).toContain('const FILES = ["assets/app-abc.js","./","fabrics.json"]')
    // runs in a browser: the generated code must at least parse
    expect(() => new Function(sw)).not.toThrow()
  })
})
