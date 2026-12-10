import { domainConfig } from '@gainframe/shared'
import { z } from 'zod'

// The ids of the fun facts shown last, oldest first, so the next pick skips
// them. Only what this device showed matters, so it lives in localStorage.
const STORAGE_KEY = 'gainframe.funFacts.recent'
const recentSchema = z.array(z.string()).max(domainConfig.funFacts.noRepeat)

// This session's list, which also covers a browser that blocks storage.
let session: string[] | null = null

export function readRecentFacts(): string[] {
  if (session !== null) return session
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    const parsed = recentSchema.safeParse(raw)
    session = parsed.success ? parsed.data : []
  } catch {
    // Storage blocked or unreadable: start empty.
    session = []
  }
  return session
}

export function rememberFact(id: string): void {
  session = [...readRecentFacts().filter((each) => each !== id), id].slice(
    -domainConfig.funFacts.noRepeat,
  )
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Storage blocked: the list lasts until the app closes.
  }
}
