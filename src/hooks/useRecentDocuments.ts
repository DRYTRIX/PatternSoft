import { useCallback, useMemo, useState } from 'react'

const STORAGE_KEY = 'patternsoft-recent-documents'
const MAX_RECENT = 10

export interface RecentDocumentEntry {
  id: string
  name: string
  type: string
  openedAt: number
}

function loadRecent(): RecentDocumentEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (x): x is RecentDocumentEntry =>
          x != null &&
          typeof x === 'object' &&
          typeof (x as RecentDocumentEntry).id === 'string' &&
          typeof (x as RecentDocumentEntry).name === 'string' &&
          typeof (x as RecentDocumentEntry).openedAt === 'number'
      )
      .slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

function saveRecent(list: RecentDocumentEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_RECENT)))
  } catch {
    // ignore
  }
}

export function useRecentDocuments() {
  const [recent, setRecent] = useState<RecentDocumentEntry[]>(loadRecent)

  const addRecent = useCallback((id: string, name: string, type: string) => {
    const entry: RecentDocumentEntry = { id, name, type, openedAt: Date.now() }
    setRecent((prev) => {
      const next = [entry, ...prev.filter((e) => e.id !== id)].slice(0, MAX_RECENT)
      saveRecent(next)
      return next
    })
  }, [])

  const clearRecent = useCallback(() => {
    setRecent([])
    saveRecent([])
  }, [])

  return useMemo(
    () => ({ recent, addRecent, clearRecent }),
    [recent, addRecent, clearRecent]
  )
}
