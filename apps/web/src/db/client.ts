import { createBarWeightStore } from './bar-weights'
import { createCustomExerciseStore } from './custom-exercises'
import { createFactCorrectionStore } from './fact-corrections'
import { createLighterWeekStore } from './lighter-weeks'
import { createPlanStore } from './plans'
import { createProgressionSettingStore } from './progression-settings'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'
import { createWeightGoalStore } from './weight-goals'
import { createWeightStepStore } from './weight-steps'
import { createWeightUnitStore } from './weight-units'
import { createWorkoutSession } from './workout-session'

// The app's one database connection. Dexie opens it on first use, so importing
// this module during the static export build does not touch IndexedDB.
export const db = new GainframeDb()
export const repositories = createRepositories(db)
export const customExercises = createCustomExerciseStore(db, repositories)
export const workoutSession = createWorkoutSession(db, repositories)
export const planStore = createPlanStore(db, repositories)
export const weightUnits = createWeightUnitStore(db, repositories)
export const weightSteps = createWeightStepStore(db, repositories)
export const progressionSettings = createProgressionSettingStore(db, repositories)
export const factCorrections = createFactCorrectionStore(db, repositories)
export const lighterWeeks = createLighterWeekStore(db, repositories)
export const weightGoals = createWeightGoalStore(db, repositories)
export const barWeights = createBarWeightStore(db, repositories)
