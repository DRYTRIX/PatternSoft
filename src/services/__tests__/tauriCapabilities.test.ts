import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const capability = JSON.parse(readFileSync(join(__dirname, '../../../src-tauri/capabilities/default.json'), 'utf8')) as {
  permissions: string[]
}

describe('Tauri capabilities', () => {
  it('let the window close itself', () => {
    // App.tsx listens for close requests (to warn about unsaved changes). With a listener, Tauri
    // leaves closing to the page, which calls destroy(): without this permission the close
    // button does nothing (issue #7).
    expect(capability.permissions).toContain('core:window:allow-destroy')
  })
})
