'use client'

import { tokenAllowsAi } from '@/auth/groups'
import { useTranslations } from 'next-intl'

import { loadSession } from '@/db/auth-session'
import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'

// Whether the AI features are open to this device's user: only a signed-in
// member of the AI group ("Who can use AI" in docs/ai.md). The API enforces the
// same rule. For everyone else the screens leave their AI entry points out, and
// the coach (its row on Today and its page) says how to get access (M7-21).
export type AiAccess = 'allowed' | 'signedOut' | 'notEnabled'

const readAiAccess = () =>
  loadSession(db).then((session): AiAccess => {
    if (session === null) return 'signedOut'
    return tokenAllowsAi(session.accessToken) ? 'allowed' : 'notEnabled'
  })

// Undefined while the session is read.
export function useAiAccess(): AiAccess | undefined {
  return useLiveQuery(readAiAccess)
}

// The line that says how to get AI access; a span, since it also sits inside
// a link.
export function AiLockedNote({ access, id }: { access: AiAccess | undefined; id: string }) {
  const t = useTranslations('estimate.locked')
  if (access === undefined || access === 'allowed') return null
  return (
    <span id={id} className="text-label text-ink-3">
      {t(access)}
    </span>
  )
}
