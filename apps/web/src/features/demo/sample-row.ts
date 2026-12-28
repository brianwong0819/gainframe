import type { LocalDate } from '@gainframe/shared'

import { newId } from '../../db/id'

export const weekday = (date: LocalDate) => new Date(`${date}T12:00:00.000Z`).getUTCDay()

/** The fields every row of the sample carries, as if written at `at`. */
export const row = (at: number) => {
  const stamp = new Date(at).toISOString()
  return { id: newId(at), userId: null, createdAt: stamp, updatedAt: stamp, deletedAt: null }
}
