'use client'

import {
  earlierRoundToDo,
  type Exercise,
  exerciseLogType,
  findPersonalRecords,
  itemsInProgress,
  setOrder,
  supersetBlocks,
  supersetLabels,
  supersetMembers,
  supersetValue,
  totalVolumeKg,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
  leadingWarmUps,
  loadRules,
  numberSets,
} from '@gainframe/shared'
import { AnimatePresence } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'

import { db, planStore, repositories, weightUnits, workoutSession } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { ActiveWorkoutState, ExerciseSwap, SwapOption } from '@/db/workout-session'
import { celebrationsOff, celebrationTiming, chalk, plates, recordBadge } from '@/ui/celebration'
import { api } from '@/sync/backup'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { SupersetBlock } from '@/ui/superset-block'
import { Toast } from '@/ui/toast'

import { ExerciseDetail } from '../exercises/exercise-detail'
import { exerciseName, findLibraryEntry, formatRest } from '../exercises/library'
import { estimateRemainingS, itemRestS } from '../plans/estimate'
import { formatRepRange } from '../plans/item-edit'
import { AheadConfirm } from './ahead-confirm'
import { DonePanel } from './done-panel'
import { findExercise } from './exercise-info'
import { ExercisePicker } from './exercise-picker'
import { ExerciseRow } from './exercise-row'
import { markJustFinished } from './just-finished'
import { OpenInPlace } from './open-in-place'
import { prepareRestCue, watchRestCue } from './rest-cue'
import { createRestAlarmSender, watchRestAlarm } from './rest-alarm'
import { type NextSet, RestPanel, RestPill, useRest } from './rest-timer'
import { setName, setTextFor } from './set-text'
import { SessionHeader } from './session-header'
import { SetDetails } from './set-details'
import { SetFields } from './set-fields'
import { useSetInView } from './set-in-view'
import { SetPanel } from './set-panel'
import { SetTable } from './set-table'
import { SlotActions } from './slot-actions'
import { SupersetRestSheet } from './superset-rest-sheet'
import { SwapExercise } from './swap-exercise'

// Custom exercises including deleted ones, so names never go missing.
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()
const loadWeightUnits = () => weightUnits.all()
const noExercises: Exercise[] = []
// One sender for the app, so its requests stay in order across screens.
const sendRestAlarm = createRestAlarmSender(api)

type SheetContent =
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

// The workout's sets in the order they are done in (supersets alternate, M1-07).
function setsInOrder(state: ActiveWorkoutState) {
  return setOrder(
    state.slots.map(({ slot, sets }) => ({
      slot,
      sets: numberSets(sets).map((row) => ({
        ...row,
        kind: row.set.kind,
        exerciseId: slot.exerciseId,
        slotId: slot.id,
      })),
    })),
  )
}

// The exercise being done, with the rest of its superset.
const slotsInProgress = (state: ActiveWorkoutState) =>
  itemsInProgress(
    state.slots.map(({ slot }) => slot),
    state.slots.flatMap(({ sets }) => sets),
  )

// What the user turned to: an exercise, and its set for the panel.
interface Chosen {
  slotId: string
  setId: string | null
}

// The set the panel edits: the chosen one while it is still there and not done,
// else the next one of the chosen exercise, else of the exercise being done, so
// an exercise started out of order is finished first (M1-22), else the first set
// not done yet.
export function selectedSet(state: ActiveWorkoutState, chosen: Chosen | null) {
  const toDo = setsInOrder(state).filter(({ set }) => set.completedAt === null)
  const nextOf = (slots: readonly WorkoutExercise[]) =>
    toDo.find(({ slotId }) => slots.some(({ id }) => id === slotId))
  const chosenSlots = supersetMembers(
    state.slots.map(({ slot }) => slot),
    chosen?.slotId ?? '',
  )
  return (
    toDo.find(({ set }) => set.id === chosen?.setId) ??
    nextOf(chosenSlots) ??
    nextOf(slotsInProgress(state)) ??
    toDo[0]
  )
}

