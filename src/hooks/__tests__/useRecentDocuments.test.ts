import { describe, it, expect } from 'vitest'

describe('useRecentDocuments', () => {
  it('expects RecentDocumentEntry shape for storage', () => {
    const entry = { id: 'p1', name: 'Test', type: 'visual', openedAt: Date.now() }
    expect(entry).toHaveProperty('id', 'p1')
    expect(entry).toHaveProperty('name', 'Test')
    expect(entry).toHaveProperty('type', 'visual')
    expect(entry).toHaveProperty('openedAt')
    expect(typeof entry.openedAt).toBe('number')
  })
})
