import { domainConfig } from '../config.ts'
import type { LocalDate } from '../schemas/row.ts'
import { type LighterDays, overlapsLighterWeek } from './lighter-week.ts'
import {
  type MuscleVolume,
  muscleVolume,
  TRAINED_MUSCLES,
  type TrainedMuscle,
} from './muscle-volume.ts'
import { addDays } from './nutrition.ts'

type VolumeInput = Omit<Parameters<typeof muscleVolume>[0], 'from' | 'to'>

export interface LowMuscle {
  muscle: TrainedMuscle
  // The group's sets in each of the last weeks, the latest first.
  weeklySets: number[]
  // The exercise that trained the group as a primary muscle most often in the
  // last `directDays` days: the one to add sets of.
  exerciseId: string
}

/**
 * The low-volume nudge (M5-03, "Muscle map" in docs/design/progress.md): a
 * group trained as a primary muscle in the last `directDays` days that stayed
 * under the effective band in each of the last `weeks` seven-day windows
 * ending `today`. Each window must hold a completed working set, so a week
 * off is not read as neglect, and none may touch a lighter week (M9-10), whose
 * few sets were the point. With several such groups, the one with the
 * fewest sets over the windows; null when none.
 */
export function lowMuscle(
  input: VolumeInput & { today: LocalDate; lighterWeeks: readonly LighterDays[] },
): LowMuscle | null {
  const { days, directDays, zones } = domainConfig.muscleVolume
  const { weeks } = domainConfig.lowMuscle
  const { today, lighterWeeks, ...data } = input
  if (overlapsLighterWeek(lighterWeeks, addDays(today, 1 - days * weeks), today)) return null
  const direct = muscleVolume({ ...data, from: addDays(today, 1 - directDays), to: today })
  const windows: Record<TrainedMuscle, MuscleVolume>[] = Array.from({ length: weeks }, (_, index) =>
    muscleVolume({
      ...data,
      from: addDays(today, 1 - days * (index + 1)),
      to: addDays(today, -days * index),
    }),
  )
  const trained = (volume: Record<TrainedMuscle, MuscleVolume>) =>
    TRAINED_MUSCLES.some((muscle) => volume[muscle].contributions.length > 0)
  if (!windows.every(trained)) return null

  let found: LowMuscle | null = null
  let foundTotal = Infinity
  for (const muscle of TRAINED_MUSCLES) {
    const main = direct[muscle].contributions.find((contribution) => contribution.share === 1)
    if (main === undefined) continue
    const weeklySets = windows.map((volume) => volume[muscle].sets)
    if (weeklySets.some((sets) => sets >= zones.effective)) continue
    const total = weeklySets.reduce((sum, sets) => sum + sets, 0)
    if (total < foundTotal) {
      found = { muscle, weeklySets, exerciseId: main.exerciseId }
      foundTotal = total
    }
  }
  return found
}
