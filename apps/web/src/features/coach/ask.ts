import type { ApiError, CoachEvent, CoachRequest } from '@gainframe/shared'

import { type ApiClient, ApiRequestError, NotSignedInError } from '../../api/client'
import { ConnectionError } from '../../api/connection-error'
import { failInterruptedTurns, startCoachTurn, updateCoachTurn } from '../../db/coach-turns'
import type { CoachFailure, GainframeDb } from '../../db/schema'

import { readCoachEvents } from './events'

// The turns this page is answering now. A turn left `answering` outside this
// set lost its stream when the app was closed or reloaded.
const answering = new Set<string>()

/** Marks the turns whose answers were cut off by a closed app as failed. */
export function settleInterruptedTurns(db: GainframeDb): Promise<void> {
  return failInterruptedTurns(db, answering)
}

const API_FAILURES: Partial<Record<ApiError['error']['code'], CoachFailure>> = {
  ai_not_enabled: 'notEnabled',
  ai_capped: 'capped',
}

// The API's refusals and a missing connection are outcomes the screen
// explains; anything else is also recorded for Diagnostics.
function failureOf(error: unknown, online: boolean): { failure: CoachFailure; expected: boolean } {
  if (error instanceof NotSignedInError) return { failure: 'signIn', expected: true }
  if (error instanceof ApiRequestError) {
    // The client has already recorded the failed request.
    return {
      failure: (error.code === null ? undefined : API_FAILURES[error.code]) ?? 'failed',
      expected: true,
    }
  }
  if (!online || error instanceof ConnectionError) return { failure: 'offline', expected: true }
  return { failure: 'failed', expected: false }
}

interface AskDeps {
  db: GainframeDb
  // Null in a build without sign-in.
  api: ApiClient | null
  isOnline: () => boolean
  report: (reason: unknown) => void
  now?: () => Date
}

/**
 * Asks the coach one question (`POST /api/coach`, M6-03) and keeps the turn in
 * the device's conversation as it streams: the data the coach reads, the text
 * so far, then the checked reply or why it failed. Resolves once the turn is
 * settled; never throws.
 */
export async function askCoach(
  { db, api, isOnline, report, now = () => new Date() }: AskDeps,
  { question, locale, today }: Omit<CoachRequest, 'history'>,
): Promise<void> {
  const { turn, history } = await startCoachTurn(db, question, now())
  answering.add(turn.id)
  try {
    if (api === null) throw new NotSignedInError(false)
    const body: CoachRequest = { question, locale, today, history }
    const response = await api.stream({ method: 'POST', path: '/api/coach', body })
    const stream = response.body
    if (stream === null) throw new Error('coach answer has no body')
    let answer = ''
    const reading: string[] = []
    // Set by `done` or `error`; an object, as the events arrive in a callback.
    const outcome = { settled: false }
    const apply = async (event: CoachEvent) => {
      switch (event.type) {
        case 'tool':
          if (reading.includes(event.name)) return
          reading.push(event.name)
          await updateCoachTurn(db, turn.id, { reading: [...reading] })
          return
        case 'text':
          answer += event.text
          await updateCoachTurn(db, turn.id, { answer })
          return
        case 'reset':
          answer = ''
          await updateCoachTurn(db, turn.id, { answer })
          return
        case 'done':
          outcome.settled = true
          await updateCoachTurn(
            db,
            turn.id,
            event.reply.kind === 'answer'
              ? { status: 'answered', answer: event.reply.text }
              : { status: 'declined', answer: '' },
          )
          return
        case 'error':
          outcome.settled = true
          report(new Error(`coach answer failed: ${event.code}`))
          await updateCoachTurn(db, turn.id, {
            status: 'failed',
            failure: API_FAILURES[event.code] ?? 'failed',
          })
          return
      }
    }
    await readCoachEvents(stream, apply)
    if (!outcome.settled) throw new Error('coach answer ended without a reply')
  } catch (error) {
    const { failure, expected } = failureOf(error, isOnline())
    if (!expected) report(error)
    await updateCoachTurn(db, turn.id, { status: 'failed', failure })
  } finally {
    answering.delete(turn.id)
  }
}
