// Public entry of @gainframe/shared: Zod schemas, inferred types and pure domain
// functions used by both apps.
export { AI_GROUP, type AiAccess, aiAccessSchema, groupsAllowAi } from './ai-access.ts'
export { type ApiError, apiErrorSchema } from './api-error.ts'
export { uuidv7 } from './id.ts'
export {
  CLIENT_ERROR_MESSAGE_MAX,
  CLIENT_ERROR_REPORT_BYTES_MAX,
  CLIENT_ERROR_REPORT_MAX,
  CLIENT_ERROR_STACK_MAX,
  type ClientError,
  type ClientErrorReport,
  clientErrorReportResponseSchema,
  clientErrorReportSchema,
  clientErrorSchema,
  type ClientErrorSource,
  clientErrorSourceSchema,
} from './schemas/client-error.ts'
export { builtInExerciseCues } from './built-in-exercise-cues.ts'
export { BUILT_IN_EXERCISES, builtInId } from './built-in-exercises.ts'
export { adminConfig, domainConfig, syncConfig } from './config.ts'
export {
  oilSauceKcal,
  portionGrams,
  type PortionSize,
  resolveEstimate,
  spreadKcal,
  visionReplyIssues,
  withFoodEdits,
} from './domain/food-estimate.ts'
export { searchByName } from './domain/name-search.ts'
export { dismissedThisWeek, suggestsPlateau } from './domain/dismissal.ts'
export { type LowMuscle, lowMuscle } from './domain/low-muscle.ts'
export { proteinAfterSession, proteinNudge } from './domain/protein-after-session.ts'
export { type ProteinPace, proteinPace } from './domain/protein-pace.ts'
export {
  addDays,
  type EatenFood,
  foodKey,
  type GapFood,
  habitualFoods,
  mealTimeOn,
  mealTypeAt,
  movedMealTime,
  nutritionTotals,
  type NutritionTotals,
  type PastFood,
  pastFoods,
  reestimatedFigures,
  scalePortion,
  suggestGapFoods,
} from './domain/nutrition.ts'
export {
  currentFoods,
  foodLibrary,
  type FoodOrigin,
  type LibraryFood,
  per100G,
  type Portion,
  portionOf,
  withLibraryPortions,
  searchFoods,
  searchPastFoods,
} from './domain/food-library.ts'
export {
  DECLARATIVE_WEB_PUSH,
  type NotificationKeyResponse,
  notificationKeyResponseSchema,
  DEFAULT_LOCALE,
  type Locale,
  LOCALES,
  localeSchema,
  type NotificationMessage,
  notificationMessageSchema,
  type NotificationSubscription,
  notificationSubscriptionSchema,
  type NotificationTestRequest,
  notificationTestRequestSchema,
  type NotificationTestResponse,
  notificationTestResponseSchema,
  type NotificationUnsubscribe,
  notificationUnsubscribeSchema,
  type RestAlarmRequest,
  restAlarmRequestSchema,
} from './schemas/notification.ts'
export { TOKEN_HEADER, tokenFromHeader, tokenHeaderValue } from './token-header.ts'
export { repeatOffer } from './domain/meal-repeat.ts'
export { dateFormat } from './domain/date-format.ts'
export { isLive, latestLive, latestLiveBy } from './domain/live-rows.ts'
export { instantAt, localHour, toLocalDate } from './domain/local-date.ts'
export {
  type EstimateInput,
  dailyProteinG,
  estimateTargets,
  type TargetEstimate,
  targetFromMaintenance,
} from './domain/target-estimate.ts'
export {
  activePlanOf,
  movePlanDay,
  latestPlanWorkout,
  nextPlanDay,
  planItemsFromWorkout,
  type PlanItemValues,
} from './domain/plan.ts'
export {
  adjustRestEnd,
  type RestState,
  restSeconds,
  restState,
  type RestTimes,
} from './domain/rest.ts'
export {
  earlierRoundToDo,
  leadingWarmUps,
  type GroupChange,
  type GroupedItem,
  itemsInProgress,
  linkedWithNext,
  linkWithNext,
  moveItem,
  type PositionChange,
  restSlotAfter,
  type RoundSet,
  setOrder,
  sharedValueChanges,
  type SupersetBlock,
  supersetBlocks,
  supersetLabels,
  supersetMembers,
  supersetValue,
  unlinkFromNext,
  type ValueChange,
} from './domain/superset.ts'
export {
  averageFullWeeks,
  estimateDurationS,
  doneOn,
  lastOfPlanDay,
  summarizeWeek,
  totalWorkouts,
  type WeekSummary,
  type WeekVolume,
  weekDates,
  weeklyVolume,
} from './domain/week.ts'
export {
  compositionChange,
  type CompositionChange,
  dailyWeights,
  daysBetween,
  type DailyWeight,
  farFromAverage,
  type RangePoint,
  rateStatus,
  type RateStatus,
  targetRange,
  targetRate,
  type TrendPoint,
  weeklyAverages,
  weeklyRate,
  type WeeklyRate,
  type WeekAverage,
  weighInOverdue,
  weighInsNeeded,
  weightTrend,
} from './domain/body-weight.ts'
export {
  measurementHistory,
  type MeasurementPoint,
  type SiteHistory,
  usualSites,
} from './domain/body-measurements.ts'
export {
  type GoalArrival,
  latestWeightGoal,
  suggestedGoalKg,
  weightGoalProgress,
  type WeightGoalProgress,
} from './domain/weight-goal.ts'
export { type WeightGoal, weightGoalSchema } from './schemas/weight-goal.ts'
export {
  type GainReading,
  type GainVerdict,
  gainVerdict,
  newGainReading,
} from './domain/gain-verdict.ts'
export {
  type FoodCheck,
  foodCheck,
  type IntakeCheck,
  intakeCheck,
  proteinMet,
  proteinReached,
} from './domain/food-check.ts'
export { fullDays, mainMealCount, type MealDay } from './domain/full-days.ts'
export {
  type EnergyBalance,
  energyBalance,
  type EnergyVerdict,
  energyVerdict,
} from './domain/energy-balance.ts'
export {
  type EnergyCalibration,
  energyCalibration,
  weightRate,
} from './domain/energy-calibration.ts'
export {
  exerciseMuscles,
  type ExerciseMuscles,
  type MuscleContribution,
  type MuscleHeat,
  muscleHeat,
  type MuscleVolume,
  muscleVolume,
  type MuscleZone,
  muscleZone,
  startingMuscle,
  TRAINED_MUSCLES,
  trainedDirectly,
  type TrainedMuscle,
} from './domain/muscle-volume.ts'
export {
  hasAddedLoad,
  latestSlots,
  type Plateau,
  type PlateauAdvice,
  plateauAdvice,
  plateauOf,
  plateauSpan,
  plateauVerdict,
  type PlateauVerdict,
  type SlotPerformance,
  type TrainingLog,
} from './domain/plateau.ts'
export { fillFacts, plateauSnapshot } from './domain/plateau-snapshot.ts'
export {
  type GridDay,
  type GridWeek,
  journey,
  type Journey,
  type JourneyFoodDay,
  type JourneyInput,
  journeyFoodDays,
  type JourneyLift,
  journeyLifts,
  type LiftJourney,
  type ProteinDay,
  type WeekFigures,
  type WeightJourney,
} from './domain/journey.ts'
export {
  type Milestone,
  type MilestoneGoal,
  milestones,
  type Milestones,
  type NextMilestone,
} from './domain/milestones.ts'
export {
  type FunBar,
  type FunFact,
  type FunFactGroup,
  type FunFactInput,
  type FunGraphic,
  type FunLabel,
  type FunTone,
  type FunUnit,
  type FunValues,
} from './domain/fun-fact-kit.ts'
export { FUN_FACT_IDS, funFacts, pickFunFact } from './domain/fun-facts.ts'
export type { PlanRest, PlanRestChange } from './domain/plan-rest.ts'
export {
  lowMusclePlan,
  type PlanEnough,
  planFit,
  type PlanFit,
  type ShortMuscle,
  trainingFrequency,
  type TrainingFrequency,
} from './domain/plan-fit.ts'
export {
  type PlanSetAdvice,
  planSetAdvice,
  type PlanSetChange,
  type PlanSetSuggestion,
} from './domain/plan-sets.ts'
export {
  type FactBasis,
  type FactNeeds,
  type FactUse,
  type LearnedFact,
  liftPace,
  type LiftPace,
  type RestGap,
  restGaps,
  restHabit,
  startTime,
  trainingDays,
} from './domain/learned-facts.ts'
export {
  type CorrectedFact,
  type Corrections,
  latestCorrections,
  withCorrection,
} from './domain/fact-corrections.ts'
export {
  type CorrectableFact,
  type FactCorrection,
  factCorrectionSchema,
  type FactCorrectionValue,
  factCorrectionValueSchema,
} from './schemas/fact-correction.ts'
export { type LighterWeek, lighterWeekSchema } from './schemas/lighter-week.ts'
export {
  currentLighterWeek,
  inLighterWeek,
  type LighterDays,
  hasLighterWorkout,
  lighterReportWeek,
  lighterSets,
  newLighterWeek,
} from './domain/lighter-week.ts'
export {
  type KnownFacts,
  knownFacts,
  type MeasuredMaintenance,
  measuredMaintenance,
  proteinNudgeEndHour,
  usualBreakfastFoods,
} from './domain/known-facts.ts'
export {
  type FactMeal,
  maintenanceEnergy,
  usualBreakfast,
  weekendProtein,
} from './domain/learned-facts-food.ts'
export {
  type Fact,
  type FactUnit,
  type PlateauAnalysis,
  plateauAnalysisReplySchema,
  type PlateauAnalysisRow,
  plateauAnalysisRowSchema,
  plateauAnalysisSchema,
  type PlateauSnapshot,
  plateauSnapshotSchema,
  referenceIssues,
} from './schemas/plateau-analysis.ts'
export {
  type FoodDay,
  hasActivity,
  onTargetDay,
  reportDate,
  reportFoodStart,
  reportWeekStart,
  weeklySnapshot,
} from './domain/weekly-snapshot.ts'
export {
  COACH_HISTORY_TURNS_MAX,
  COACH_QUESTION_CHARS_MAX,
  type CoachEvent,
  coachEventSchema,
  type CoachReply,
  coachReplySchema,
  type CoachRequest,
  coachRequestSchema,
} from './schemas/coach.ts'
export {
  type WeeklyReport,
  weeklyReportReplySchema,
  weeklyReportSchema,
  type WeeklySnapshot,
  weeklySnapshotSchema,
  type WeeklySummaryRow,
  weeklySummaryRowSchema,
} from './schemas/weekly-summary.ts'
export {
  defaultRepRange,
  latestProgressionSetting,
  type Progression,
  type ProgressionChoice,
  progressedSets,
  progressionFor,
  type RepRange,
} from './domain/progression.ts'
export {
  type DatedPerformance,
  easeBack,
  easeBackHistory,
  performancesSinceBreak,
  trainedThroughBreak,
} from './domain/training-break.ts'
export { setsOfTurn, slotTurns } from './domain/slot-turns.ts'
export { takesSetsOf } from './domain/exercise-change.ts'
export { swapCandidates } from './domain/exercise-swap.ts'
export { displayWeight, displayWeightUp, fromKg, stepToGrid, toKg } from './domain/weight-unit.ts'
export {
  type CustomWeightSteps,
  latestWeightSteps,
  nextStepChoice,
  NO_CUSTOM_STEPS,
  weightStepFor,
} from './domain/weight-step.ts'
export {
  availablePlates,
  type CustomBarWeights,
  exerciseBar,
  latestBarWeights,
  type PlateLoad,
  firstWeightKg,
  platesPerSide,
} from './domain/plate-load.ts'
export {
  type CardioExtra,
  clockDigits,
  type DistanceUnit,
  distanceUnitFor,
  formatClock,
  fromMeters,
  nextTimedValues,
  parseCardioExtra,
  parseClock,
  stepCardioExtra,
  stepClock,
  stepDistance,
  timedHistory,
  stepLevel,
  type TimedPoint,
  type TimedSetValues,
  toMeters,
} from './domain/timed-set.ts'
export {
  type NumberedSet,
  numberSets,
  warmUpOffer,
  warmUpRestS,
  type WarmUpSlot,
  type WarmUpValues,
} from './domain/warm-up.ts'
export { bodyWeightOn, type CardioEnergy, cardioEnergy, cardioMet } from './domain/cardio-energy.ts'
export {
  bestWeightKg,
  cutShort,
  estimateOneRepMax,
  exerciseLogType,
  recordBook,
  type LoadRules,
  loadRules,
  nextSetValues,
  type PlannedSets,
  previousPerformance,
  type RecordKind,
  setFitsLogType,
  setsFollowingWeight,
  setsTakingWeight,
  type SetValues,
  withoutWarmUps,
  totalVolumeKg,
} from './domain/workout.ts'
export {
  liftPercentile,
  type LiftPercentile,
  nextPlace,
  type StandingGroup,
  standingExerciseIds,
  standingHistory,
  type StandingPoint,
  type StandingInput,
  type StandingLift,
  standingLift,
  type StandingNeed,
  type StrengthStanding,
  type PlacedStanding,
  raisedStanding,
  strengthStanding,
} from './domain/strength-standing.ts'
export {
  bestSets,
  compareSummaries,
  type ExerciseSummary,
  hasClock,
  lastTrained,
  loggedLaterAt,
  type StrengthMeasure,
  type StrengthPoint,
  strengthHistory,
  type SummaryComparison,
  summarizeHistory,
  summarizeWorkout,
  type WorkoutSummary,
  type WorkoutSummaryEntry,
  workoutRunning,
} from './domain/workout-summary.ts'
export {
  type BuiltInExercise,
  builtInExerciseSchema,
  type Equipment,
  equipmentSchema,
  type Exercise,
  type CustomExerciseCues,
  customExerciseCuesSchema,
  type ExerciseCues,
  exerciseCuesSchema,
  exerciseSchema,
  type LogType,
  logTypeSchema,
  type Mechanic,
  mechanicSchema,
  type MuscleGroup,
  muscleGroupSchema,
} from './schemas/exercise.ts'
export {
  type Food,
  foodSchema,
  type FoodServing,
  foodServingSchema,
  type Meal,
  type MealItem,
  mealItemSchema,
  type MealItemSource,
  mealItemSourceSchema,
  mealSchema,
  type MealType,
  mealTypeSchema,
} from './schemas/food.ts'
export {
  type EstimateAiRaw,
  type OilSauce,
  type PhotoIssue,
  TEXT_MEAL_CHARS_MAX,
  type TextAnswer,
  type TextEstimateRequest,
  textEstimateRequestSchema,
  type TextEstimateResponse,
  textEstimateResponseSchema,
  type TextMealReply,
  textMealReplySchema,
  type TextQuestion,
  photoIssueSchema,
  oilSauceSchema,
  estimateAiRawSchema,
  FOOD_ESTIMATE_BODY_BYTES_MAX,
  FOOD_ESTIMATES_PER_DAY,
  FOOD_PHOTO_LONG_EDGE_PX,
  type FoodEstimateItem,
  type FoodEstimateRequest,
  foodEstimateRequestSchema,
  type FoodEstimateResponse,
  foodEstimateResponseSchema,
  type VisionItem,
  type VisionReply,
  visionLabelledReplySchema,
  visionNamedReplySchema,
  visionReplySchema,
} from './schemas/food-estimate.ts'
export { currentEntryId, entryIdsOf } from './food-table/replaced-entries.ts'
export {
  type FoodTableEntry,
  foodTableEntrySchema,
  type FoodTableSource,
  foodTableSourceSchema,
} from './schemas/food-table.ts'
export { instantSchema, type LocalDate, localDateSchema, syncedRowSchema } from './schemas/row.ts'
export {
  type Plan,
  type PlanDay,
  planDaySchema,
  type PlanItem,
  planItemSchema,
  planSchema,
} from './schemas/plan.ts'
export {
  type PlanTemplate,
  type PlanTemplateGoal,
  type PlanTemplateLevel,
  type PlanTemplateSplit,
} from './schemas/plan-template.ts'
export { PLAN_TEMPLATES } from './plan-templates.ts'
export {
  SAMPLE_COACH_TURN,
  SAMPLE_MENU,
  SAMPLE_PLATEAU_ANALYSIS,
  SAMPLE_REPORT,
} from './sample-content.ts'
export { planTemplateEquipment, planTemplateWeeklySets } from './domain/plan-template.ts'
export {
  type ActivityLevel,
  activityLevelSchema,
  type Phase,
  phaseSchema,
  type Profile,
  profileSchema,
  type ProteinMode,
  proteinModeSchema,
  type Sex,
  sexSchema,
} from './schemas/profile.ts'
export {
  type BodyMeasurement,
  bodyMeasurementSchema,
  type BodySite,
  bodySiteSchema,
} from './schemas/body-measurement.ts'
export { type BodyMetric, bodyMetricSchema, bodyMetricSourceSchema } from './schemas/body-metric.ts'
export {
  type SetKind,
  setKindSchema,
  type Workout,
  type WorkoutExercise,
  workoutExerciseSchema,
  workoutSchema,
  type WorkoutSet,
  workoutSetSchema,
  type WeightUnit,
  weightUnitSchema,
} from './schemas/workout.ts'
export {
  EXERCISE_LOOKUPS_PER_DAY,
  type ExerciseLookupAnswer,
  exerciseLookupAnswerSchema,
  type ExerciseLookupRequest,
  exerciseLookupRequestSchema,
  type ExerciseLookupResponse,
  exerciseLookupResponseSchema,
  lookupConfidenceSchema,
} from './schemas/exercise-lookup.ts'
export { type ExerciseBar, exerciseBarSchema } from './schemas/exercise-bar.ts'
export { type ExerciseUnit, exerciseUnitSchema } from './schemas/exercise-unit.ts'
export { type WeightStep, weightStepSchema } from './schemas/weight-step.ts'
export { type Dismissal, dismissalSchema } from './schemas/dismissal.ts'
export { type ProgressionSetting, progressionSettingSchema } from './schemas/progression-setting.ts'
export {
  type PullResponse,
  type PulledTableName,
  pulledRowSchemas,
  pulledTableNameSchema,
  pullResponseSchema,
  type PushRejection,
  pushRejectionSchema,
  type PushRequest,
  pushRequestSchema,
  type PushResponse,
  pushResponseSchema,
  type PushResult,
  pushResultSchema,
  SYNC_VERSION,
  SYNC_VERSION_HEADER,
  type SyncedTableName,
  syncedRowSchemas,
  syncedTableNameSchema,
} from './schemas/sync.ts'
export {
  type AdminAccount,
  adminAccountSchema,
  type AdminChange,
  adminChangeSchema,
  type AdminOverview,
  adminOverviewSchema,
} from './schemas/admin.ts'