// The plan's rep range for a slot ("12–15"); null for a slot without one.
function slotRepRange({ repsMin, repsMax }: { repsMin: number | null; repsMax: number | null }) {
  return repsMin === null || repsMax === null ? null : formatRepRange({ repsMin, repsMax })
}

export function ActiveWorkout({ state }: { state: ActiveWorkoutState }) {
  const t = useTranslations('workout')
  const locale = useLocale()
  const custom = useLiveQuery(allCustomExercises) ?? noExercises
  const units = useLiveQuery(loadWeightUnits)
  const unitOf = (exerciseId: string) => units?.get(exerciseId) ?? 'kg'
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const choices = useRef(0)
  // An exercise with nothing left to do, opened to correct it.
  const [reopenedId, setReopenedId] = useState<string | null>(null)
  const [sheet, setSheet] = useState<SheetContent | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [swap, setSwap] = useState<ExerciseSwap | null>(null)
  const dismissSwap = useCallback(() => {
    setSwap(null)
  }, [])
  const { workout } = state
  const rest = useRest(workout)
  useEffect(watchRestCue, [])
  const selected = selectedSet(state, chosen)
  const rangeOf = (slotId: string) => {
    const slot = state.slots.find((slotState) => slotState.slot.id === slotId)?.slot
    return slot ? slotRepRange(slot) : null
  }
  const slotRows = state.slots.map(({ slot }) => slot)
  const exerciseIds = new Set(slotRows.map(({ exerciseId }) => exerciseId))
  const labels = supersetLabels(slotRows)
  const blocks = supersetBlocks(slotRows)
  // The one exercise or superset shown in full (M1-22): the reopened one, else
  // the selected set's, else, with every set done, the last one trained.
  const blockOf = (slotId: string | undefined) =>
    blocks.find(({ items }) => items.some(({ id }) => id === slotId))
  const openBlock =
    blockOf(reopenedId ?? undefined) ??
    blockOf(selected?.slotId) ??
    blockOf(slotsInProgress(state)[0]?.id) ??
    blocks[0]
  const openId = openBlock?.items[0]?.id ?? null
  useSetInView(selected?.set.id ?? null, openId)
  const nameOf = (exerciseId: string) => exerciseName(findExercise(exerciseId, custom), locale)
  const total = state.slots.reduce((count, { sets }) => count + sets.length, 0)
  // The records of this workout so far, and whether completing `set` now
  // would set one.
  const rules = useMemo(() => loadRules(custom), [custom])
  // The set the panel shows, which the rest sheet and the lock-screen alert name.
  const nextSet: NextSet | null = selected
    ? {
        set: selected.set,
        name: nameOf(selected.exerciseId),
        place: `${setName(selected, t)}/${String(selected.of)}`,
        text: setTextFor(
          findExercise(selected.exerciseId, custom),
          unitOf(selected.exerciseId),
          t,
        ).full(selected.set),
      }
    : null
  const alarmBody =
    nextSet === null
      ? t('restAlarmBodyAny')
      : t('restAlarmBody', { name: nextSet.name, set: nextSet.text })
  // Read when the alert is sent, so editing the next set does not restart the watch.
  const alarmMessage = useEffectEvent(() => ({ title: t('restOver'), body: alarmBody }))
  const { restEndsAt } = workout
  useEffect(() => {
    if (restEndsAt === null) {
      void sendRestAlarm({ endsAt: null })
      return
    }
    return watchRestAlarm(sendRestAlarm, restEndsAt, () => alarmMessage())
  }, [restEndsAt])
  const earlier = useMemo(
    () => [
      ...new Map(
        state.slots.flatMap(({ earlier }) => earlier).map((set) => [set.id, set]),
      ).values(),
    ],
    [state.slots],
  )
  const doneSets = state.slots.flatMap(({ sets }) => sets.filter((set) => set.completedAt !== null))
  const done = doneSets.length
  const remainingS = estimateRemainingS(state.slots, custom)
  const recordIds = new Set(findPersonalRecords(doneSets, earlier, rules).keys())
  const wouldBeRecord = (set: WorkoutSet) =>
    findPersonalRecords(
      [...doneSets, { ...set, completedAt: new Date().toISOString() }],
      earlier,
      rules,
    ).has(set.id)

  function choose(next: Chosen | null) {
    choices.current += 1
    setChosen(next)
  }
  // Turns to a set once it is stored, unless the user has turned to another
  // one since the tap that asked for it (L-109).
  function chooseStored(stored: Promise<Chosen | null>) {
    choices.current += 1
    const choice = choices.current
    void stored.then((next) => {
      if (next !== null && choice === choices.current) setChosen(next)
    })
  }

  function open(content: SheetContent) {
    setSheet(content)
    setSheetOpen(true)
  }
  const close = () => {
    setSheetOpen(false)
  }

  function swapTo(slotId: string, exerciseId: string) {
    close()
    const selectedSlot = selected?.slotId
    const swapping = workoutSession.swapExercise(slotId, exerciseId)
    // The panel stays with the place it was at.
    if (selectedSlot === slotId) {
      chooseStored(swapping.then((made) => ({ slotId: made.newSlotId, setId: made.firstSetId })))
    }
    void swapping.then(setSwap)
  }
  // Undo is offered until a set of the new exercise is done.
  const swapped = state.slots.find(({ slot }) => slot.id === swap?.newSlotId)
  const swapToast =
    swap !== null && swapped?.sets.every(({ completedAt }) => completedAt === null) === true
      ? { id: swap.newSlotId, message: t('swapped', { name: nameOf(swapped.slot.exerciseId) }) }
      : null

  // Completing a set starts the rest after it (M1-06) and celebrates it at
  // the tapped button: chalk always, plates and the "New PR" tag for a record,
  // smaller plates for an exercise's last set. The rest sheet opens once the
  // celebration has played, so it does not cover it; the rest itself counts
  // from the tap. Undoing a set cancels its rest. The tap also unlocks the
  // cue's audio.
  function toggleDone(set: WorkoutSet, anchor: Element) {
    if (set.completedAt !== null) {
      choose({ slotId: set.workoutExerciseId, setId: set.id })
      void workoutSession.uncompleteSet(set.id)
      return
    }
    setReopenedId(null)
    prepareRestCue()
    const record = wouldBeRecord(set)
    const slotSets = state.slots.find(({ sets }) => sets.some(({ id }) => id === set.id))?.sets
    const lastOfExercise =
      slotSets?.every((other) => other.id === set.id || other.completedAt !== null) ?? false
    chalk(anchor)
    if (record) {
      plates(anchor)
      recordBadge(anchor, t('newRecord'))
    } else if (lastOfExercise) {
      plates(anchor, 14, 0.85)
    }
    const waitS = celebrationsOff()
      ? 0
      : record
        ? celebrationTiming.recordS
        : celebrationTiming.chalkS
    void workoutSession.completeSet(set.id).then(({ restEndsAt }) => {
      if (restEndsAt === null) return
      setTimeout(() => {
        open({ kind: 'rest' })
      }, waitS * 1000)
    })
  }
  // A check on a set of a later round than the one in progress is most likely
  // a mis-tap that would also end the running rest, so it asks first; the set
  // the panel shows was chosen on purpose and never asks.
  function tapCheck(set: WorkoutSet, anchor: Element) {
    const round =
      set.completedAt !== null || set.id === selected?.set.id
        ? null
        : earlierRoundToDo(
            slotRows,
            state.slots.flatMap(({ sets }) => sets),
            set.workoutExerciseId,
            set.position,
          )
    if (round === null) {
      toggleDone(set, anchor)
      return
    }
    const sets = state.slots.find(({ slot }) => slot.id === set.workoutExerciseId)?.sets ?? []
    open({
      kind: 'ahead',
      setId: set.id,
      anchor,
      round,
      next: sets.findIndex(({ id }) => id === set.id) + 1 - leadingWarmUps(sets),
      superset: labels.has(set.workoutExerciseId),
    })
  }
  // The rest sheet closes by itself when the rest ends; closed while the rest
  // runs, it collapses to the pill.
  const restSheet = sheet?.kind === 'rest'
  const shown = sheetOpen && !(restSheet && rest === null)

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
      ? blocks.find(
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

  // Opens an exercise on its next set, or a finished one to correct it. A
  // superset opens whole, on the next set of its round.
  function openExercise(slotId: string) {
    const members = blockOf(slotId)?.items.map(({ id }) => id) ?? []
    const next = setsInOrder(state).find(
      ({ set, slotId: id }) => set.completedAt === null && members.includes(id),
    )
    choose(next ? { slotId, setId: next.set.id } : chosen)
    setReopenedId(next ? null : slotId)
  }

  // One exercise: its card when it is open, else its row.
  function slotCard(slotId: string, isOpen: boolean) {
    const slotState = state.slots.find(({ slot }) => slot.id === slotId)
    if (slotState === undefined) return null
    if (!isOpen) {
      return (
        <ExerciseRow
          key={slotId}
          sets={slotState.sets}
          exercise={findExercise(slotState.slot.exerciseId, custom)}
          unit={unitOf(slotState.slot.exerciseId)}
          supersetLabel={labels.get(slotId) ?? null}
          current={selected?.slotId === slotId}
          onOpen={() => {
            openExercise(slotId)
          }}
        />
      )
    }
    return (
      <SetTable
        key={slotId}
        state={slotState}
        exercise={findExercise(slotState.slot.exerciseId, custom)}
        unit={unitOf(slotState.slot.exerciseId)}
        selectedId={selected?.set.id ?? null}
        onSelect={(set, n) => {
          if (set.completedAt === null) choose({ slotId, setId: set.id })
          else open({ kind: 'set', setId: set.id, n })
        }}
        onActions={() => {
          void workoutSession.swapOptions(slotId).then((swaps) => {
            open({ kind: 'actions', slotId, swaps })
          })
        }}
        onInfo={
          findLibraryEntry(slotState.slot.exerciseId, custom)
            ? () => {
                open({ kind: 'exercise', exerciseId: slotState.slot.exerciseId })
              }
            : null
        }
        supersetLabel={labels.get(slotId) ?? null}
        recordIds={recordIds}
        onToggle={tapCheck}
        onAddSet={() => {
          chooseStored(workoutSession.addSet(slotId).then(({ id }) => ({ slotId, setId: id })))
        }}
        onAddWarmUps={() => {
          // The panel turns to the warm-ups when it stands on this exercise,
          // and stays where it is when they are for another one.
          const here = selected?.slotId === slotId
          const adding = workoutSession.addWarmUps(slotId)
          if (here) {
            chooseStored(adding.then((first) => first && { slotId, setId: first.id }))
          }
        }}
        onRemoveWarmUps={() => {
          if (selected?.slotId === slotId && selected.warmUp) {
            const next = slotState.sets.find(
              ({ kind, completedAt }) => kind !== 'warmup' && completedAt === null,
            )
            choose({ slotId, setId: next?.id ?? null })
          }
          void workoutSession.removeWarmUps(slotId)
        }}
      />
    )
  }

  // The superset's round in progress, "2/3": the first round some member has
  // not finished, out of the most sets any member has.
  function roundOf(slotIds: readonly string[]): string {
    const members = state.slots.filter(({ slot }) => slotIds.includes(slot.id))
    const rounds = Math.max(...members.map(({ sets }) => sets.length - leadingWarmUps(sets)))
    const finished = Math.min(
      ...members.map(({ sets }) => {
        const next = sets.findIndex((set) => set.completedAt === null)
        return Math.max(0, (next === -1 ? sets.length : next) - leadingWarmUps(sets))
      }),
    )
    return t('supersetRound', { round: Math.min(finished + 1, rounds), rounds })
  }

  return (
    <>
      <SessionHeader
        workout={workout}
        lighter={state.lighter}
        done={done}
        total={total}
        remainingS={remainingS}
        onFinish={() => {
          open({ kind: 'finish' })
        }}
      />
      {state.slots.length === 0 && <p className="text-body text-ink-2">{t('noExercises')}</p>}
      {blocks.length > 0 && (
        <OpenInPlace openId={openId}>
          {blocks.map((block) => {
            const { letter, items } = block
            const cards = items.map((slot) => slotCard(slot.id, block === openBlock))
            return (
              <div key={letter ?? items[0]?.id} data-block={items[0]?.id}>
                {letter === null ? (
                  cards
                ) : (
                  <SupersetBlock
                    title={t('supersetTitle', { letter })}
                    detail={t('supersetDetail', {
                      round: roundOf(items.map(({ id }) => id)),
                      time: formatRest(supersetValue(items, (slot) => itemRestS(slot, custom))),
                    })}
                    onEdit={() => {
                      if (items[0]) open({ kind: 'superset', slotId: items[0].id })
                    }}
                  >
                    {cards}
                  </SupersetBlock>
                )}
              </div>
            )
          })}
        </OpenInPlace>
      )}
      <Pressable
        onClick={() => {
          open({ kind: 'picker' })
        }}
        className="rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink"
      >
        {t('addExercise')}
      </Pressable>
      <div className="screen-dock flex flex-col gap-8">
        <Toast
          docked
          toast={swapToast}
          actionLabel={t('swapUndo')}
          onAction={() => {
            if (swap !== null) {
              const undoing = workoutSession.undoSwap(swap)
              if (selected?.slotId === swap.newSlotId) {
                chooseStored(
                  undoing.then((slotId) => (slotId === null ? null : { slotId, setId: null })),
                )
              }
            }
            dismissSwap()
          }}
          onDone={dismissSwap}
        />
        <AnimatePresence>
          {rest && !(shown && restSheet) && (
            <RestPill
              key="rest"
              workout={workout}
              rest={rest}
              onOpen={() => {
                open({ kind: 'rest' })
              }}
            />
          )}
        </AnimatePresence>
        {selected && (
          <SetPanel
            key={selected.set.id}
            set={selected.set}
            n={selected.n}
            place={`${setName(selected, t)}/${String(selected.of)}`}
            exerciseId={selected.exerciseId}
            exercise={findExercise(selected.exerciseId, custom)}
            supersetLabel={labels.get(selected.slotId) ?? null}
            unit={unitOf(selected.exerciseId)}
            repRange={rangeOf(selected.slotId)}
            onDetails={() => {
              open({ kind: 'set', setId: selected.set.id, n: selected.n })
            }}
            onComplete={(anchor) => {
              toggleDone(selected.set, anchor)
            }}
          />
        )}
        {!selected && done > 0 && (
          <DonePanel
            done={done}
            volumeKg={totalVolumeKg(doneSets, rules)}
            records={recordIds.size}
            onFinish={() => {
              open({ kind: 'finish' })
            }}
          />
        )}
      </div>
      <Sheet
        open={shown}
        onClose={close}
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
                repRange={rangeOf(sheetSet.workoutExerciseId)}
              />
            )}
            <SetDetails
              set={sheetSet}
              n={sheet.n}
              cardio={exerciseLogType(findExercise(sheetSet.exerciseId, custom)) === 'cardio'}
              onDeleted={close}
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
                  swapTo(sheetSlot.slot.id, exerciseId)
                }}
                onBrowse={() => {
                  setSheet({ kind: 'swap', slotId: sheetSlot.slot.id })
                }}
              />
            )}
            <SlotActions
              slot={sheetSlot.slot}
              slots={slotRows}
              nameOf={nameOf}
              onDone={close}
              onLinked={() => {
                setSheet({ kind: 'superset', slotId: sheetSlot.slot.id })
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
              setSheetOpen(false)
              void workoutSession.addExercise(workout.id, id)
            }}
            onCreated={({ id }) => {
              setSheetOpen(false)
              void workoutSession.addExercise(workout.id, id)
            }}
          />
        )}
        {sheet?.kind === 'swap' && (
          <ExercisePicker
            taken={exerciseIds}
            onPick={({ id }) => {
              swapTo(sheet.slotId, id)
            }}
            onCreated={({ id }) => {
              swapTo(sheet.slotId, id)
            }}
          />
        )}
        {sheetExercise && <ExerciseDetail exercise={sheetExercise} />}
        {restSheet && rest && <RestPanel workout={workout} rest={rest} next={nextSet} />}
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
              close()
              const live = state.slots
                .flatMap(({ sets }) => sets)
                .find(({ id }) => id === sheet.setId)
              if (live?.completedAt === null) toggleDone(live, sheet.anchor)
            }}
            onCancel={close}
          />
        )}
        {sheet?.kind === 'finish' && <FinishConfirm workout={workout} done={done} onDone={close} />}
      </Sheet>
    </>
  )
}

