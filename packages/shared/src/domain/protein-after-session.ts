import { domainConfig } from '../config.ts'
import type { WorkoutSet } from '../schemas/workout.ts'

// Protein still to eat after a hard session, for Today's verdict line (M4-14).
// `sets` are the completed sets of the day's workouts; `hour` is the device's
// clock from 0 to 24, fractions for minutes. Returns the gap in grams and the
// working sets once the
// day had enough of them, the evening has come and the gap is still a
// large share of the target; null otherwise.
export function proteinAfterSession(input: {
  sets: readonly Pick<WorkoutSet, 'kind'>[]
  eatenG: number
  targetG: number
  hour: number
}): { gapG: number; workingSets: number } | null {
  const { minWorkingSets, minGapShare, hoursBeforeEnd } = domainConfig.proteinAfterSession
  const workingSets = input.sets.filter((set) => set.kind !== 'warmup').length
  if (workingSets < minWorkingSets) return null
  if (input.hour < domainConfig.proteinPace.toHour - hoursBeforeEnd) return null
  const gapG = input.targetG - input.eatenG
  if (input.targetG <= 0 || gapG <= input.targetG * minGapShare) return null
  return { gapG, workingSets }
}

// The push form of the same rule (M5-03), for the server's nudge job: only
// until `endHour` (`proteinNudgeEndHour`), as a later push would arrive near
// bedtime, and never while a workout is still running, as the session is not
// over.
export function proteinNudge(
  input: Parameters<typeof proteinAfterSession>[0] & { workoutRunning: boolean; endHour: number },
): { gapG: number; workingSets: number } | null {
  if (input.workoutRunning || input.hour >= input.endHour) return null
  return proteinAfterSession(input)
}
