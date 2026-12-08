import { COACH_HISTORY_TURNS_MAX, type CoachRequest } from '@gainframe/shared'

import { newId } from './id'
import type { CoachTurn, GainframeDb } from './schema'

// The conversation keeps this many questions on the device; asking another
// drops the oldest.
export const COACH_TURNS_KEPT = 50

/** The conversation, oldest question first. */
export function coachTurns(db: GainframeDb): Promise<CoachTurn[]> {
  return db.coachTurns.orderBy('id').toArray()
}

/**
 * Stores a new question as `answering` and returns it with the earlier
 * answered turns to send along with it (the last `COACH_HISTORY_TURNS_MAX`,
 * oldest first). Questions beyond `COACH_TURNS_KEPT` are dropped, oldest first.
 */
export async function startCoachTurn(
  db: GainframeDb,
  question: string,
  now: Date,
): Promise<{ turn: CoachTurn; history: CoachRequest['history'] }> {
  const turn: CoachTurn = {
    id: newId(now.getTime()),
    askedAt: now.toISOString(),
    question,
    status: 'answering',
    answer: '',
    reading: [],
    failure: null,
  }
  return db.transaction('rw', db.coachTurns, async () => {
    const earlier = await db.coachTurns.orderBy('id').toArray()
    await db.coachTurns.add(turn)
    const excess = earlier.length + 1 - COACH_TURNS_KEPT
    if (excess > 0) await db.coachTurns.bulkDelete(earlier.slice(0, excess).map(({ id }) => id))
    const history = earlier
      .filter(({ status }) => status === 'answered')
      .slice(-COACH_HISTORY_TURNS_MAX)
      .map(({ question: asked, answer }) => ({ question: asked, answer }))
    return { turn, history }
  })
}

export async function updateCoachTurn(
  db: GainframeDb,
  id: string,
  changes: Partial<Pick<CoachTurn, 'status' | 'answer' | 'reading' | 'failure'>>,
): Promise<void> {
  await db.coachTurns.update(id, changes)
}

/**
 * Marks as failed every turn still `answering` that no request on this page
 * is answering: the app was closed or reloaded mid-answer, and that stream
 * is gone.
 */
export async function failInterruptedTurns(
  db: GainframeDb,
  answering: ReadonlySet<string>,
): Promise<void> {
  await db.coachTurns
    .filter(({ id, status }) => status === 'answering' && !answering.has(id))
    .modify({ status: 'failed', failure: 'failed' })
}

export async function deleteCoachTurn(db: GainframeDb, id: string): Promise<void> {
  await db.coachTurns.delete(id)
}

export async function clearCoachTurns(db: GainframeDb): Promise<void> {
  await db.coachTurns.clear()
}
