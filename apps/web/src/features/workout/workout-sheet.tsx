'use client'

import { exerciseLogType, supersetBlocks, type WorkoutSet } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { workoutSession } from '@/db/client'
import type { ActiveWorkoutState } from '@/db/workout-session-active'
import type { SwapOption } from '@/db/workout-session-swap'
import { Sheet } from '@/ui/sheet'

import { ExerciseDetail } from '../exercises/exercise-detail'
import { exerciseName, findLibraryEntry } from '../exercises/library'
import { formatRepRange } from '../plans/item-edit'
import { AheadConfirm } from './ahead-confirm'
import { findExercise } from './exercise-info'
import { ExercisePicker } from './exercise-picker'
import { FinishConfirm } from './finish-confirm'
import { type NextSet, RestPanel, type RestView } from './rest-timer'
import { SetDetails } from './set-details'
import { SetFields } from './set-fields'
import { setName } from './set-text'
import { SlotActions } from './slot-actions'
import { SupersetRestSheet } from './superset-rest-sheet'
import { SwapExercise } from './swap-exercise'
import type { WorkoutExercises } from './workout-exercises'

export type SheetContent =
  | { kind: 'picker' }
  // The library, to pick the exercise that takes this one's place.
  | { kind: 'swap'; slotId: string }
  | { kind: 'finish' }
  | { kind: 'set'; setId: string; n: number }
  // `swaps` is read before the sheet opens, so its rows do not move in it.
  | { kind: 'actions'; slotId: string; swaps: SwapOption[] }
  | { kind: 'exercise'; exerciseId: string }
  | { kind: 'rest' }
  // A superset's rest, found through one of its members.
  | { kind: 'superset'; slotId: string }
  // A check tapped on a set of a later round than the one in progress.
  | {
      kind: 'ahead'
      setId: string
      anchor: Element
      round: number
      next: number
      superset: boolean
    }

// The plan's rep range for a slot ("12–15"); null for a slot without one.
export function repRangeOf(state: ActiveWorkoutState, slotId: string): string | null {
  const slot = state.slots.find((slotState) => slotState.slot.id === slotId)?.slot
  if (slot === undefined) return null
  const { repsMin, repsMax } = slot
  return repsMin === null || repsMax === null ? null : formatRepRange({ repsMin, repsMax })
}

