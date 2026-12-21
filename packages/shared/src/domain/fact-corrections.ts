import type {
  CorrectableFact,
  FactCorrection,
  FactCorrectionValue,
} from '../schemas/fact-correction.ts'
import type { FactUse, LearnedFact } from './learned-facts.ts'

// The user's value for each corrected fact, without its `fact` tag.
export type Corrections = {
  [F in CorrectableFact]?: Omit<Extract<FactCorrectionValue, { fact: F }>, 'fact'>
}

/**
 * The latest live correction of each fact (M9-02). Two devices that correct
 * the same fact before they sync each keep a row; the most recently updated
 * one wins, as with the other one-per-user rows.
 */
export function latestCorrections(rows: readonly FactCorrection[]): Corrections {
  const result: Corrections = {}
  const live = rows
    .filter((row) => row.deletedAt === null)
    .toSorted((a, b) => a.updatedAt.localeCompare(b.updatedAt))
  for (const { correction } of live) {
    switch (correction.fact) {
      case 'trainingDays':
        result.trainingDays = { weekdays: correction.weekdays.toSorted((a, b) => a - b) }
        break
      case 'startTime':
        result.startTime = { hour: correction.hour, minute: correction.minute }
        break
      case 'maintenanceEnergy':
        result.maintenanceEnergy = { kcal: correction.kcal }
        break
    }
  }
  return result
}

// A learned fact the user may have corrected. A corrected fact keeps what the
// rules worked out, so the page can show both and offer to hand it back.
export type CorrectedFact<Value, Correction, Action = never> =
  | LearnedFact<Value, Action>
  | {
      status: 'corrected'
      uses: readonly FactUse[]
      value: Correction
      learned: LearnedFact<Value, Action>
    }

/** The fact as the features read it: the user's correction over the rules. */
export function withCorrection<Value, Correction, Action = never>(
  fact: LearnedFact<Value, Action>,
  correction: Correction | undefined,
): CorrectedFact<Value, Correction, Action> {
  return correction === undefined
    ? fact
    : { status: 'corrected', uses: fact.uses, value: correction, learned: fact }
}