// Finishing keeps the workout; discarding deletes it with its sets, so it asks
// twice. A workout with no completed set is not kept: finishing it deletes it,
// so history never lists an empty workout.
function FinishConfirm({
  workout,
  done,
  onDone,
}: {
  workout: Workout
  done: number
  onDone: () => void
}) {
  const t = useTranslations('workout')
  const tPlans = useTranslations('plans')
  const router = useRouter()
  const [discarding, setDiscarding] = useState(false)
  // Finishing opens the workout's summary; discarding returns to the tab.
  const leave = (write: Promise<unknown>, to: string) => {
    onDone()
    // The rest ends with the workout; this screen closes before it sees it.
    void sendRestAlarm({ endsAt: null })
    if (to !== '/workout') markJustFinished(workout.id)
    void write.then(() => {
      router.replace(to)
    })
  }
  const summary = `/workout/summary#${workout.id}`
  return (
    <div className="flex flex-col gap-20">
      <p className="text-body text-ink-2">
        {done === 0 ? t('finishEmptyBody') : t('finishBody', { done })}
      </p>
      <Pressable
        onClick={() => {
          if (done === 0) leave(repositories.workouts.remove(workout.id), '/workout')
          else leave(workoutSession.finish(workout.id), summary)
        }}
        className="rounded-ctl bg-ink py-12 text-body font-semibold text-bg"
      >
        {t('finishConfirm')}
      </Pressable>
      {workout.planDayId === null && done > 0 && (
        <Pressable
          onClick={() => {
            leave(
              workoutSession.finish(workout.id).then(() =>
                planStore.saveWorkoutAsDay(workout.id, {
                  plan: tPlans('newName'),
                  day: (n) => tPlans('dayName', { n }),
                }),
              ),
              summary,
            )
          }}
          className="rounded-ctl bg-sunk py-12 text-body font-semibold text-ink"
        >
          {t('finishAndSave')}
        </Pressable>
      )}
      {done > 0 && (
        <Pressable
          onClick={() => {
            if (discarding) leave(repositories.workouts.remove(workout.id), '/workout')
            else setDiscarding(true)
          }}
          className="self-start rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink-2"
        >
          {discarding ? t('discardConfirm', { done }) : t('discard')}
        </Pressable>
      )}
    </div>
  )
}

const loadActive = () => workoutSession.loadActive()

// The workout in progress; null when there is none, undefined while loading.
export function useActiveWorkout(): ActiveWorkoutState | null | undefined {
  return useLiveQuery(loadActive)
}