// The workout page's one sheet, whose content follows what was tapped.
export function WorkoutSheet({
  state,
  exercises: { custom, nameOf, unitOf },
  sheet,
  open,
  done,
  rest,
  nextSet,
  onClose,
  onSwitch,
  onSwap,
  onComplete,
}: {
  state: ActiveWorkoutState
  exercises: WorkoutExercises
  // Kept while the sheet closes, so its content does not vanish first.
  sheet: SheetContent | null
  open: boolean
  // The number of completed sets.
  done: number
  rest: RestView | null
  nextSet: NextSet | null
  onClose: () => void
  // Shows other content in the open sheet.
  onSwitch: (content: SheetContent) => void
  onSwap: (slotId: string, exerciseId: string) => void
  onComplete: (set: WorkoutSet, anchor: Element) => void
}) {
  const t = useTranslations('workout')
  const locale = useLocale()
  const { workout } = state
  const slotRows = state.slots.map(({ slot }) => slot)
  const exerciseIds = new Set(slotRows.map(({ exerciseId }) => exerciseId))
  // The sheet shows the live rows, so a picked chip shows at once.
  const sheetSet =
    sheet?.kind === 'set'
      ? state.slots.flatMap(({ sets }) => sets).find((set) => set.id === sheet.setId)
      : undefined
  const sheetSetName =
    sheet?.kind === 'set' ? setName({ warmUp: sheetSet?.kind === 'warmup', n: sheet.n }, t) : ''
  const sheetSlot =
    sheet?.kind === 'actions' ? state.slots.find(({ slot }) => slot.id === sheet.slotId) : undefined
  const sheetSuperset =
    sheet?.kind === 'superset'
      ? supersetBlocks(slotRows).find(
          ({ letter, items }) => letter !== null && items.some(({ id }) => id === sheet.slotId),
        )
      : undefined
  const sheetExercise =
    sheet?.kind === 'exercise' ? findLibraryEntry(sheet.exerciseId, custom) : undefined
  const title = {
    exercise: sheetExercise ? exerciseName(sheetExercise, locale) : '',
    picker: t('pickerTitle'),
    swap: t('swapTitle'),
    finish: t('finishTitle'),
    set:
      sheetSet !== undefined && sheetSet.completedAt !== null
        ? `${nameOf(sheetSet.exerciseId)} · ${sheetSetName}`
        : sheetSetName,
    actions: sheetSlot ? nameOf(sheetSlot.slot.exerciseId) : '',
    rest: t('restTitle'),
    superset: t('supersetSheetTitle', { letter: sheetSuperset?.letter ?? '' }),
    ahead: t('aheadTitle'),
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      closeLabel={t('close')}
      title={sheet ? title[sheet.kind] : ''}
      fullHeight={sheet?.kind === 'picker' || sheet?.kind === 'swap'}
    >
      {sheetSet && sheet?.kind === 'set' && (
        <div className="flex flex-col gap-20">
          {/* A done set is corrected here; a set still to do has the panel. */}
          {sheetSet.completedAt !== null && (
            <SetFields
              set={sheetSet}
              n={sheet.n}
              exerciseId={sheetSet.exerciseId}
              exercise={findExercise(sheetSet.exerciseId, custom)}
              unit={unitOf(sheetSet.exerciseId)}
              repRange={repRangeOf(state, sheetSet.workoutExerciseId)}
            />
          )}
          <SetDetails
            set={sheetSet}
            n={sheet.n}
            cardio={exerciseLogType(findExercise(sheetSet.exerciseId, custom)) === 'cardio'}
            onDeleted={onClose}
          />
        </div>
      )}
      {sheetSlot && sheet?.kind === 'actions' && (
        <div key={sheetSlot.slot.id} className="flex flex-col gap-28">
          {sheetSlot.sets.some(({ completedAt }) => completedAt === null) && (
            <SwapExercise
              name={nameOf(sheetSlot.slot.exerciseId)}
              sets={sheetSlot.sets}
              options={sheet.swaps}
              unitOf={unitOf}
              onPick={(exerciseId) => {
                onSwap(sheetSlot.slot.id, exerciseId)
              }}
              onBrowse={() => {
                onSwitch({ kind: 'swap', slotId: sheetSlot.slot.id })
              }}
            />
          )}
          <SlotActions
            slot={sheetSlot.slot}
            slots={slotRows}
            nameOf={nameOf}
            onDone={onClose}
            onLinked={() => {
              onSwitch({ kind: 'superset', slotId: sheetSlot.slot.id })
            }}
          />
        </div>
      )}
      {sheetSuperset && (
        <SupersetRestSheet
          members={sheetSuperset.items}
          names={sheetSuperset.items.map(({ exerciseId }) => nameOf(exerciseId))}
          custom={custom}
        />
      )}
      {sheet?.kind === 'picker' && (
        <ExercisePicker
          taken={exerciseIds}
          onPick={({ id }) => {
            onClose()
            void workoutSession.addExercise(workout.id, id)
          }}
          onCreated={({ id }) => {
            onClose()
            void workoutSession.addExercise(workout.id, id)
          }}
        />
      )}
      {sheet?.kind === 'swap' && (
        <ExercisePicker
          taken={exerciseIds}
          onPick={({ id }) => {
            onSwap(sheet.slotId, id)
          }}
          onCreated={({ id }) => {
            onSwap(sheet.slotId, id)
          }}
        />
      )}
      {sheetExercise && <ExerciseDetail exercise={sheetExercise} />}
      {sheet?.kind === 'rest' && rest && <RestPanel workout={workout} rest={rest} next={nextSet} />}
      {sheet?.kind === 'ahead' && (
        <AheadConfirm
          body={
            sheet.round === 0
              ? t('aheadWarmUp')
              : sheet.superset
                ? t('aheadRound', { round: sheet.round, next: sheet.next })
                : t('aheadSet', { n: sheet.round })
          }
          resting={rest !== null}
          onConfirm={() => {
            onClose()
            const live = state.slots
              .flatMap(({ sets }) => sets)
              .find(({ id }) => id === sheet.setId)
            if (live?.completedAt === null) onComplete(live, sheet.anchor)
          }}
          onCancel={onClose}
        />
      )}
      {sheet?.kind === 'finish' && <FinishConfirm workout={workout} done={done} onDone={onClose} />}
    </Sheet>
  )
}
