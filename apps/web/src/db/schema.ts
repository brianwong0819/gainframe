import { Dexie, type DexieOptions, type EntityTable, type Table } from 'dexie'

import type {
  BodyMetric,
  ClientError,
  Dismissal,
  Exercise,
  ExerciseUnit,
  Food,
  FoodEstimateRequest,
  FoodEstimateResponse,
  LocalDate,
  Meal,
  MealItem,
  MealType,
  PhotoIssue,
  Plan,
  PlanDay,
  PlanItem,
  PlateauAnalysisRow,
  PushRejection,
  Profile,
  SyncedTableName,
  FactCorrection,
  LighterWeek,
  ExerciseBar,
  BodyMeasurement,
  WeeklySummaryRow,
  ProgressionSetting,
  WeightGoal,
  WeightStep,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '@gainframe/shared'

import {
  adoptBackedUpRows,
  moveActivePlanToPlans,
  moveSetsIntoSlots,
  moveWeightUnitsToRows,
  shareSupersetValues,
} from './upgrade-steps'

// One pending change to a synced table (ADR-0003; Dexie uses the table names
// of the sync protocol). The sync engine (M2-05) reads entries in `seq` order and
// pushes each row's current values, so an entry names the row, not the change.
export interface OutboxEntry {
  seq: number
  table: SyncedTableName
  rowId: string
}

// A row whose current push the server refused for good (M2-13): it is on this
// device only, although it left the outbox. `reason`, `release` (the build that
// sent it) and `refusedAt` decide when it is sent again (db/sync.ts). The record
// goes once the account holds the row.
export interface RefusedRow {
  table: SyncedTableName
  rowId: string
  reason: PushRejection
  release: string
  refusedAt: string
}

// A recorded client error (src/diagnostics). Not synced; capped on the device.
export interface ErrorLogEntry extends ClientError {
  seq: number
}

// A setting that belongs to this device and never syncs, so it is lost when
// the device is emptied and downloads the account again (L-051).
// `authSession` is the signed-in session as
// JSON (db/auth-session.ts, ADR-0007). `syncCursor` is the pull cursor and the
// account it belongs to, `lastSyncAt` the end of the last successful backup
// (db/sync.ts). `signInCardDismissed` hides Today's sign-in card for good.
// `errorsReportedSeq` is the last error log entry sent to the API
// (diagnostics/error-reports.ts). `demo` marks a device holding the sample
// data (features/demo), with when it was loaded; `demoOfferDismissed` hides
// Today's offer of it. `aiAccess` is what the server last said about the user's
// access to AI (db/ai-access.ts).
export type DeviceSetting =
  | { key: 'authSession'; value: string }
  | { key: 'syncCursor'; value: string }
  | { key: 'lastSyncAt'; value: string }
  | { key: 'signInCardDismissed'; value: string }
  | { key: 'errorsReportedSeq'; value: string }
  | { key: 'demo'; value: string }
  | { key: 'demoOfferDismissed'; value: string }
  | { key: 'aiAccess'; value: string }

// A meal photo taken while offline (M3-03), kept on this device only and never
// synced or exported: the photo is personal and only the estimate needs it. It
// is estimated when the app is next online and backed up (food/photo-queue.ts);
// the user then confirms it, which logs the meal at `takenAt` and deletes the
// row. `estimate` is the result once there is one; `stoppedBy` is why the
// estimate stopped when retrying would not help: the model could not count the
// photo or refused it, or the account has no AI features.
export interface PendingPhoto {
  id: string
  takenAt: string
  localDate: LocalDate
  mealType: MealType
  photo: FoodEstimateRequest['photo']
  estimate: FoodEstimateResponse | null
  stoppedBy: PhotoIssue | 'refused' | 'notEnabled' | null
}

// Why a question to the coach got no answer: no session on the device, an
// account outside the AI group, no connection, the daily cap, or any other
// failure (the API's or the stream's).
export type CoachFailure = 'signIn' | 'notEnabled' | 'offline' | 'capped' | 'failed'

// One question to the coach and its answer (M6-04), kept on this device only:
// never synced or exported (ADR-0012), and emptied with the rest of the device
// on sign-out. `status` is `answering` while the answer streams into `answer`,
// then `answered`, `declined` (the app shows its own line, M6-01) or `failed`
// with the reason in `failure`. `reading` names the data tools the coach used,
// in the order it first used them.
export interface CoachTurn {
  id: string
  askedAt: string
  question: string
  status: 'answering' | 'answered' | 'declined' | 'failed'
  answer: string
  reading: string[]
  failure: CoachFailure | null
}

// Version 1 (M1-02), kept as written: Dexie upgrades an existing database from
// it, and db/upgrade.test.ts opens it to build the old database.
export const STORES_V1 = {
  exercises: 'id',
  templates: 'id',
  templateItems: 'id, templateId',
  workouts: 'id, startedAt',
  workoutSets: 'id, workoutId, exerciseId',
  outbox: '++seq',
}

// The device database. Only src/db touches it; the UI goes through the
// repositories. Every version after 1 needs an upgrade test (docs/conventions.md).
export class GainframeDb extends Dexie {
  exercises!: Table<Exercise, string>
  plans!: Table<Plan, string>
  planDays!: Table<PlanDay, string>
  planItems!: Table<PlanItem, string>
  workouts!: Table<Workout, string>
  workoutExercises!: Table<WorkoutExercise, string>
  workoutSets!: Table<WorkoutSet, string>
  meals!: Table<Meal, string>
  mealItems!: Table<MealItem, string>
  profiles!: Table<Profile, string>
  bodyMetrics!: Table<BodyMetric, string>
  foods!: Table<Food, string>
  exerciseUnits!: Table<ExerciseUnit, string>
  weightSteps!: Table<WeightStep, string>
  dismissals!: Table<Dismissal, string>
  progressionSettings!: Table<ProgressionSetting, string>
  factCorrections!: Table<FactCorrection, string>
  bodyMeasurements!: Table<BodyMeasurement, string>
  lighterWeeks!: Table<LighterWeek, string>
  exerciseBars!: Table<ExerciseBar, string>
  weightGoals!: Table<WeightGoal, string>
  // Written by the server and only pulled (M5-05).
  plateauAnalyses!: Table<PlateauAnalysisRow, string>
  // Written by the server and only pulled (M5-06).
  weeklySummaries!: Table<WeeklySummaryRow, string>
  pendingPhotos!: Table<PendingPhoto, string>
  coachTurns!: Table<CoachTurn, string>
  outbox!: EntityTable<OutboxEntry, 'seq'>
  refusedRows!: Table<RefusedRow, [SyncedTableName, string]>
  errors!: EntityTable<ErrorLogEntry, 'seq'>
  settings!: EntityTable<DeviceSetting, 'key'>

  constructor(name = 'gainframe', options?: DexieOptions) {
    super(name, options)
    // Only fields that queries filter or sort on are indexed; Dexie stores the rest.
    this.version(1).stores(STORES_V1)
    // M1-03: the client error log.
    this.version(2).stores({ errors: '++seq' })
    // M1-04: custom exercises gain secondary muscles; older ones have none. No
    // outbox entry: rows have not synced yet, and the sync engine (M2-05) pushes
    // each row whole.
    this.version(3)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<Record<string, unknown>, string>('exercises')
          .toCollection()
          .modify((exercise) => {
            exercise.secondaryMuscles ??= []
          }),
      )
    // M1-05: exercise slots. Each set moves into a slot and its superset group
    // moves to the slot.
    this.version(4)
      .stores({
        workoutExercises: 'id, workoutId, exerciseId',
        workoutSets: 'id, workoutId, exerciseId, workoutExerciseId',
      })
      .upgrade(moveSetsIntoSlots)
    // M1-09: plans replace templates. The app never wrote templates, so their
    // tables go; a workout's `templateId` becomes `planDayId`. No outbox entry,
    // as in version 3.
    this.version(5)
      .stores({
        templates: null,
        templateItems: null,
        plans: 'id',
        planDays: 'id, planId',
        planItems: 'id, planId, planDayId',
        workouts: 'id, startedAt, planDayId',
        settings: 'key',
      })
      .upgrade((tx) =>
        tx
          .table<Record<string, unknown>, string>('workouts')
          .toCollection()
          .modify((workout) => {
            workout.planDayId = workout.templateId ?? null
            delete workout.templateId
          }),
      )
    // M1-09: a slot started from a plan copies the item's rep range and rest;
    // existing slots were added by hand and have none. No outbox entry, as in
    // version 3.
    this.version(6)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<Record<string, unknown>, string>('workoutExercises')
          .toCollection()
          .modify((slot) => {
            slot.repsMin ??= null
            slot.repsMax ??= null
            slot.restS ??= null
          }),
      )
    // Plan items gain the plan's note, and slots a copy of it; older rows have
    // none. No outbox entry, as in version 3.
    this.version(7)
      .stores({})
      .upgrade(async (tx) => {
        await tx
          .table<Record<string, unknown>, string>('planItems')
          .toCollection()
          .modify((item) => {
            item.note ??= null
          })
        await tx
          .table<Record<string, unknown>, string>('workoutExercises')
          .toCollection()
          .modify((slot) => {
            slot.planNote ??= null
          })
      })
    // M1-06: a workout keeps its running rest; existing workouts have none. No
    // outbox entry, as in version 3.
    this.version(8)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<Record<string, unknown>, string>('workouts')
          .toCollection()
          .modify((workout) => {
            workout.restStartedAt ??= null
            workout.restEndsAt ??= null
          }),
      )
    // A superset has one rest and, in a plan, one number of rounds.
    this.version(9).stores({}).upgrade(shareSupersetValues)
    // M3-01: meals, read by day, and their items, read by meal.
    this.version(10).stores({ meals: 'id, localDate', mealItems: 'id, mealId' })
    // M3-02: the daily targets.
    this.version(11).stores({ profiles: 'id' })
    // M4-01: the profile's body fields, empty until the calculator is used, and
    // the body metrics, read by day. The server's new columns are null as well,
    // so the change needs no sync.
    this.version(12)
      .stores({ bodyMetrics: 'id, localDate' })
      .upgrade((tx) =>
        tx
          .table<Profile>('profiles')
          .toCollection()
          .modify((profile) => {
            profile.sex ??= null
            profile.birthYear ??= null
            profile.heightCm ??= null
            profile.activityLevel ??= null
            profile.phase ??= null
          }),
      )
    // M2-06: a row's `userId` is set once the account holds it.
    this.version(13).stores({}).upgrade(adoptBackedUpRows)
    // M3-12: the user's foods and edits of food table entries, found by entry.
    this.version(14).stores({ foods: 'id, tableId' })
    // M3-03: photos taken offline that wait for their estimate, read by day.
    this.version(15).stores({ pendingPhotos: 'id, localDate' })
    // The active plan moves from the device setting `activePlanId` to the
    // plan's synced `activatedAt`, so it survives a cleared device.
    this.version(16).stores({}).upgrade(moveActivePlanToPlans)
    // The per-exercise weight unit moves from device settings to synced rows.
    this.version(17).stores({ exerciseUnits: 'id, exerciseId' }).upgrade(moveWeightUnitsToRows)
    // M4-09: the user's weight steps per equipment and unit.
    this.version(18).stores({ weightSteps: 'id' })
    // M5-01: the profile's time zone, null until the device writes it on the
    // next launch (`recordTimeZone`), which also queues it for backup; and the
    // time the energy target was set, taken from the last save so far.
    this.version(19)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<Profile>('profiles')
          .toCollection()
          .modify((profile) => {
            profile.timeZone ??= null
            profile.kcalTargetSetAt ??= profile.updatedAt
          }),
      )
    // M5-03: the cards the user put away for the week.
    this.version(20).stores({ dismissals: 'id, card' })
    // M5-05: the server's plateau analyses, pulled with the synced tables.
    this.version(21).stores({ plateauAnalyses: 'id, exerciseId' })
    // M5-06: the server's weekly reports, pulled with the synced tables.
    this.version(22).stores({ weeklySummaries: 'id, weekStart' })
    // M6-04: the coach conversation, on this device only. UUIDv7 IDs sort by
    // the time of the question.
    this.version(23).stores({ coachTurns: 'id' })
    // M4-15: whether and when the workout suggests adding weight.
    this.version(24).stores({ progressionSettings: 'id' })
    // Custom exercises gain form cues, none until the user or the lookup adds them.
    this.version(25)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<Exercise>('exercises')
          .toCollection()
          .modify((exercise) => {
            exercise.cues ??= null
          }),
      )
    // M1-14: exercises gain a log type and sets the fields of timed and cardio
    // sets. Every existing exercise and set is weight and reps.
    this.version(26)
      .stores({})
      .upgrade(async (tx) => {
        await tx
          .table<Omit<Exercise, 'logType'> & Partial<Pick<Exercise, 'logType'>>>('exercises')
          .toCollection()
          .modify((exercise) => {
            exercise.logType ??= 'weight_reps'
          })
        await tx
          .table<WorkoutSet>('workoutSets')
          .toCollection()
          .modify((set) => {
            set.durationS ??= null
            set.distanceM ??= null
            set.level ??= null
            set.energyKcal ??= null
          })
      })
    // M1-14: cardio sets gain the average heart rate, incline and floors.
    this.version(27)
      .stores({})
      .upgrade(async (tx) => {
        await tx
          .table<WorkoutSet>('workoutSets')
          .toCollection()
          .modify((set) => {
            set.avgHeartRateBpm ??= null
            set.inclinePct ??= null
            set.floors ??= null
          })
      })
    // M9-02: the user's corrections of the learned facts.
    this.version(28).stores({ factCorrections: 'id' })
    // M4-18: body circumferences.
    this.version(29).stores({ bodyMeasurements: 'id, localDate' })
    // M9-10: the lighter weeks.
    this.version(30).stores({ lighterWeeks: 'id' })
    // M1-18: the bar weight per exercise.
    this.version(31).stores({ exerciseBars: 'id' })
    // M4-20: a dismissal can name the stalled exercise it is for.
    this.version(32)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<Omit<Dismissal, 'exerciseId'> & Partial<Pick<Dismissal, 'exerciseId'>>>(
            'dismissals',
          )
          .toCollection()
          .modify((dismissal) => {
            dismissal.exerciseId ??= null
          }),
      )
    // M1-32: an exercise's rows of every workout but one, which the workout
    // screen reads without observing today's (`readHistories`).
    this.version(33).stores({
      workoutExercises: 'id, workoutId, exerciseId, [exerciseId+workoutId]',
      workoutSets: 'id, workoutId, exerciseId, workoutExerciseId, [exerciseId+workoutId]',
    })
    // M2-13: the rows the server refused, one record per row.
    this.version(34).stores({ refusedRows: '[table+rowId]' })
    // M4-26: the goal weight.
    this.version(35).stores({ weightGoals: 'id' })
  }
}
