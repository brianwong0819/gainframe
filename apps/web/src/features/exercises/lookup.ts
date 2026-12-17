import { type ExerciseLookupAnswer, exerciseLookupResponseSchema } from '@gainframe/shared'

import { NotSignedInError } from '@/api/client'
import { api } from '@/sync/backup'

// Asks the API what a typed name the library search did not find is
// (POST /api/exercises/lookup, M1-16). Rejects when signed out, offline or
// when the API answers with an error (`problemOf` reads which).
export async function lookUpExercise(name: string): Promise<ExerciseLookupAnswer> {
  if (api === null) throw new NotSignedInError(false)
  const response = await api.request(exerciseLookupResponseSchema, {
    method: 'POST',
    path: '/api/exercises/lookup',
    body: { name },
  })
  return response.answer
}
