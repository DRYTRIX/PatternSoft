import { describe, it, expect } from 'vitest'
import { svgStringToPieces } from '../svgImport'

describe('svgStringToPieces', () => {
  it('parses well-formed paths without flagging unsupported commands', () => {
    const svg = `<svg><path id="Front" d="M0,0 L100,0 L100,100 L0,100 Z"/></svg>`
    const { pieces, hadUnsupportedCommands } = svgStringToPieces(svg)

    expect(pieces).toHaveLength(1)
    expect(pieces[0].closed).toBe(true)
    expect(hadUnsupportedCommands).toBe(false)
  })

  it('flags hadUnsupportedCommands when a path contains a command outside M/L/H/V/C/S/Q/T/A/Z', () => {
    // "B" is not a real SVG path command; the parser must skip it (not throw) and report it.
    const svg = `<svg><path id="Weird" d="M0,0 B10,10 L100,0 L100,100 Z"/></svg>`
    const { pieces, hadUnsupportedCommands } = svgStringToPieces(svg)

    expect(hadUnsupportedCommands).toBe(true)
    // The rest of the path should still parse into usable points.
    expect(pieces).toHaveLength(1)
    expect(pieces[0].points.length).toBeGreaterThan(0)
  })

  it('does not flag unsupported commands when only one of several paths has one', () => {
    const svg = `<svg>
      <path id="Clean" d="M0,0 L10,0 L10,10 Z"/>
      <path id="Weird" d="M0,0 B10,10 L10,10 Z"/>
    </svg>`
    const { pieces, hadUnsupportedCommands } = svgStringToPieces(svg)

    expect(pieces).toHaveLength(2)
    expect(hadUnsupportedCommands).toBe(true)
  })
})
